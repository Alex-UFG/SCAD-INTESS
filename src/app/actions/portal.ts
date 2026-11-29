'use server';

import type { RowDataPacket } from 'mysql2';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/session';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { fechaIso } from '@/lib/format';
import type { EstadoAsistencia } from '@/lib/asistencia';
import type { EstadoEstudiante, Genero, Parentesco } from '@/types/persona';
import type { EstadoMatricula } from '@/types/academico';

/**
 * Portal del estudiante. Ninguna funcion recibe el NIE: sale siempre del
 * usuario de la sesion (estudiante.id_usuario), asi un estudiante no puede
 * pedir los datos de otro aunque invoque la accion directamente.
 */

export interface MiMatricula {
  id_ciclo: number;
  anio: number;
  ciclo_estado: 'Planificado' | 'Activo' | 'Cerrado';
  id_seccion: number;
  grado: number;
  seccion: string;
  especialidad: string;
  fecha_matricula: string;
  estado: EstadoMatricula;
}

export interface MiTutor {
  nombre: string;
  parentesco: Parentesco;
  contacto_principal: boolean;
  telefono_principal: string;
}

export interface MiExpediente {
  nie: number;
  nombre: string;
  fecha_nacimiento: string;
  genero: Genero;
  direccion: string | null;
  foto_url: string | null;
  estado: EstadoEstudiante;
  matriculas: MiMatricula[];
  tutores: MiTutor[];
}

export interface MiNota {
  cod_materia: string;
  materia: string;
  act1: number | null;
  act2: number | null;
  examen: number | null;
  promedio: number | null;
  riesgo_academico: boolean;
}

export interface MiPeriodoNotas {
  id_periodo: number;
  numero: number;
  estado: 'Pendiente' | 'Abierto' | 'Cerrado';
  notas: MiNota[];
}

export interface MiAsistencia {
  fecha: string;
  materia: string;
  estado: EstadoAsistencia;
  observacion: string | null;
}

const NOMBRE = "CONCAT_WS(' ', primer_nombre, segundo_nombre, primer_apellido, segundo_apellido)";

const aNumero = (v: number | string | null) => (v === null ? null : Number(v));

/**NIE vinculado al usuario de la sesion; null si no es Estudiante o su cuenta no esta vinculada */
async function miNie(): Promise<number | null> {
  const session = await requireSession();
  if (!session || session.user.rol !== ROL_ESTUDIANTE) return null;
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT nie FROM estudiante WHERE id_usuario = ? LIMIT 1',
    [Number(session.user.id)]
  );
  return rows[0] ? Number(rows[0].nie) : null;
}

