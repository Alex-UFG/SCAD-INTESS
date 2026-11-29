/**Exportacion a CSV (sin BD) */

export type CeldaCsv = string | number | null;

/**Marca de orden de bytes: sin ella Excel abre el UTF-8 como ANSI y rompe las tildes */
export const BOM_UTF8 = '﻿';

/**
 * Un texto que empieza con = + - @ lo ejecuta Excel como formula: se antepone
 * un apostrofo para que lo trate como texto. Los numeros pasan tal cual.
 */
function celda(v: CeldaCsv): string {
  if (v === null) return '';
  if (typeof v === 'number') return String(v);
  const texto = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**Filas separadas por CRLF y celdas por coma (RFC 4180); null queda vacio */
export function aCsv(filas: CeldaCsv[][]): string {
  return filas.map((f) => f.map(celda).join(',')).join('\r\n');
}
