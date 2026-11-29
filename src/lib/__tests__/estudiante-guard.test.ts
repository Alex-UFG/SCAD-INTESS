import { describe, it, expect } from 'vitest';
import { debeIrAlPortal } from '../estudiante-guard';
import { ROL_ADMIN, ROL_DOCENTE, ROL_ESTUDIANTE } from '../roles';

describe('debeIrAlPortal', () => {
  it('deja al estudiante en su portal, su cuenta y sus notificaciones', () => {
    for (const ruta of ['/dashboard/mi-expediente', '/dashboard/mis-notas', '/dashboard/mi-asistencia', '/dashboard/cuenta', '/dashboard/notificaciones']) {
      expect(debeIrAlPortal(ROL_ESTUDIANTE, ruta)).toBe(false);
    }
  });

  it('saca al estudiante de las rutas del personal', () => {
    for (const ruta of ['/dashboard', '/dashboard/estudiantes', '/dashboard/estudiantes/123', '/dashboard/notas', '/dashboard/boletas/123']) {
      expect(debeIrAlPortal(ROL_ESTUDIANTE, ruta)).toBe(true);
    }
  });

  it('no confunde una ruta del personal que empieza igual que una permitida', () => {
    expect(debeIrAlPortal(ROL_ESTUDIANTE, '/dashboard/mis-notas-de-todos')).toBe(true);
  });

  it('no afecta a los demas roles', () => {
    expect(debeIrAlPortal(ROL_ADMIN, '/dashboard/estudiantes')).toBe(false);
    expect(debeIrAlPortal(ROL_DOCENTE, '/dashboard/notas')).toBe(false);
  });
});
