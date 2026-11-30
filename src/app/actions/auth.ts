'use server';

import { cookies } from 'next/headers';
import { AuthError } from 'next-auth';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { auth, signIn, signOut } from '@/auth';
import { db } from '@/lib/db';
import { registrarAuditoria } from '@/lib/audit';
import { getPreferences, savePreference } from '@/lib/preferences';
import { isLocale, LOCALE_COOKIE, LOCALE_CHOSEN_COOKIE } from '@/i18n/config';

// Rol por defecto para solicitudes de acceso (5 = Docente en 006_datos_iniciales.sql);
// un Admin aprueba la cuenta (estado -> 'Activo') y ajusta el rol definitivo.
const DEFAULT_ROL = 5;

export type AuthActionError =
  | 'credenciales'
  | 'pendienteAprobacion'
  | 'datosInvalidos'
  | 'correoEnUso'
  | 'registroFallido';

export type LoginResult =
  | { ok: true; theme?: string }
  | { ok?: never; error: AuthActionError };

export type RegisterResult = { ok: true } | { ok?: never; error: AuthActionError };

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
  remember: z.boolean().optional(),
});

const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.email().max(100),
    password: z.string().min(8),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword);

interface UsuarioEstadoRow extends RowDataPacket {
  id_usuario: number;
  estado: 'Activo' | 'Inactivo' | 'Bloqueado';
}

export async function loginAction(input: unknown): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { error: 'datosInvalidos' };

  const email = parsed.data.email.trim().toLowerCase();

  try {
    await signIn('credentials', {
      email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      const [rows] = await db.query<UsuarioEstadoRow[]>(
        'SELECT id_usuario, estado FROM usuario WHERE email = ? LIMIT 1',
        [email]
      );
      if (rows[0]?.estado === 'Inactivo') return { error: 'pendienteAprobacion' };
      return { error: 'credenciales' };
    }
    throw error;
  }

  // Sesión creada: hidratar preferencias guardadas en BD (idioma y tema)
  // para que el usuario recupere su configuración en cualquier dispositivo.
  const [rows] = await db.query<UsuarioEstadoRow[]>(
    'SELECT id_usuario, estado FROM usuario WHERE email = ? LIMIT 1',
    [email]
  );
  let theme: string | undefined;
  if (rows[0]) {
    const store = await cookies();
    const prefs = await getPreferences(rows[0].id_usuario);
    const cookieLocale = store.get(LOCALE_COOKIE)?.value;
    const eligioIdiomaEnLogin =
      store.get(LOCALE_CHOSEN_COOKIE)?.value === '1' &&
      cookieLocale !== undefined &&
      isLocale(cookieLocale);

    if (eligioIdiomaEnLogin) {
      await savePreference(rows[0].id_usuario, 'idioma', cookieLocale);
    } else if (prefs.idioma && isLocale(prefs.idioma)) {
      store.set(LOCALE_COOKIE, prefs.idioma, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }
    store.delete(LOCALE_CHOSEN_COOKIE);

    if (prefs.tema === 'dark' || prefs.tema === 'light') theme = prefs.tema;

    await registrarAuditoria(db, {
      idUsuario: rows[0].id_usuario,
      tabla: 'usuario',
      idRegistro: rows[0].id_usuario,
      accion: 'LOGIN',
    }).catch((error) => console.error('Error auditando LOGIN:', error));
  }

  return { ok: true, theme };
}

export async function registerAction(input: unknown): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { error: 'datosInvalidos' };

  const email = parsed.data.email.trim().toLowerCase();
  const { name, password } = parsed.data;

  try {
    const [existing] = await db.query<RowDataPacket[]>(
      'SELECT id_usuario FROM usuario WHERE email = ? LIMIT 1',
      [email]
    );
    if (existing.length > 0) return { error: 'correoEnUso' };

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await db.query<ResultSetHeader>(
      "INSERT INTO usuario (email, password_hash, id_rol, estado) VALUES (?, ?, ?, 'Inactivo')",
      [email, passwordHash, DEFAULT_ROL]
    );
    await db.query(
      "INSERT INTO usuario_preferencia (id_usuario, clave, valor) VALUES (?, 'nombre', ?)",
      [result.insertId, name]
    );
  } catch {
    return { error: 'registroFallido' };
  }

  return { ok: true };
}

export async function signOutAction(): Promise<void> {
  const session = await auth();
  if (session?.user?.id) {
    await registrarAuditoria(db, {
      idUsuario: Number(session.user.id),
      tabla: 'usuario',
      idRegistro: session.user.id,
      accion: 'LOGOUT',
    }).catch((error) => console.error('Error auditando LOGOUT:', error));
  }
  await signOut({ redirectTo: '/auth' });
}
