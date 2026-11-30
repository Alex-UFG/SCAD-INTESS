'use server';

import type { RowDataPacket } from 'mysql2';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/session';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { fechaIso } from '@/lib/format';
import { filasDeProcedimiento } from '@/lib/procedimientos';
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
  /**Porcentaje del ciclo Activo (fn_porcentaje_asistencia); null sin ciclo activo o sin registros */
  asistencia: { anio: number; porcentaje: number | null } | null;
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
  /**De vw_rendimiento_estudiante; null si aun no hay notas en el periodo */
  promedioGeneral: number | null;
  materiasEnRiesgo: number;
}

/**Totales de asistencia del estudiante en un ciclo, de vw_resumen_asistencia */
export interface MiResumenAsistencia {
  clases: number;
  presentes: number;
  ausentes: number;
  tardanzas: number;
  justificados: number;
  porcentaje: number | null;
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

  const [[[e]], [tutores], matriculas, [[asistencia]]] = await Promise.all([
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
    db.query<RowDataPacket[]>(
      "SELECT c.anio, fn_porcentaje_asistencia(?, c.id_ciclo) AS porcentaje FROM ciclo_escolar c WHERE c.estado = 'Activo' LIMIT 1",
      [nie]
    ),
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
    asistencia: asistencia ? { anio: asistencia.anio, porcentaje: aNumero(asistencia.porcentaje) } : null,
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
 * Notas del estudiante de la sesion en un ciclo, agrupadas por periodo. Cada
 * periodo sale de sp_boleta_estudiante (005_procedimientos.sql), igual que la
 * boleta: las materias de la carga de su seccion, con las que no tienen nota
 * como pendientes. El promedio del periodo viene de vw_rendimiento_estudiante.
 */
export async function getMisNotas(idCiclo: number): Promise<MiPeriodoNotas[]> {
  const nie = await miNie();
  if (nie === null || !Number.isInteger(idCiclo)) return [];

  const [[periodos], [resumenes]] = await Promise.all([
    db.query<RowDataPacket[]>('SELECT id_periodo, numero, estado FROM periodo_evaluativo WHERE id_ciclo = ? ORDER BY numero', [idCiclo]),
    db.query<RowDataPacket[]>(
      `SELECT v.id_periodo, v.promedio_general, v.materias_en_riesgo
         FROM vw_rendimiento_estudiante v
         INNER JOIN periodo_evaluativo p ON p.id_periodo = v.id_periodo AND p.id_ciclo = ?
        WHERE v.nie = ?`,
      [idCiclo, nie]
    ),
  ]);
  const resumen = new Map(resumenes.map((r) => [Number(r.id_periodo), r]));

  return Promise.all(
    periodos.map(async (p) => {
      const filas = await filasDeProcedimiento('CALL sp_boleta_estudiante(?, ?)', [nie, p.id_periodo]);
      const r = resumen.get(Number(p.id_periodo));
      return {
        id_periodo: p.id_periodo,
        numero: p.numero,
        estado: p.estado,
        notas: filas.map((f) => ({
          cod_materia: f.cod_materia,
          materia: f.materia,
          act1: aNumero(f.nota_act1),
          act2: aNumero(f.nota_act2),
          examen: aNumero(f.nota_examen),
          promedio: aNumero(f.promedio),
          riesgo_academico: Boolean(f.riesgo_academico),
        })),
        promedioGeneral: r ? aNumero(r.promedio_general) : null,
        materiasEnRiesgo: r ? Number(r.materias_en_riesgo) : 0,
      };
    })
  );
}

/**Totales de asistencia del estudiante de la sesion en el ciclo, de vw_resumen_asistencia */
export async function getMiResumenAsistencia(idCiclo: number): Promise<MiResumenAsistencia | null> {
  const nie = await miNie();
  if (nie === null || !Number.isInteger(idCiclo)) return null;
  const [[r]] = await db.query<RowDataPacket[]>(
    'SELECT clases, presentes, ausentes, tardanzas, justificados, porcentaje_asistencia FROM vw_resumen_asistencia WHERE nie = ? AND id_ciclo = ?',
    [nie, idCiclo]
  );
  return r
    ? {
        clases: Number(r.clases),
        presentes: Number(r.presentes),
        ausentes: Number(r.ausentes),
        tardanzas: Number(r.tardanzas),
        justificados: Number(r.justificados),
        porcentaje: aNumero(r.porcentaje_asistencia),
      }
    : null;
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
