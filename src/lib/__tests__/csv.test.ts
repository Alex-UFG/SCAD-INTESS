import { describe, it, expect } from 'vitest';
import { aCsv } from '@/lib/csv';

describe('aCsv', () => {
  it('separa celdas por coma y filas por CRLF; null queda vacio y los numeros pasan tal cual', () => {
    expect(aCsv([['Seccion', 'Promedio', 'Asistencia'], ['A', 7.5, null], ['B', -1, 0]])).toBe('Seccion,Promedio,Asistencia\r\nA,7.5,\r\nB,-1,0');
  });

  it('entrecomilla las celdas con coma, comillas o salto de linea', () => {
    expect(aCsv([['Desarrollo, Software', 'Seccion "A"', 'linea1\nlinea2']])).toBe('"Desarrollo, Software","Seccion ""A""","linea1\nlinea2"');
  });

  it('neutraliza los textos que Excel ejecutaria como formula', () => {
    expect(aCsv([['=SUM(A1:A2)', '+1', '-1', '@cmd', 'a=b']])).toBe("'=SUM(A1:A2),'+1,'-1,'@cmd,a=b");
  });
});
