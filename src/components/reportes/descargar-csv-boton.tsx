'use client';

import { BOM_UTF8, aCsv, type CeldaCsv } from '@/lib/csv';
import { buttonClass } from '@/components/ui/button';

interface Props {
  /**Encabezados y datos, en el orden en que se exportan */
  filas: CeldaCsv[][];
  fileName: string;
  label: string;
}

export function DescargarCsvBoton({ filas, fileName, label }: Props) {
  const descargar = () => {
    const url = URL.createObjectURL(new Blob([BOM_UTF8, aCsv(filas)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <button type="button" onClick={descargar} className={`${buttonClass.neutral} px-6`}>
      {label}
    </button>
  );
}
