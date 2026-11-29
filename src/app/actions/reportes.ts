'use server';

import type { RowDataPacket } from 'mysql2';
import { db } from '@/lib/db';
import { requirePermiso } from '@/lib/permisos';
import { porcentajeAsistencia } from '@/lib/asistencia';
import { redondear2 } from '@/lib/notas';

export interface ConsolidadoSeccion {
  id_seccion: number;
  grado: number;
  seccion: string;
  especialidad: string;
  /**Matriculas Vigentes: sobre ellas se calculan notas y asistencia */
  matriculados: number;
  retirados: number;
  trasladados: number;
  /**Promedio de los promedios registrados en el periodo; null sin notas completas */
  promedio: number | null;
  /**Estudiantes con al menos una materia en riesgo academico en el periodo */
  enRiesgo: number;
  /**Porcentaje de asistencia dentro de las fechas del periodo; null sin registros */
  asistencia: number | null;
  leves: number;
  graves: number;
  muyGraves: number;
}

export interface ConsolidadoTotales extends Omit<ConsolidadoSeccion, 'id_seccion' | 'grado' | 'seccion' | 'especialidad'> {
  /**Incidencias del periodo que no estan Resueltas (Abierta, En_Proceso o Apelada) */
  incidenciasPendientes: number;
  citaciones: number;
}

export interface Consolidado {
  anio: number;
  numeroPeriodo: number;
  /**YYYY-MM-DD */
  fechaInicio: string;
  /**YYYY-MM-DD */
  fechaCierre: string;
  secciones: ConsolidadoSeccion[];
  totales: ConsolidadoTotales;
}

const porSeccion = (rows: RowDataPacket[]) => new Map(rows.map((r) => [r.id_seccion as number, r]));

/**
 * Reporte gerencial consolidado: matricula, rendimiento, asistencia y
 * disciplina de cada seccion del ciclo en un periodo evaluativo. La asistencia
 * no guarda periodo, asi que se acota por las fechas del periodo.
 */
