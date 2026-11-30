import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

/**Pantalla 404 compartida: la usan el not-found de la raiz y el del panel */
export async function NoEncontrada() {
  const t = await getTranslations('noEncontrada');

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-1 items-center justify-center px-4 py-16 sm:px-6">
      <div className="w-full max-w-md text-center">
        <div className="relative mx-auto flex h-40 items-center justify-center">
          <span
            aria-hidden="true"
            className="select-none text-[9rem] font-black leading-none tracking-tighter text-slate-200 dark:text-slate-800"
          >
            404
          </span>
          <span className="absolute flex h-16 w-16 items-center justify-center rounded-2xl bg-intess text-white shadow-lg shadow-intess/30">
            <svg
              aria-hidden="true"
              className="h-8 w-8"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5M8.5 8.5l4 4M12.5 8.5l-4 4" />
            </svg>
          </span>
        </div>

        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-intess dark:text-intess-accent">
          {t('codigo')}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-intess-dark dark:text-slate-100">{t('title')}</h1>
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('texto')}</p>

        <Link
          href="/dashboard"
          className="mt-8 inline-flex items-center gap-2 rounded-lg bg-intess px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-intess-dark dark:hover:bg-intess/80"
        >
          <span aria-hidden="true">←</span>
          {t('inicio')}
        </Link>
      </div>
    </div>
  );
}