async function matriculasDe(nie: number): Promise<MiMatricula[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT m.id_ciclo, c.anio, c.estado AS ciclo_estado, m.id_seccion, s.grado, s.nombre AS seccion,
            esp.nombre AS especialidad, m.fecha_matricula, m.estado
       FROM matricula m
       INNER JOIN seccion s ON s.id_seccion = m.id_seccion
       INNER JOIN especialidad esp ON esp.id_especialidad = s.id_especialidad
       INNER JOIN ciclo_escolar c ON c.id_ciclo = m.id_ciclo
      WHERE m.nie = ?
      ORDER BY c.anio DESC`,
    [nie]
  );
  return rows.map((r) => ({ ...(r as MiMatricula), fecha_matricula: fechaIso(r.fecha_matricula) }));
}

/**Matriculas del estudiante de la sesion (una por ciclo); null si la cuenta no esta vinculada */
export async function getMisMatriculas(): Promise<MiMatricula[] | null> {
  const nie = await miNie();
  return nie === null ? null : matriculasDe(nie);
}

/**Datos personales, tutores y matriculas del estudiante de la sesion */
export async function getMiExpediente(): Promise<MiExpediente | null> {
  const nie = await miNie();
  if (nie === null) return null;

  const [[[e]], [tutores], matriculas] = await Promise.all([
    db.query<RowDataPacket[]>(
      `SELECT nie, ${NOMBRE} AS nombre, fecha_nacimiento, genero, direccion, foto_url, estado
         FROM estudiante WHERE nie = ?`,
      [nie]
    ),
    db.query<RowDataPacket[]>(
      `SELECT CONCAT_WS(' ', t.primer_nombre, t.segundo_nombre, t.primer_apellido, t.segundo_apellido) AS nombre,
              et.parentesco, et.contacto_principal, t.telefono_principal
         FROM estudiante_tutor et
         INNER JOIN tutor t ON t.dui_tutor = et.dui_tutor
        WHERE et.nie = ?
        ORDER BY et.contacto_principal DESC, t.primer_apellido`,
      [nie]
    ),
    matriculasDe(nie),
  ]);
  if (!e) return null;

  return {
    nie: e.nie,
    nombre: e.nombre,
    fecha_nacimiento: fechaIso(e.fecha_nacimiento),
    genero: e.genero,
    direccion: e.direccion,
    foto_url: e.foto_url,
    estado: e.estado,
    matriculas,
    tutores: tutores.map((t) => ({
      nombre: t.nombre,
      parentesco: t.parentesco,
      contacto_principal: Boolean(t.contacto_principal),
      telefono_principal: t.telefono_principal,
    })),
  };
}

/**
 * Notas del estudiante de la sesion en un ciclo, agrupadas por periodo. Las
 * materias salen de la carga academica de su seccion, igual que la boleta:
 * una materia sin nota registrada aparece como pendiente.
 */
export async function getMisNotas(idCiclo: number): Promise<MiPeriodoNotas[]> {
  const nie = await miNie();
  if (nie === null || !Number.isInteger(idCiclo)) return [];

  const [[matricula]] = await db.query<RowDataPacket[]>(
    'SELECT id_seccion FROM matricula WHERE nie = ? AND id_ciclo = ? LIMIT 1',
    [nie, idCiclo]
  );
  if (!matricula) return [];

  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT p.id_periodo, p.numero, p.estado, mat.cod_materia, mat.nombre AS materia,
            n.nota_act1, n.nota_act2, n.nota_examen, n.promedio, n.riesgo_academico
       FROM periodo_evaluativo p
       CROSS JOIN (SELECT DISTINCT cod_materia FROM carga_academica WHERE id_seccion = ? AND id_ciclo = ?) ca
       INNER JOIN materia mat ON mat.cod_materia = ca.cod_materia
       LEFT JOIN nota n ON n.nie = ? AND n.cod_materia = ca.cod_materia AND n.id_periodo = p.id_periodo
      WHERE p.id_ciclo = ?
      ORDER BY p.numero, mat.nombre`,
    [matricula.id_seccion, idCiclo, nie, idCiclo]
  );

  const periodos = new Map<number, MiPeriodoNotas>();
  for (const r of rows) {
    let periodo = periodos.get(r.id_periodo);
    if (!periodo) {
      periodo = { id_periodo: r.id_periodo, numero: r.numero, estado: r.estado, notas: [] };
      periodos.set(r.id_periodo, periodo);
    }
    periodo.notas.push({
      cod_materia: r.cod_materia,
      materia: r.materia,
      act1: aNumero(r.nota_act1),
      act2: aNumero(r.nota_act2),
      examen: aNumero(r.nota_examen),
      promedio: aNumero(r.promedio),
      riesgo_academico: Boolean(r.riesgo_academico),
    });
  }
  return [...periodos.values()];
}

/**Registros de asistencia del estudiante de la sesion dentro de las fechas del ciclo */
export async function getMiAsistencia(idCiclo: number): Promise<MiAsistencia[]> {
  const nie = await miNie();
  if (nie === null || !Number.isInteger(idCiclo)) return [];
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(a.fecha, '%Y-%m-%d') AS fecha, m.nombre AS materia, a.estado, a.observacion
       FROM asistencia a
       INNER JOIN materia m ON m.cod_materia = a.cod_materia
       INNER JOIN ciclo_escolar c ON c.id_ciclo = ? AND a.fecha BETWEEN c.fecha_inicio AND c.fecha_fin
      WHERE a.nie = ?
      ORDER BY a.fecha DESC, m.nombre`,
    [idCiclo, nie]
  );
  return rows as MiAsistencia[];
}
