'use server';

import { revalidatePath } from 'next/cache';
import type { FieldPacket, RowDataPacket } from 'mysql2';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/session';

/**
 * Consola de los objetos de la base (scripts 002 a 005): consulta las vistas y ejecuta
 * funciones y procedimientos almacenados. Solo Admin: los procedimientos
 * escriben saltandose las validaciones y permisos de las pantallas normales.
 * Nada del SQL viene del cliente: se elige de las listas de este archivo.
 */

export type Celda = string | number | null;

export interface ResultadoObjeto {
  ok: boolean;
  /**Valor de retorno de una funcion o parametro OUT de un procedimiento */
  mensaje?: string;
  columnas?: string[];
  filas?: Celda[][];
}

export interface InventarioBd {
  vistas: number;
  funciones: number;
  procedimientos: number;
  triggers: { nombre: string; tabla: string; momento: string }[];
}

const VISTAS = [
  'vw_ocupacion_secciones',
  'vw_rendimiento_estudiante',
  'vw_resumen_asistencia',
  'vw_carga_docente',
  'vw_estudiantes_matriculados',
] as const;

/**`USUARIO` se sustituye por el id del usuario de la sesion; lo demas son campos del formulario */
const USUARIO = Symbol('usuario');

/**Arma un arreglo JSON de un solo elemento con esos campos del formulario (los numericos vacios van como null) */
interface ArgJson {
  json: string[];
}

interface Definicion {
  sql: string;
  /**Campo del formulario, el usuario de la sesion, un texto fijo o un arreglo JSON */
  args: (string | typeof USUARIO | { fijo: string } | ArgJson)[];
  /**El procedimiento devuelve su resultado en @salida (parametro OUT) */
  salida?: boolean;
  /**Modifica datos: hay que refrescar las pantallas que los muestran */
  escribe?: boolean;
}

const OBJETOS: Record<string, Definicion> = {
  fn_calcular_promedio: { sql: 'SELECT fn_calcular_promedio(?, ?, ?) AS resultado', args: ['act1', 'act2', 'examen'] },
  fn_cupos_disponibles: { sql: 'SELECT fn_cupos_disponibles(?) AS resultado', args: ['id_seccion'] },
  fn_nombre_estudiante: { sql: 'SELECT fn_nombre_estudiante(?) AS resultado', args: ['nie'] },
  fn_porcentaje_asistencia: { sql: 'SELECT fn_porcentaje_asistencia(?, ?) AS resultado', args: ['nie', 'id_ciclo'] },
  sp_boleta_estudiante: { sql: 'CALL sp_boleta_estudiante(?, ?)', args: ['nie', 'id_periodo'] },
  sp_registrar_nota: {
    sql: 'CALL sp_registrar_nota(?, ?, ?, ?, ?, ?, ?, @salida)',
    args: ['nie', 'cod_materia', 'id_periodo', 'act1', 'act2', 'examen', 'dui_docente'],
    salida: true,
    escribe: true,
  },
  sp_notificar_riesgo: { sql: 'CALL sp_notificar_riesgo(?, @salida)', args: ['id_periodo'], salida: true, escribe: true },
  sp_reporte_secciones: { sql: 'CALL sp_reporte_secciones()', args: [] },
  sp_matricular_estudiante: {
    sql: 'CALL sp_matricular_estudiante(?, ?, ?, ?, @salida)',
    args: ['nie', 'id_seccion', 'id_ciclo', USUARIO],
    salida: true,
    escribe: true,
  },
  sp_guardar_notas_autorizadas: {
    sql: 'CALL sp_guardar_notas_autorizadas(?, ?, ?, ?, ?, ?, @salida)',
    args: ['cod_materia', 'id_periodo', 'dui_docente', USUARIO, { fijo: 'consola' }, { json: ['nie', 'act1', 'act2', 'examen'] }],
    salida: true,
    escribe: true,
  },
  sp_retirar_matricula: {
    sql: 'CALL sp_retirar_matricula(?, ?, ?, ?, @salida)',
    args: ['id_matricula', 'motivo', 'observacion', USUARIO],
    salida: true,
    escribe: true,
  },
};

