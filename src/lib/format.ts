interface ConNombre {
  primer_nombre: string;
  segundo_nombre?: string | null;
  primer_apellido: string;
  segundo_apellido?: string | null;
}

/**Nombre completo omitiendo los segmentos nulos o vacios */
export function nombreCompleto(persona: ConNombre): string {
  return [
    persona.primer_nombre,
    persona.segundo_nombre,
    persona.primer_apellido,
    persona.segundo_apellido,
  ]
    .filter(Boolean)
    .join(' ');
}

/**DATE de MySQL llega como Date (timezone Z): se expone como YYYY-MM-DD */
export function fechaIso(d: Date | string): string {
  return typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}

/**
 * Formatea una fecha de columna DATE en el locale activo. El pool usa timezone
 * 'Z', asi que mysql2 entrega la fecha como medianoche UTC; se formatea en UTC
 * para no mostrar el dia anterior en servidores al oeste de UTC.
 */
export function formatFecha(fecha: Date | string, locale: string): string {
  return new Date(fecha).toLocaleDateString(locale, { timeZone: 'UTC' });
}

/**
 * Formatea en el locale activo una fecha-hora que SQL entrega como texto
 * ('YYYY-MM-DD HH:mm', hora de El Salvador). Se interpreta y se formatea en
 * UTC para conservar la hora de pared tal como esta guardada.
 */
export function formatFechaHora(valor: string, locale: string): string {
  const fecha = new Date(`${valor.replace(' ', 'T')}Z`);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString(locale, { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' });
}
