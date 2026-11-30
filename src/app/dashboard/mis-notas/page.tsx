import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getMisMatriculas, getMisNotas } from '@/app/actions/portal';
import { requireSession } from '@/lib/session';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { Badge, TONO_PERIODO } from '@/components/ui/badge';
import { RowsTable } from '@/components/ui/rows-table';
import { PortalAviso } from '@/components/portal/portal-aviso';
import { SelectorCiclo, elegirMatricula } from '@/components/portal/selector-ciclo';

export const dynamic = 'force-dynamic';

export default async function MisNotasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession();
  if (!session) redirect('/auth');
  if (session.user.rol !== ROL_ESTUDIANTE) redirect('/dashboard');

  const [t, tNotas, tCiclos, sp, matriculas] = await Promise.all([
    getTranslations('portal'),
    getTranslations('notas'),
    getTranslations('ciclos'),
    searchParams,
    getMisMatriculas(),
  ]);
  if (!matriculas) return <PortalAviso title={t('notasTitle')} texto={t('sinVincular')} />;
  const matricula = elegirMatricula(matriculas, sp.ciclo);
  if (!matricula) return <PortalAviso title={t('notasTitle')} texto={t('sinMatriculas')} />;

  const periodos = await getMisNotas(matricula.id_ciclo);
  const nota = (v: number | null) => (v === null ? '—' : v.toFixed(2));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('notasTitle')}</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {t('cicloSeccion', { anio: matricula.anio, grado: matricula.grado, seccion: matricula.seccion, especialidad: matricula.especialidad })}
      </p>
      <SelectorCiclo base="/dashboard/mis-notas" matriculas={matriculas} actual={matricula.id_ciclo} />

      {periodos.length === 0 && <p className="mt-6 text-sm italic text-slate-500">{t('sinPeriodos')}</p>}

      {periodos.map((p) => (
        <section key={p.id_periodo} className="mt-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-intess-dark dark:text-slate-100">{tCiclos('periodoN', { numero: p.numero })}</h2>
            <Badge tono={TONO_PERIODO[p.estado]}>{tCiclos(`estadosPeriodo.${p.estado}`)}</Badge>
          </div>
          {p.promedioGeneral !== null && (
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
              {t('promedioPeriodo', { promedio: p.promedioGeneral.toFixed(2) })}
              {p.materiasEnRiesgo > 0 && <span className="ml-2"><Badge tono="rojo">{t('materiasEnRiesgo', { total: p.materiasEnRiesgo })}</Badge></span>}
            </p>
          )}
          <RowsTable
            embedded
            searchable={false}
            pageSize={0}
            emptyText={t('sinMaterias')}
            columns={[
              { header: t('colMateria'), sortable: true },
              { header: tNotas('act1'), align: 'center' },
              { header: tNotas('act2'), align: 'center' },
              { header: tNotas('examen'), align: 'center' },
              { header: tNotas('promedio'), sortable: true, align: 'center' },
              { header: tNotas('estado'), align: 'center' },
            ]}
            rows={p.notas.map((n) => ({
              key: n.cod_materia,
              cells: [
                n.materia,
                <span key="1" className="tabular-nums">{nota(n.act1)}</span>,
                <span key="2" className="tabular-nums">{nota(n.act2)}</span>,
                <span key="3" className="tabular-nums">{nota(n.examen)}</span>,
                <span key="p" className="font-bold tabular-nums">{nota(n.promedio)}</span>,
                n.promedio === null ? (
                  <Badge key="e" tono="gris">{tNotas('pendiente')}</Badge>
                ) : (
                  <Badge key="e" tono={n.riesgo_academico ? 'rojo' : 'verde'}>{tNotas(n.riesgo_academico ? 'riesgo' : 'aprobado')}</Badge>
                ),
              ],
              sort: [n.materia, null, null, null, n.promedio, null],
              search: '',
            }))}
          />
        </section>
      ))}

      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        {tNotas('ponderacion')} · {tNotas('notaPie')}
      </p>
    </div>
  );
}
