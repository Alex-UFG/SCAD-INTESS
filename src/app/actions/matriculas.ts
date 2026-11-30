'use server';

import { getTranslations } from 'next-intl/server';
import { errorComun } from '@/lib/mensajes';
import { db, getTransaction } from '@/lib/db';
import { RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { CicloEscolar, EstadoMatricula, MatriculaDetalle } from '@/types/academico';
import { MatriculaFormData, matriculaSchema } from '@/lib/validations/matricula';
import { exigirPersonal } from '@/lib/session';
import { requirePermiso } from '@/lib/permisos';
import { ipCliente, registrarAuditoria } from '@/lib/audit';
import { salidaDeProcedimiento } from '@/lib/procedimientos';
import { revalidatePath } from 'next/cache';
import type { ActionState } from '@/types/actions';
import { z } from 'zod';

/**Resultado de las mutaciones de este modulo (claves de `matriculas.errors`) */
export type ResultadoMatricula = ActionState;

export interface MatriculaListado {
  id_matricula: number;
  nie: number;
  primer_nombre: string;
  segundo_nombre: string | null;
  primer_apellido: string;
  segundo_apellido: string | null;
  id_seccion: number;
  seccion_nombre: string;
  grado: number;
  especialidad_nombre: string;
  id_ciclo: number;
  ciclo_anio: number;
  fecha_matricula: Date;
  estado: EstadoMatricula;
  /**Años cumplidos; la calcula la vista */
  edad: number;
}

export async function getMatriculasPorEstudiante(nie: number): Promise<MatriculaDetalle[]> {
  await exigirPersonal();
  try {
    const [rows] = await db.query<RowDataPacket[]>(`
      SELECT m.*,
             s.nombre as seccion_nombre, s.grado,
             e.nombre as especialidad_nombre,
             c.anio as ciclo_anio,
             u.email as registrada_por_email
      FROM matricula m
      INNER JOIN seccion s ON m.id_seccion = s.id_seccion
      INNER JOIN especialidad e ON s.id_especialidad = e.id_especialidad
      INNER JOIN ciclo_escolar c ON m.id_ciclo = c.id_ciclo
      INNER JOIN usuario u ON m.registrada_por = u.id_usuario
      WHERE m.nie = ?
      ORDER BY c.anio DESC
    `, [nie]);

    return rows as MatriculaDetalle[];
  } catch (error) {
    console.error('Error consultando matriculas:', error);
    throw new Error('fetchError');
  }
}

export async function getCiclosAbiertos(): Promise<CicloEscolar[]> {
  await exigirPersonal();
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT * FROM ciclo_escolar WHERE estado <> 'Cerrado' ORDER BY anio DESC"
  );
  return rows as CicloEscolar[];
}

