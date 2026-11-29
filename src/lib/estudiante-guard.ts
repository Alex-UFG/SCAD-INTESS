import { ROL_ESTUDIANTE } from '@/lib/roles';

export const RUTA_PORTAL = '/dashboard/mi-expediente';

/**Unicas rutas del dashboard para el rol Estudiante: su portal, su cuenta y sus avisos */
const RUTAS_ESTUDIANTE = [
  RUTA_PORTAL,
  '/dashboard/mis-notas',
  '/dashboard/mi-asistencia',
  '/dashboard/cuenta',
  '/dashboard/notificaciones',
];

/**
 * true si un Estudiante esta en una ruta del personal y hay que llevarlo a su
 * portal. Es solo navegacion: la barrera real esta en las acciones
 * (exigirPersonal, requirePermiso). Pura para poder probarla sin sesion ni BD.
 */
export function debeIrAlPortal(rol: number, pathname: string): boolean {
  if (rol !== ROL_ESTUDIANTE) return false;
  return !RUTAS_ESTUDIANTE.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
