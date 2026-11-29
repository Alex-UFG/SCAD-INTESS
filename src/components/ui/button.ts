/**
 * Estilos de boton compartidos. Se exportan como clases (no como componente)
 * para poder aplicarlos igual a <button>, <Link> y <a>.
 */
const base =
  'inline-flex items-center justify-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const md = 'rounded-md px-4 py-2 text-sm';
const pill = 'rounded-full border px-3 py-1 text-xs';

const solido = 'bg-intess text-white hover:bg-intess/85';
const contorno =
  'border-intess text-intess hover:bg-intess-light dark:border-intess-accent dark:text-intess-accent dark:hover:bg-intess-accent/10';
const neutro =
  'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800';
const peligro =
  'border-reprobado text-reprobado hover:bg-reprobado-bg dark:hover:bg-reprobado/10';
const exito = 'border-aprobado text-aprobado hover:bg-aprobado-bg dark:hover:bg-aprobado/10';

export const buttonClass = {
  /**Accion principal de una pagina o modal */
  primary: `${base} ${md} ${solido}`,
  /**Enviar formulario: igual que primary, mas ancho */
  submit: `${base} rounded-md px-6 py-2 ${solido}`,
  /**Accion principal destructiva (confirmaciones) */
  danger: `${base} ${md} bg-reprobado text-white hover:bg-reprobado/85`,
  /**Accion secundaria */
  outline: `${base} ${md} border ${contorno}`,
  /**Cancelar, limpiar, acciones terciarias */
  neutral: `${base} ${md} border ${neutro}`,
  /**Acciones de fila en tablas y listas */
  pill: `${base} ${pill} ${contorno}`,
  pillNeutral: `${base} ${pill} ${neutro}`,
  pillDanger: `${base} ${pill} ${peligro}`,
  pillSuccess: `${base} ${pill} ${exito}`,
  /**Enlaces de accion en linea */
  link: 'text-sm font-medium text-intess hover:underline disabled:opacity-50 dark:text-intess-accent',
  linkDanger: 'text-xs font-medium text-reprobado hover:underline disabled:opacity-50',
} as const;
