import type { Celda } from '@/app/actions/objetos-bd';

/**Tabla simple para el resultado de una vista o de un procedimiento */
export function TablaResultado({ columnas, filas, vacio }: { columnas: string[]; filas: Celda[][]; vacio: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
            {columnas.map((c) => (
              <th key={c} scope="col" className="whitespace-nowrap px-3 py-2 font-mono font-medium">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filas.map((fila, i) => (
            <tr key={i}>
              {fila.map((v, j) => (
                <td key={j} className="whitespace-nowrap px-3 py-1.5 tabular-nums text-slate-700 dark:text-slate-200">
                  {v === null ? <span className="text-slate-400">NULL</span> : v}
                </td>
              ))}
            </tr>
          ))}
          {filas.length === 0 && (
            <tr>
              <td colSpan={Math.max(columnas.length, 1)} className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">{vacio}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
