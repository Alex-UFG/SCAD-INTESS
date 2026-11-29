import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { getMiAsistencia, getMisMatriculas } from '@/app/actions/portal';
import { requireSession } from '@/lib/session';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { formatFecha } from '@/lib/format';
import { UMBRAL_INASISTENCIA, porcentajeAsistencia, type EstadoAsistencia } from '@/lib/asistencia';
import { Badge, type Tono } from '@/components/ui/badge';
import { RowsTable, type RowsTableRow } from '@/components/ui/rows-table';
import { PortalAviso } from '@/components/portal/portal-aviso';
import { SelectorCiclo, elegirMatricula } from '@/components/portal/selector-ciclo';

export const dynamic = 'force-dynamic';

const TONO_ESTADO: Record<EstadoAsistencia, Tono> = {
  Presente: 'verde',
  Ausente: 'rojo',
  Tardanza: 'amarillo',
  Justificado: 'azul',
};

export default async function MiAsistenciaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession();
  if (!session) redirect('/auth');
  if (session.user.rol !== ROL_ESTUDIANTE) redirect('/dashboard');

  const [t, tAsis, tEstados, locale, sp, matriculas] = await Promise.all([
    getTranslations('portal'),
    getTranslations('asistencia'),
    getTranslations('paseLista.estados'),
    getLocale(),
    searchParams,
    getMisMatriculas(),
  ]);
  if (!matriculas) return <PortalAviso title={t('asistenciaTitle')} texto={t('sinVincular')} />;
  const matricula = elegirMatricula(matriculas, sp.ciclo);
  if (!matricula) return <PortalAviso title={t('asistenciaTitle')} texto={t('sinMatriculas')} />;

  const detalle = await getMiAsistencia(matricula.id_ciclo);
  const cuenta = (estado: EstadoAsistencia) => detalle.filter((d) => d.estado === estado).length;
  const totales = { presentes: cuenta('Presente'), tardanzas: cuenta('Tardanza'), justificados: cuenta('Justificado'), total: detalle.length };
  const porcentaje = porcentajeAsistencia(totales);

  const resumen = [
    { label: tAsis('colTotal'), value: totales.total },
    { label: tAsis('colPresentes'), value: totales.presentes },
    { label: tAsis('colAusentes'), value: cuenta('Ausente') },
    { label: tAsis('colTardanzas'), value: totales.tardanzas },
    { label: tAsis('colJustificados'), value: totales.justificados },
  ];

  const rows: RowsTableRow[] = detalle.map((d, i) => ({
    key: String(i),
    cells: [formatFecha(d.fecha, locale), d.materia, <Badge key="e" tono={TONO_ESTADO[d.estado]}>{tEstados(d.estado)}</Badge>, d.observacion ?? '—'],
    sort: [d.fecha, d.materia, d.estado, d.observacion],
    search: `${d.fecha} ${d.materia} ${tEstados(d.estado)} ${d.observacion ?? ''}`,
  }));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('asistenciaTitle')}</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {t('cicloSeccion', { anio: matricula.anio, grado: matricula.grado, seccion: matricula.seccion, especialidad: matricula.especialidad })}
      </p>
      <SelectorCiclo base="/dashboard/mi-asistencia" matriculas={matriculas} actual={matricula.id_ciclo} />

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {resumen.map((r) => (
          <div key={r.label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{r.label}</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-intess-dark dark:text-slate-100">{r.value}</p>
          </div>
        ))}
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{tAsis('colPorcentaje')}</p>
          <p className="mt-1.5">
            {porcentaje === null ? '—' : <Badge tono={porcentaje < UMBRAL_INASISTENCIA ? 'rojo' : 'verde'}>{porcentaje}%</Badge>}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t('asistenciaUmbral', { umbral: UMBRAL_INASISTENCIA })}</p>

      <div className="mt-6">
        <RowsTable
          columns={[
            { header: tAsis('colFecha'), sortable: true },
            { header: tAsis('colMateria'), sortable: true },
            { header: tAsis('colEstado'), sortable: true },
            { header: tAsis('colObservacion') },
          ]}
          rows={rows}
          emptyText={t('sinAsistencia')}
          defaultSort={{ column: 0, dir: 'desc' }}
        />
      </div>
    </div>
  );
}
