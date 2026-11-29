'use client';

import { BOM_UTF8, aCsv, type CeldaCsv } from '@/lib/csv';

interface Props {
  /**Encabezados y datos, en el orden en que se exportan */
  filas: CeldaCsv[][];
  fileName: string;
  label: string;
}

const buttonClass =
  'rounded-md border border-slate-300 px-6 py-2 font-medium text-slate-700 transition-colors hover:border-intess hover:text-intess dark:border-slate-700 dark:text-slate-200 dark:hover:border-intess-accent dark:hover:text-intess-accent';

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
    <button type="button" onClick={descargar} className={buttonClass}>
      {label}
    </button>
  );
}
