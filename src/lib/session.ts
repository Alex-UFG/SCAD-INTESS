import { auth } from '@/auth';
import { ROL_ADMIN } from '@/lib/roles';

/**
 * Las server actions son endpoints POST invocables sin pasar por las paginas,
 * asi que toda accion que lea o escriba datos debe verificar la sesion aqui;
 * ocultar el link en el sidebar no es una barrera.
 */
export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return session;
}

/**Sesion obligatoria para lecturas: lanza UNAUTHORIZED si no hay */
export async function exigirSesion() {
  const session = await requireSession();
  if (!session) throw new Error('UNAUTHORIZED');
  return session;
}

/**Sesion con rol de administrador (ROL_ADMIN) o null */
export async function requireAdmin() {
  const session = await requireSession();
  if (!session || session.user.rol !== ROL_ADMIN) return null;
  return session;
}
