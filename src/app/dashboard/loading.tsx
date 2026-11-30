import { useTranslations } from 'next-intl';
import { MarcaCarga } from '@/components/layout/marca-carga';

const bloque = 'rounded-md bg-slate-200 dark:bg-slate-800';
const tarjeta = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

/**
 * Esqueleto que Next muestra mientras el servidor prepara cualquier pagina de
 * /dashboard. Imita la forma habitual de las pantallas (titulo, indicadores y
 * tabla) para que el contenido real no "salte" al llegar. El menu lateral y
 * la cabecera no se tocan: pertenecen al layout y siguen visibles.
 */
export default function DashboardLoading() {
  const t = useTranslations('common');

  return (
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <MarcaCarga />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="animate-pulse space-y-2">
          <div className={`${bloque} h-6 w-56`} />
          <div className={`${bloque} h-4 w-80 max-w-full`} />
        </div>
        <p className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
          <svg aria-hidden="true" className="h-4 w-4 animate-spin text-intess dark:text-intess-accent" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" className="opacity-25" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          {t('cargando')}
        </p>
      </div>

      <div aria-hidden="true" className="animate-pulse">
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${tarjeta} p-4`}>
              <div className={`${bloque} h-3 w-20`} />
              <div className={`${bloque} mt-3 h-7 w-12`} />
            </div>
          ))}
        </div>

        <div className={`${tarjeta} mt-6 overflow-hidden`}>
          <div className="px-5 py-4">
            <div className={`${bloque} h-8 w-64 max-w-full`} />
          </div>
          <div className="border-y border-slate-200 px-5 py-3 dark:border-slate-700">
            <div className={`${bloque} h-3 w-2/3`} />
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {[92, 78, 85, 64, 88, 71, 80].map((ancho, i) => (
              <li key={i} className="px-5 py-3.5">
                <div className={`${bloque} h-4`} style={{ width: `${ancho}%` }} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
