'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { EVENTO_NAVEGACION, cargaEnCurso } from '@/lib/navegacion';

/**Si la navegacion no llega a ocurrir (se cancelo o fallo), la barra no debe quedarse para siempre */
const MAXIMO_MS = 15_000;

/**
 * Barra de progreso fija en el borde superior. Aparece en cuanto el usuario
 * pide otra pagina (clic en un enlace interno, formulario de filtros o
 * navegacion por codigo) y sigue encendida hasta que la pagina nueva tiene
 * sus datos.
 *
 * Son dos tramos seguidos. Primero, mientras la URL no cambia: se guarda la
 * URL de partida y la barra se muestra mientras la actual siga siendo esa.
 * Despues, mientras haya un esqueleto de carga en pantalla (cargaEnCurso):
 * Next cambia la URL en cuanto lo muestra, antes de que lleguen los datos.
 */
export function BarraNavegacion() {
  const t = useTranslations('common');
  const pathname = usePathname();
  const search = useSearchParams();
  const url = `${pathname}?${search.toString()}`;

  const [desde, setDesde] = useState<string | null>(null);
  const hayEsqueleto = useSyncExternalStore(cargaEnCurso.suscribir, cargaEnCurso.hay, () => false);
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

  const navegando = desde !== null && desde === url;
  if (!navegando && !hayEsqueleto) return null;

  return (
    <div role="status" aria-live="polite" className="barra-navegacion pointer-events-none fixed inset-x-0 top-0 z-[70] h-1 overflow-hidden print:hidden">
      {/* en tema oscuro el acento institucional casi no se distingue de la cabecera: se usa un tono claro */}
      <div className="barra-navegacion-tramo h-full w-2/5 rounded-full bg-intess-accent shadow-[0_0_8px_var(--color-intess-accent)] dark:bg-sky-400 dark:shadow-[0_0_10px_#38bdf8]" />
      <span className="sr-only">{t('cargando')}</span>
    </div>
  );
}