export async function getConsolidado(idCiclo: number, idPeriodo: number): Promise<Consolidado | null> {
  if (!(await requirePermiso('reportes.consolidado'))) return null;
  if (!Number.isInteger(idCiclo) || !Number.isInteger(idPeriodo)) return null;

  const [[periodo]] = await db.query<RowDataPacket[]>(
    `SELECT c.anio, p.numero, DATE_FORMAT(p.fecha_inicio, '%Y-%m-%d') AS inicio, DATE_FORMAT(p.fecha_cierre, '%Y-%m-%d') AS cierre
       FROM periodo_evaluativo p INNER JOIN ciclo_escolar c ON c.id_ciclo = p.id_ciclo
      WHERE p.id_periodo = ? AND p.id_ciclo = ?`,
    [idPeriodo, idCiclo]
  );
  if (!periodo) return null;

  const [[secciones], [notas], [asistencias], [incidencias], [[disciplina]]] = await Promise.all([
    db.query<RowDataPacket[]>(
      `SELECT s.id_seccion, s.grado, s.nombre AS seccion, esp.nombre AS especialidad,
              COALESCE(SUM(m.estado = 'Vigente'), 0) AS matriculados,
              COALESCE(SUM(m.estado = 'Retirado'), 0) AS retirados,
              COALESCE(SUM(m.estado = 'Trasladado'), 0) AS trasladados
         FROM seccion s
         INNER JOIN especialidad esp ON esp.id_especialidad = s.id_especialidad
         LEFT JOIN matricula m ON m.id_seccion = s.id_seccion AND m.id_ciclo = s.id_ciclo
        WHERE s.id_ciclo = ?
        GROUP BY s.id_seccion, s.grado, s.nombre, esp.nombre
        ORDER BY s.grado, esp.nombre, s.nombre`,
      [idCiclo]
    ),
    db.query<RowDataPacket[]>(
      `SELECT m.id_seccion, SUM(n.promedio) AS suma, COUNT(n.promedio) AS con_promedio,
              COUNT(DISTINCT CASE WHEN n.riesgo_academico THEN n.nie END) AS en_riesgo
         FROM matricula m
         INNER JOIN nota n ON n.nie = m.nie AND n.id_periodo = ?
        WHERE m.id_ciclo = ? AND m.estado = 'Vigente'
        GROUP BY m.id_seccion`,
      [idPeriodo, idCiclo]
    ),
    db.query<RowDataPacket[]>(
      `SELECT m.id_seccion, COUNT(*) AS total,
              SUM(a.estado = 'Presente') AS presentes, SUM(a.estado = 'Tardanza') AS tardanzas, SUM(a.estado = 'Justificado') AS justificados
         FROM matricula m
         INNER JOIN asistencia a ON a.nie = m.nie AND a.fecha BETWEEN ? AND ?
        WHERE m.id_ciclo = ? AND m.estado = 'Vigente'
        GROUP BY m.id_seccion`,
      [periodo.inicio, periodo.cierre, idCiclo]
    ),
    db.query<RowDataPacket[]>(
      `SELECT m.id_seccion,
              SUM(i.tipo_falta = 'Leve') AS leves, SUM(i.tipo_falta = 'Grave') AS graves, SUM(i.tipo_falta = 'Muy Grave') AS muy_graves
         FROM incidencia i
         INNER JOIN matricula m ON m.nie = i.nie AND m.id_ciclo = ?
        WHERE i.id_periodo = ?
        GROUP BY m.id_seccion`,
      [idCiclo, idPeriodo]
    ),
    db.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(i.estado <> 'Resuelta'), 0) AS pendientes,
              (SELECT COUNT(*) FROM citacion ci INNER JOIN incidencia ic ON ic.id_incidencia = ci.id_incidencia
                WHERE ic.id_periodo = ?) AS citaciones
         FROM incidencia i WHERE i.id_periodo = ?`,
      [idPeriodo, idPeriodo]
    ),
  ]);

  const notasDe = porSeccion(notas);
  const asistenciaDe = porSeccion(asistencias);
  const incidenciasDe = porSeccion(incidencias);

  // Acumulados para los totales: se promedia sobre las notas y los registros
  // de asistencia, no sobre los valores ya promediados de cada seccion.
  let suma = 0;
  let conPromedio = 0;
  const marcas = { presentes: 0, tardanzas: 0, justificados: 0, total: 0 };
  const totales: ConsolidadoTotales = {
    matriculados: 0, retirados: 0, trasladados: 0, promedio: null, enRiesgo: 0, asistencia: null,
    leves: 0, graves: 0, muyGraves: 0,
    incidenciasPendientes: Number(disciplina.pendientes),
    citaciones: Number(disciplina.citaciones),
  };

  const filas: ConsolidadoSeccion[] = secciones.map((s) => {
    const n = notasDe.get(s.id_seccion);
    const a = asistenciaDe.get(s.id_seccion);
    const i = incidenciasDe.get(s.id_seccion);
    const marcasSeccion = {
      presentes: Number(a?.presentes ?? 0),
      tardanzas: Number(a?.tardanzas ?? 0),
      justificados: Number(a?.justificados ?? 0),
      total: Number(a?.total ?? 0),
    };
    const sumaSeccion = Number(n?.suma ?? 0);
    const conPromedioSeccion = Number(n?.con_promedio ?? 0);
    const fila: ConsolidadoSeccion = {
      id_seccion: s.id_seccion,
      grado: s.grado,
      seccion: s.seccion,
      especialidad: s.especialidad,
      matriculados: Number(s.matriculados),
      retirados: Number(s.retirados),
      trasladados: Number(s.trasladados),
      promedio: conPromedioSeccion ? redondear2(sumaSeccion / conPromedioSeccion) : null,
      enRiesgo: Number(n?.en_riesgo ?? 0),
      asistencia: porcentajeAsistencia(marcasSeccion),
      leves: Number(i?.leves ?? 0),
      graves: Number(i?.graves ?? 0),
      muyGraves: Number(i?.muy_graves ?? 0),
    };

    suma += sumaSeccion;
    conPromedio += conPromedioSeccion;
    for (const k of ['presentes', 'tardanzas', 'justificados', 'total'] as const) marcas[k] += marcasSeccion[k];
    for (const k of ['matriculados', 'retirados', 'trasladados', 'enRiesgo', 'leves', 'graves', 'muyGraves'] as const) totales[k] += fila[k];
    return fila;
  });

  totales.promedio = conPromedio ? redondear2(suma / conPromedio) : null;
  totales.asistencia = porcentajeAsistencia(marcas);

  return {
    anio: periodo.anio,
    numeroPeriodo: periodo.numero,
    fechaInicio: periodo.inicio,
    fechaCierre: periodo.cierre,
    secciones: filas,
    totales,
  };
}
