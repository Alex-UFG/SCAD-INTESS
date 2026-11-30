import type { RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { db } from '@/lib/db';

/**
 * Llamadas a los procedimientos almacenados de 005_procedimientos.sql.
 * Las vistas y las funciones se consultan con un SELECT normal; un CALL
 * devuelve otra forma de resultado y sus parametros OUT viven en la sesion
 * de MySQL, por eso pasan por aqui.
 */

type Valor = string | number | boolean | null;

/**CALL de un procedimiento que termina en un SELECT: devuelve esas filas */
export async function filasDeProcedimiento<T = RowDataPacket>(
  sql: string,
  params: Valor[] = [],
  conexion?: PoolConnection
): Promise<T[]> {
  // un CALL responde [filas, cabecera]; sin SELECT interno, solo la cabecera
  const [resultado] = await (conexion ?? db).query(sql, params);
  return (Array.isArray(resultado) && Array.isArray(resultado[0]) ? resultado[0] : []) as T[];
}

/**
 * CALL de un procedimiento con parametros OUT. En `sql` cada salida se escribe
 * como variable de sesion (@id, @codigo...) y `salidas` lista sus nombres sin
 * la arroba. La lectura va por la misma conexion que el CALL: con el pool
 * suelto podria caer en otra y leer NULL.
 */
export async function salidaDeProcedimiento<T extends Record<string, Valor>>(
  sql: string,
  params: Valor[],
  salidas: (keyof T & string)[],
  conexion?: PoolConnection
): Promise<T> {
  const propia = conexion ?? (await db.getConnection());
  try {
    await propia.query(sql, params);
    const [[fila]] = await propia.query<RowDataPacket[]>(`SELECT ${salidas.map((s) => `@${s} AS \`${s}\``).join(', ')}`);
    return fila as T;
  } finally {
    if (!conexion) propia.release();
  }
}
