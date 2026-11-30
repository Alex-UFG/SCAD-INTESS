'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { EVENTO_NAVEGACION } from '@/lib/navegacion';

/**Si la navegacion no llega a ocurrir (se cancelo o fallo), la barra no debe quedarse para siempre */
const MAXIMO_MS = 15_000;

/**
 * Barra de progreso fija en el borde superior. Aparece en cuanto el usuario
 * pide otra pagina (clic en un enlace interno, formulario de filtros o
 * navegacion por codigo) y se quita sola cuando la URL cambia, es decir,
 * cuando la pagina nueva ya esta en pantalla.
 *
 * No hay efecto que la apague: se guarda la URL desde la que se partio y la
 * barra solo se muestra mientras la URL actual siga siendo esa.
 */
export function BarraNavegacion() {
  const t = useTranslations('common');
  const pathname = usePathname();
  const search = useSearchParams();
  const url = `${pathname}?${search.toString()}`;

  const [desde, setDesde] = useState<string | null>(null);
  const urlActual = useRef(url);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    urlActual.current = url;
  }, [url]);

  useEffect(() => {
    const iniciar = () => {
      setDesde(urlActual.current);
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => setDesde(null), MAXIMO_MS);
    };

    const alHacerClic = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const enlace = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!enlace || enlace.target === '_blank' || enlace.hasAttribute('download')) return;
      if (enlace.origin !== window.location.origin) return;
      // misma pagina (o solo cambia el #ancla): no hay nada que cargar
      if (enlace.pathname === window.location.pathname && enlace.search === window.location.search) return;
      iniciar();
    };

    const alEnviar = (e: SubmitEvent) => {
      // los filtros son formularios GET; los de server actions muestran su propio estado en el boton
      const form = e.target as HTMLFormElement | null;
      if (form?.method?.toLowerCase() === 'get') iniciar();
    };

    document.addEventListener('click', alHacerClic, true);
    document.addEventListener('submit', alEnviar, true);
    window.addEventListener(EVENTO_NAVEGACION, iniciar);
    return () => {
      document.removeEventListener('click', alHacerClic, true);
      document.removeEventListener('submit', alEnviar, true);
      window.removeEventListener(EVENTO_NAVEGACION, iniciar);
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, []);

  if (desde === null || desde !== url) return null;

  return (
    <div role="status" aria-live="polite" className="barra-navegacion pointer-events-none fixed inset-x-0 top-0 z-[70] h-1 overflow-hidden print:hidden">
      <div className="barra-navegacion-tramo h-full w-2/5 rounded-r-full bg-intess-accent shadow-[0_0_8px_var(--color-intess-accent)]" />
      <span className="sr-only">{t('cargando')}</span>
    </div>
  );
}