function celda(v: unknown): Celda {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' || typeof v === 'string') return v;
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

const tabla = (campos: FieldPacket[], filas: unknown[][]) => ({
  columnas: campos.map((c) => c.name),
  filas: filas.map((f) => f.map(celda)),
});

const mensajeError = (error: unknown) =>
  (error as { sqlMessage?: string }).sqlMessage ?? (error instanceof Error ? error.message : 'Error');

/**Objetos que existen en la base; en un motor sin rutinas (TiDB) los conteos salen en cero */
export async function getInventarioBd(): Promise<InventarioBd | null> {
  if (!(await requireAdmin())) return null;
  const [[vistas], [rutinas], [triggers]] = await Promise.all([
    db.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM information_schema.views WHERE table_schema = DATABASE()'),
    db
      .query<RowDataPacket[]>('SELECT routine_type AS tipo, COUNT(*) AS n FROM information_schema.routines WHERE routine_schema = DATABASE() GROUP BY routine_type')
      .catch(() => [[] as RowDataPacket[]]),
    db
      .query<RowDataPacket[]>(
        `SELECT trigger_name AS nombre, event_object_table AS tabla, CONCAT(action_timing, ' ', event_manipulation) AS momento
           FROM information_schema.triggers WHERE trigger_schema = DATABASE() ORDER BY event_object_table, trigger_name`
      )
      .catch(() => [[] as RowDataPacket[]]),
  ]);
  const de = (tipo: string) => Number(rutinas.find((r) => r.tipo === tipo)?.n ?? 0);
  return {
    vistas: Number(vistas[0]?.n ?? 0),
    funciones: de('FUNCTION'),
    procedimientos: de('PROCEDURE'),
    triggers: triggers.map((t) => ({ nombre: t.nombre, tabla: t.tabla, momento: t.momento })),
  };
}

/**Primeras filas de una vista de 002_vistas.sql */
export async function consultarVista(nombre: string): Promise<ResultadoObjeto> {
  if (!(await requireAdmin())) return { ok: false };
  const vista = VISTAS.find((v) => v === nombre);
  if (!vista) return { ok: false };
  try {
    const [filas, campos] = await db.query({ sql: `SELECT * FROM ${vista} LIMIT 200`, rowsAsArray: true });
    return { ok: true, ...tabla(campos, filas as unknown[][]) };
  } catch (error) {
    return { ok: false, mensaje: mensajeError(error) };
  }
}

/**Ejecuta una funcion o un procedimiento de la lista con los valores del formulario */
export async function ejecutarObjeto(nombre: string, valores: Record<string, string>): Promise<ResultadoObjeto> {
  const session = await requireAdmin();
  if (!session) return { ok: false };
  const def = Object.hasOwn(OBJETOS, nombre) ? OBJETOS[nombre] : undefined;
  if (!def) return { ok: false };

  const valor = (campo: string) => {
    const v = (valores[campo] ?? '').trim();
    return v === '' ? null : v;
  };
  const params = def.args.map((a) => {
    if (a === USUARIO) return Number(session.user.id);
    if (typeof a === 'string') return valor(a);
    if ('fijo' in a) return a.fijo;
    return JSON.stringify([Object.fromEntries(a.json.map((campo) => [campo, valor(campo) === null ? null : Number(valor(campo))]))]);
  });

  // @salida vive en la sesion de MySQL: CALL y su lectura van por la misma conexion
  const conexion = await db.getConnection();
  try {
    const [resultado, campos] = await conexion.query({ sql: def.sql, rowsAsArray: true }, params);
    const salida: ResultadoObjeto = { ok: true };

    if (def.sql.startsWith('CALL')) {
      // un CALL devuelve [filas, cabecera] si el procedimiento hace SELECT, o solo la cabecera
      if (Array.isArray(resultado) && Array.isArray(resultado[0])) {
        Object.assign(salida, tabla((campos as unknown as FieldPacket[][])[0], resultado[0] as unknown[][]));
      }
    } else {
      const fila = (resultado as unknown[][])[0];
      salida.mensaje = fila?.[0] === null || fila?.[0] === undefined ? 'NULL' : String(celda(fila[0]));
    }

    if (def.salida) {
      const [out] = await conexion.query<RowDataPacket[]>('SELECT @salida AS salida');
      salida.mensaje = out[0]?.salida === null || out[0]?.salida === undefined ? 'NULL' : String(out[0].salida);
    }
    if (def.escribe) revalidatePath('/dashboard', 'layout');
    return salida;
  } catch (error) {
    return { ok: false, mensaje: mensajeError(error) };
  } finally {
    conexion.release();
  }
}
