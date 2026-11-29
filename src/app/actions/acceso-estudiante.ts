'use server';

import { revalidatePath } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { db, getTransaction, isDuplicateEntry } from '@/lib/db';
import { errorComun } from '@/lib/mensajes';
import { exigirPersonal } from '@/lib/session';
import { requirePermiso } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { PREF_CAMBIAR_PASSWORD } from '@/lib/preferences';
import { generarPasswordTemporal } from '@/lib/password-temporal';
import { nombreCompleto } from '@/lib/format';

export interface AccesoEstudiante {
  email: string;
  estado: 'Activo' | 'Inactivo' | 'Bloqueado';
  /**false si al usuario le cambiaron el rol: la cuenta ya no entra al portal */
  esEstudiante: boolean;
}

/**password solo viene cuando se creo una cuenta nueva (se muestra una vez) */
export type ResultadoAcceso =
  | { success: true; email: string; password?: string }
  | { success: false; message: string };

const accesoSchema = z.object({
  nie: z.coerce.number().int().positive(),
  email: z.email().max(100),
});

/**Cuenta del portal vinculada al estudiante, o null si no tiene */
export async function getAccesoEstudiante(nie: number): Promise<AccesoEstudiante | null> {
  await exigirPersonal();
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT u.email, u.estado, u.id_rol
       FROM estudiante e INNER JOIN usuario u ON u.id_usuario = e.id_usuario
      WHERE e.nie = ?`,
    [nie]
  );
  return rows[0] ? { email: rows[0].email, estado: rows[0].estado, esEstudiante: rows[0].id_rol === ROL_ESTUDIANTE } : null;
}

/**
 * Da acceso al portal a un estudiante. Con un correo nuevo crea el usuario
 * (rol Estudiante, Activo, contrasena temporal que debe cambiar). Con el
 * correo de un usuario que ya tiene rol Estudiante y no esta vinculado a
 * nadie (p. ej. se registro solo y un admin le asigno el rol), lo vincula.
 */
export async function crearAccesoEstudiante(input: unknown): Promise<ResultadoAcceso> {
  const t = await getTranslations('estudiantes');
  const session = await requirePermiso('usuarios.crear');
  if (!session) return { success: false, message: await errorComun('sinPermiso') };

  const parsed = accesoSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: t('acceso.errors.correoInvalido') };
  const { nie } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();

  const connection = await getTransaction();
  try {
    const [estudiantes] = await connection.query<RowDataPacket[]>('SELECT * FROM estudiante WHERE nie = ? FOR UPDATE', [nie]);
    const estudiante = estudiantes[0];
    if (!estudiante) {
      await connection.rollback();
      return { success: false, message: t('errors.noExiste') };
    }
    if (estudiante.id_usuario !== null) {
      await connection.rollback();
      return { success: false, message: t('acceso.errors.yaTieneAcceso') };
    }

    const [usuarios] = await connection.query<RowDataPacket[]>(
      `SELECT u.id_usuario, u.id_rol, (SELECT e.nie FROM estudiante e WHERE e.id_usuario = u.id_usuario) AS nie_vinculado
         FROM usuario u WHERE u.email = ? FOR UPDATE`,
      [email]
    );
    const existente = usuarios[0];
    let idUsuario: number;
    let password: string | undefined;

    if (existente) {
      if (existente.id_rol !== ROL_ESTUDIANTE || existente.nie_vinculado !== null) {
        await connection.rollback();
        return { success: false, message: t('acceso.errors.correoEnUso') };
      }
      idUsuario = existente.id_usuario;
    } else {
      password = generarPasswordTemporal();
      const [res] = await connection.execute<ResultSetHeader>(
        "INSERT INTO usuario (email, password_hash, id_rol, estado) VALUES (?, ?, ?, 'Activo')",
        [email, await bcrypt.hash(password, 10), ROL_ESTUDIANTE]
      );
      idUsuario = res.insertId;
      await connection.query('INSERT INTO usuario_preferencia (id_usuario, clave, valor) VALUES ?', [
        [
          [idUsuario, 'nombre', nombreCompleto(estudiante as Parameters<typeof nombreCompleto>[0])],
          [idUsuario, PREF_CAMBIAR_PASSWORD, '1'],
        ],
      ]);
    }

    await connection.execute('UPDATE estudiante SET id_usuario = ? WHERE nie = ?', [idUsuario, nie]);
    await registrarAuditoria(connection, {
      idUsuario: Number(session.user.id),
      tabla: 'estudiante',
      idRegistro: nie,
      accion: 'UPDATE',
      datosAnteriores: { id_usuario: null },
      datos: { id_usuario: idUsuario, email, cuenta_nueva: !existente },
    });
    await connection.commit();
    revalidatePath(`/dashboard/estudiantes/${nie}`);
    revalidatePath('/dashboard/usuarios');
    return { success: true, email, password };
  } catch (error) {
    await connection.rollback();
    if (isDuplicateEntry(error)) return { success: false, message: t('acceso.errors.correoEnUso') };
    console.error('Error creando acceso de estudiante:', error);
    return { success: false, message: await errorComun('errorServidor') };
  } finally {
    connection.release();
  }
}

/**
 * Quita el vinculo: la cuenta deja de ver los datos del estudiante de
 * inmediato. El usuario no se borra (tiene auditoria); se bloquea desde Usuarios.
 */
export async function quitarAccesoEstudiante(nie: number): Promise<{ success: true } | { success: false; message: string }> {
  const t = await getTranslations('estudiantes');
  const session = await requirePermiso('usuarios.editar');
  if (!session) return { success: false, message: await errorComun('sinPermiso') };
  if (!Number.isInteger(nie) || nie <= 0) return { success: false, message: await errorComun('revisarCampos') };

  const connection = await getTransaction();
  try {
    const [rows] = await connection.query<RowDataPacket[]>('SELECT id_usuario FROM estudiante WHERE nie = ? FOR UPDATE', [nie]);
    if (!rows[0]) {
      await connection.rollback();
      return { success: false, message: t('errors.noExiste') };
    }
    if (rows[0].id_usuario === null) {
      await connection.rollback();
      return { success: true };
    }
    await connection.execute('UPDATE estudiante SET id_usuario = NULL WHERE nie = ?', [nie]);
    await registrarAuditoria(connection, {
      idUsuario: Number(session.user.id),
      tabla: 'estudiante',
      idRegistro: nie,
      accion: 'UPDATE',
      datosAnteriores: { id_usuario: rows[0].id_usuario },
      datos: { id_usuario: null },
    });
    await connection.commit();
    revalidatePath(`/dashboard/estudiantes/${nie}`);
    return { success: true };
  } catch (error) {
    await connection.rollback();
    console.error('Error quitando acceso de estudiante:', error);
    return { success: false, message: await errorComun('errorServidor') };
  } finally {
    connection.release();
  }
}
