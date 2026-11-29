import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getEstudiantes } from '@/app/actions/estudiantes';
import { requirePermiso } from '@/lib/permisos';
import { nombreCompleto } from '@/lib/format';
import { ESTADOS_ESTUDIANTE, type EstadoEstudiante } from '@/types/persona';
import { EstadoEstudianteBadge } from '@/components/ui/estado-badge';
import { RowsTable, type RowsTableRow } from '@/components/ui/rows-table';
import { buttonClass } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

const ESTADOS = ESTADOS_ESTUDIANTE;
type Params = Record<string, string | string[] | undefined>;

export default async function EstudiantesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const estadoParam = (Array.isArray(sp.estado) ? sp.estado[0] : sp.estado) as EstadoEstudiante | undefined;
  const estado = estadoParam && ESTADOS.includes(estadoParam) ? estadoParam : undefined;

  const [t, estudiantes, puedeCrear] = await Promise.all([
    getTranslations('estudiantes'),
    getEstudiantes(estado ? { estado } : undefined),
    requirePermiso('matricula.crear'),
  ]);

  const rows: RowsTableRow[] = estudiantes.map((est) => ({
    key: String(est.nie),
    href: `/dashboard/estudiantes/${est.nie}`,
    cells: [
      est.nie,
      nombreCompleto(est),
      <EstadoEstudianteBadge key="e" estado={est.estado} />,
      <Link key="v" href={`/dashboard/estudiantes/${est.nie}`} className="text-intess hover:text-intess-dark dark:text-intess-accent dark:hover:text-intess-accent font-medium hover:underline">
        {t('verExpediente')}
      </Link>,
    ],
    sort: [est.nie, nombreCompleto(est), est.estado, null],
    search: `${est.nie} ${nombreCompleto(est)} ${est.estado}`,
  }));

  const filtro = (
    <div className="flex flex-wrap gap-1">
      <Link href="/dashboard/estudiantes" className={`rounded-full px-3 py-1 text-xs font-medium ${!estado ? 'bg-intess text-white' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
        {t('todos')}
      </Link>
      {ESTADOS.map((e) => (
        <Link key={e} href={`/dashboard/estudiantes?estado=${e}`} className={`rounded-full px-3 py-1 text-xs font-medium ${estado === e ? 'bg-intess text-white' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
          {t(`estados.${e}`)}
        </Link>
      ))}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('title')}</h1>
        {puedeCrear && (
          <Link href="/dashboard/estudiantes/nuevo" className={buttonClass.primary}>
            {t('nuevo')}
          </Link>
        )}
      </div>

      <RowsTable
        columns={[
          { header: t('colNie'), sortable: true },
          { header: t('colNombre'), sortable: true },
          { header: t('colEstado'), sortable: true },
          { header: t('colAcciones') },
        ]}
        rows={rows}
        emptyText={t('empty')}
        toolbar={filtro}
        defaultSort={{ column: 1, dir: 'asc' }}
      />
    </div>
  );
}
