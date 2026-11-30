'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/button';
import { inputSmClass } from '@/components/ui/form-field';
import { avisarNavegacion } from '@/lib/navegacion';

export type SortDir = 'asc' | 'desc';

export interface Column<T> {
  key: string;
  header: ReactNode;
  sortable?: boolean;
  sortValue?: (row: T) => string | number | Date | null | undefined;
  render?: (row: T) => ReactNode;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  pageSize?: number;
  initialSort?: { key: string; dir: SortDir };
  searchText?: (row: T) => string;
  emptyMessage?: string;
  toolbar?: ReactNode;
  /**Detalle de la fila: se abre con doble clic. Debe ser estable (useCallback o funcion de modulo) */
  rowHref?: (row: T) => string | undefined;
}

/**Controles de una fila que ya responden al clic: un doble clic sobre ellos no navega */
const INTERACTIVOS = 'a, button, input, select, textarea, label, [role="button"]';

const ALIGN: Record<NonNullable<Column<unknown>['align']>, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

function valorCelda<T>(row: T, col: Column<T>): unknown {
  if (col.sortValue) return col.sortValue(row);
  return (row as Record<string, unknown>)[col.key];
}

function comparar(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  pageSize = 10,
  initialSort,
  searchText,
  emptyMessage,
  toolbar,
  rowHref,
}: DataTableProps<T>) {
  const t = useTranslations('common.tabla');
  const router = useRouter();
  const [sort, setSort] = useState<{ key: string; dir: SortDir } | null>(initialSort ?? null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtradas = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q || !searchText) return rows;
    return rows.filter((r) => searchText(r).toLocaleLowerCase().includes(q));
  }, [rows, query, searchText]);

  const ordenadas = useMemo(() => {
    if (!sort) return filtradas;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return filtradas;
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...filtradas].sort((a, b) => comparar(valorCelda(a, col), valorCelda(b, col)) * factor);
  }, [filtradas, sort, columns]);

  const totalPaginas = pageSize > 0 ? Math.max(1, Math.ceil(ordenadas.length / pageSize)) : 1;
  const paginaActual = Math.min(page, totalPaginas);
  const visibles =
    pageSize > 0
      ? ordenadas.slice((paginaActual - 1) * pageSize, paginaActual * pageSize)
      : ordenadas;

  function toggleSort(col: Column<T>) {
    if (!col.sortable) return;
    setSort((prev) =>
      prev?.key === col.key
        ? { key: col.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key: col.key, dir: 'asc' }
    );
    setPage(1);
  }

  return (
    <div className="flex flex-col">
      {(searchText || toolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3">
          {searchText ? (
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t('buscar')}
              aria-label={t('buscar')}
              className={`${inputSmClass} max-w-xs`}
            />
          ) : (
            <span />
          )}
          <div className="contents">{toolbar}</div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-y border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {columns.map((col) => {
                const activa = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={activa ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={`px-4 py-2.5 font-medium ${ALIGN[col.align ?? 'left']} ${col.className ?? ''}`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className="inline-flex items-center gap-1 uppercase hover:text-intess dark:hover:text-intess-accent"
                      >
                        {col.header}
                        <span aria-hidden="true" className={activa ? 'text-intess dark:text-intess-accent' : 'text-slate-300 dark:text-slate-600'}>
                          {activa && sort.dir === 'desc' ? '▼' : '▲'}
                        </span>
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibles.map((row) => {
              const href = rowHref?.(row);
              return (
              <tr
                key={rowKey(row)}
                title={href ? t('abrirDobleClic') : undefined}
                onDoubleClick={
                  href
                    ? (e) => {
                        if ((e.target as HTMLElement).closest(INTERACTIVOS)) return;
                        // el doble clic selecciona la palabra bajo el cursor
                        window.getSelection()?.removeAllRanges();
                        avisarNavegacion();
                        router.push(href);
                      }
                    : undefined
                }
                className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${href ? 'cursor-pointer' : ''}`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-slate-700 dark:text-slate-200 ${ALIGN[col.align ?? 'left']} ${col.className ?? ''}`}
                  >
                    {col.render ? col.render(row) : String(valorCelda(row, col) ?? '—')}
                  </td>
                ))}
              </tr>
              );
            })}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {/* la tabla tiene filas pero la busqueda las descarto todas: no es lo mismo que estar vacia */}
                  {rows.length > 0 && query.trim() ? t('sinCoincidencias', { busqueda: query.trim() }) : (emptyMessage ?? t('empty'))}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pageSize > 0 && ordenadas.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            {t('resumen', {
              from: (paginaActual - 1) * pageSize + 1,
              to: Math.min(paginaActual * pageSize, ordenadas.length),
              total: ordenadas.length,
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={paginaActual <= 1}
              className={buttonClass.pillNeutral}
            >
              {t('anterior')}
            </button>
            <span className="tabular-nums">
              {t('pagina', { page: paginaActual, total: totalPaginas })}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPaginas, p + 1))}
              disabled={paginaActual >= totalPaginas}
              className={buttonClass.pillNeutral}
            >
              {t('siguiente')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
