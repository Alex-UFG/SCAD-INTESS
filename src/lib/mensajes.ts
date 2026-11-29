import { getTranslations } from 'next-intl/server';

export type ErrorComun = 'errorServidor' | 'revisarCampos' | 'noAutorizado' | 'sinPermiso';

/**
 * Mensajes de error que no dependen del modulo (common.errors). Los que nombran
 * la accion concreta ("No tienes permiso para registrar notas") siguen en el
 * namespace de su modulo.
 */
export async function errorComun(clave: ErrorComun): Promise<string> {
  const t = await getTranslations('common');
  return t(`errors.${clave}`);
}
