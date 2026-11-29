import Link from 'next/link';
import type { MiMatricula } from '@/app/actions/portal';

/**Ciclo a mostrar: el pedido en la URL si el estudiante tiene matricula en el, si no el Activo, si no el mas reciente */
export function elegirMatricula(matriculas: MiMatricula[], cicloParam: string | string[] | undefined): MiMatricula | undefined {
  const pedido = Number(Array.isArray(cicloParam) ? cicloParam[0] : cicloParam);
  return (
    matriculas.find((m) => m.id_ciclo === pedido) ??
    matriculas.find((m) => m.ciclo_estado === 'Activo') ??
    matriculas[0]
  );
}

/**Pestanas de ciclo del portal; no se dibuja si el estudiante solo tiene un ciclo */
export function SelectorCiclo({ base, matriculas, actual }: { base: string; matriculas: MiMatricula[]; actual: number }) {
  if (matriculas.length < 2) return null;
  return (
    <nav className="mt-4 flex flex-wrap gap-2">
      {matriculas.map((m) => {
        const activo = m.id_ciclo === actual;
        return (
          <Link
            key={m.id_ciclo}
            href={`${base}?ciclo=${m.id_ciclo}`}
            aria-current={activo ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              activo
                ? 'border-intess bg-intess text-white'
                : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {m.anio}
          </Link>
        );
      })}
    </nav>
  );
}