/**Listado general con filtros; sin filtros devuelve el ciclo Activo */
export async function getMatriculas(filtro: {
  idCiclo?: number;
  idSeccion?: number;
  estado?: EstadoMatricula;
} = {}): Promise<MatriculaListado[]> {
  await exigirPersonal();
  const condiciones: string[] = [];
  const params: (number | string)[] = [];

  if (filtro.idCiclo) {
    condiciones.push('m.id_ciclo = ?');
    params.push(filtro.idCiclo);
  } else {
    condiciones.push("m.ciclo_estado = 'Activo'");
  }
  if (filtro.idSeccion) {
    condiciones.push('m.id_seccion = ?');
    params.push(filtro.idSeccion);
  }
  if (filtro.estado) {
    condiciones.push('m.estado = ?');
    params.push(filtro.estado);
  }

  // vw_estudiantes_matriculados (002_vistas.sql) resuelve las uniones y calcula la edad
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT m.id_matricula, m.nie, m.primer_nombre, m.segundo_nombre, m.primer_apellido, m.segundo_apellido, m.edad,
            m.id_seccion, m.seccion_nombre, m.grado, m.especialidad_nombre,
            m.id_ciclo, m.ciclo_anio, m.fecha_matricula, m.estado
       FROM vw_estudiantes_matriculados m
      WHERE ${condiciones.join(' AND ')}
      ORDER BY m.grado, m.seccion_nombre, m.primer_apellido, m.primer_nombre`,
    params
  );
  return rows as MatriculaListado[];
}

interface SeccionBloqueada {
  id_seccion: number;
  id_ciclo: number;
  capacidad_max: number;
  ciclo_estado: string;
  vigentes: number;
}

/**
 * Bloquea la fila de la seccion (FOR UPDATE) y devuelve su ciclo, capacidad y
 * conteo de matriculas Vigentes: dos matriculas concurrentes se serializan y
 * no pueden sobrepasar capacidad_max leyendo el mismo conteo.
 */
async function bloquearSeccion(connection: PoolConnection, idSeccion: number): Promise<SeccionBloqueada | null> {
  const [rows] = await connection.query<RowDataPacket[]>(
    `SELECT s.id_seccion, s.id_ciclo, s.capacidad_max, c.estado AS ciclo_estado
       FROM seccion s INNER JOIN ciclo_escolar c ON c.id_ciclo = s.id_ciclo
      WHERE s.id_seccion = ? FOR UPDATE`,
    [idSeccion]
  );
  if (rows.length === 0) return null;
  const [conteo] = await connection.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS vigentes FROM matricula WHERE id_seccion = ? AND estado = 'Vigente'",
    [idSeccion]
  );
  return { ...(rows[0] as Omit<SeccionBloqueada, 'vigentes'>), vigentes: Number(conteo[0].vigentes) };
}

/**Claves de `matriculas.errors` que devuelven los procedimientos de matricula en p_codigo */
const CODIGOS_MATRICULA = [
  'seccionNoExiste', 'seccionNoPerteneceAlCiclo', 'cicloCerrado', 'estudianteNoExiste', 'estudianteEgresado',
  'yaMatriculado', 'capacidadMaxima', 'matricularError', 'matriculaNoExiste', 'matriculaNoVigente', 'retirarError',
] as const;
type CodigoMatricula = (typeof CODIGOS_MATRICULA)[number];
const esCodigoMatricula = (c: unknown): c is CodigoMatricula => CODIGOS_MATRICULA.includes(c as CodigoMatricula);

/**
 * Matricula mediante sp_matricular_estudiante (005_procedimientos.sql). El
 * procedimiento hace en una transaccion las validaciones, la insercion (con
 * el trigger de cupos), la reactivacion del expediente y la bitacora, y
 * devuelve en p_codigo por que la rechazo.
 */
export async function matricularEstudiante(data: MatriculaFormData): Promise<ResultadoMatricula> {
  const t = await getTranslations('matriculas');
  const session = await requirePermiso('matricula.crear');
  if (!session) return { success: false, message: await errorComun('sinPermiso') };

  const parsed = matriculaSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: await errorComun('revisarCampos'), errors: parsed.error.flatten().fieldErrors };
  }
  const { nie, id_seccion, id_ciclo, fecha_matricula, observaciones } = parsed.data;

  try {
    const r = await salidaDeProcedimiento<{ id: number | null; codigo: string | null; mensaje: string | null }>(
      'CALL sp_matricular_estudiante(?, ?, ?, ?, ?, ?, ?, @id, @codigo, @mensaje)',
      [nie, id_seccion, id_ciclo, fecha_matricula, observaciones || null, Number(session.user.id), await ipCliente()],
      ['id', 'codigo', 'mensaje']
    );
    if (r.codigo !== null) {
      if (r.codigo === 'matricularError') console.error('sp_matricular_estudiante:', r.mensaje);
      return { success: false, message: t(`errors.${esCodigoMatricula(r.codigo) ? r.codigo : 'matricularError'}`) };
    }
    revalidatePath(`/dashboard/estudiantes/${nie}`);
    revalidatePath('/dashboard/matriculas');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error matriculando estudiante:', error);
    return { success: false, message: t('errors.matricularError') };
  }
}

const retiroSchema = z.object({
  id_matricula: z.coerce.number().int().positive(),
  // Retirado: abandona; Trasladado: se va a otra institucion
  motivo: z.enum(['Retirado', 'Trasladado']),
  observaciones: z.string().trim().min(5).max(500),
});

/**
 * Cierra la matricula (Retirado/Trasladado) mediante sp_retirar_matricula
 * (005_procedimientos.sql): en una transaccion cambia el estado, pasa el
 * expediente a Retirado si no conserva otra matricula Vigente y deja ambos
 * cambios en la bitacora.
 */
export async function retirarMatricula(input: unknown): Promise<ResultadoMatricula> {
  const t = await getTranslations('matriculas');
  const session = await requirePermiso('matricula.retirar');
  if (!session) return { success: false, message: await errorComun('sinPermiso') };

  const parsed = retiroSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: await errorComun('revisarCampos'), errors: parsed.error.flatten().fieldErrors };
  }
  const { id_matricula, motivo, observaciones } = parsed.data;

  try {
    const r = await salidaDeProcedimiento<{ nie: number | null; codigo: string | null; mensaje: string | null }>(
      'CALL sp_retirar_matricula(?, ?, ?, ?, ?, @nie, @codigo, @mensaje)',
      [id_matricula, motivo, observaciones, Number(session.user.id), await ipCliente()],
      ['nie', 'codigo', 'mensaje']
    );
    if (r.codigo !== null) {
      if (r.codigo === 'retirarError') console.error('sp_retirar_matricula:', r.mensaje);
      return { success: false, message: t(`errors.${esCodigoMatricula(r.codigo) ? r.codigo : 'retirarError'}`) };
    }
    revalidatePath(`/dashboard/estudiantes/${r.nie}`);
    revalidatePath('/dashboard/matriculas');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error retirando matricula:', error);
    return { success: false, message: t('errors.retirarError') };
  }
}

const trasladoSchema = z.object({
  id_matricula: z.coerce.number().int().positive(),
  id_seccion_destino: z.coerce.number().int().positive(),
  observaciones: z.string().trim().max(500).optional().default(''),
});

/**
 * Cambio de seccion dentro del mismo ciclo. El indice uq (nie, id_ciclo)
 * impide dos filas por ciclo, asi que se actualiza la seccion en la misma
 * matricula; el historial del movimiento queda en log_auditoria.
 */
export async function trasladarMatricula(input: unknown): Promise<ResultadoMatricula> {
  const t = await getTranslations('matriculas');
  const session = await requirePermiso('matricula.editar');
  if (!session) return { success: false, message: await errorComun('sinPermiso') };

  const parsed = trasladoSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: await errorComun('revisarCampos'), errors: parsed.error.flatten().fieldErrors };
  }
  const { id_matricula, id_seccion_destino, observaciones } = parsed.data;
  const connection = await getTransaction();

  try {
    const [rows] = await connection.query<RowDataPacket[]>(
      'SELECT * FROM matricula WHERE id_matricula = ? FOR UPDATE',
      [id_matricula]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return { success: false, message: t('errors.matriculaNoExiste') };
    }
    const anterior = rows[0];
    if (anterior.estado !== 'Vigente') {
      await connection.rollback();
      return { success: false, message: t('errors.matriculaNoVigente') };
    }
    if (anterior.id_seccion === id_seccion_destino) {
      await connection.rollback();
      return { success: false, message: t('errors.mismaSeccion') };
    }

    const destino = await bloquearSeccion(connection, id_seccion_destino);
    if (!destino) {
      await connection.rollback();
      return { success: false, message: t('errors.seccionNoExiste') };
    }
    if (destino.id_ciclo !== anterior.id_ciclo) {
      await connection.rollback();
      return { success: false, message: t('errors.seccionNoPerteneceAlCiclo') };
    }
    if (destino.ciclo_estado === 'Cerrado') {
      await connection.rollback();
      return { success: false, message: t('errors.cicloCerrado') };
    }
    if (destino.vigentes >= destino.capacidad_max) {
      await connection.rollback();
      return { success: false, message: t('errors.capacidadMaxima') };
    }

    await connection.execute(
      `UPDATE matricula
          SET id_seccion = ?, observaciones = CONCAT_WS('\n', observaciones, NULLIF(?, ''))
        WHERE id_matricula = ?`,
      [id_seccion_destino, observaciones, id_matricula]
    );
    await registrarAuditoria(connection, {
      idUsuario: Number(session.user.id),
      tabla: 'matricula',
      idRegistro: id_matricula,
      accion: 'UPDATE',
      datosAnteriores: { id_seccion: anterior.id_seccion },
      datos: { id_seccion: id_seccion_destino, observaciones, motivo: 'traslado' },
    });

    await connection.commit();
    revalidatePath(`/dashboard/estudiantes/${anterior.nie}`);
    revalidatePath('/dashboard/matriculas');
    return { success: true };
  } catch (error) {
    await connection.rollback();
    console.error('Error trasladando matricula:', error);
    return { success: false, message: t('errors.trasladarError') };
  } finally {
    connection.release();
  }
}
