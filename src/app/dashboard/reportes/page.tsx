import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { getConsolidado } from '@/app/actions/reportes';
import { getCiclos, getPeriodos } from '@/app/actions/ciclos';
import { requirePermiso } from '@/lib/permisos';
import { formatFecha } from '@/lib/format';
import { UMBRAL_INASISTENCIA, hoyISO } from '@/lib/asistencia';
import { NOTA_MINIMA_APROBACION } from '@/lib/notas';
import type { CeldaCsv } from '@/lib/csv';
import { inputClass, submitButtonClass } from '@/components/ui/form-field';
import { RowsTable, type RowsTableRow } from '@/components/ui/rows-table';
import { DescargarPdfBoton } from '@/components/reportes/descargar-pdf-boton';
import { DescargarCsvBoton } from '@/components/reportes/descargar-csv-boton';
import type { DocumentoPdfDatos } from '@/components/reportes/documento-pdf';

export const dynamic = 'force-dynamic';

type Params = Record<string, string | string[] | undefined>;

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const alertaClass = 'font-semibold text-red-600 dark:text-red-400';

export default async function ReportesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  if (!(await requirePermiso('reportes.consolidado'))) redirect('/dashboard');

  const [t, tCiclos, tBoletas, tUi, locale, ciclos] = await Promise.all([
    getTranslations('reportes'),
    getTranslations('ciclos'),
    getTranslations('boletas'),
    getTranslations('ui'),
    getLocale(),
    getCiclos(),
  ]);
  const ciclo = ciclos.find((c) => c.id_ciclo === Number(primero(sp.ciclo))) ?? ciclos.find((c) => c.estado === 'Activo') ?? ciclos[0];
  const periodos = ciclo ? await getPeriodos(ciclo.id_ciclo) : [];
  const periodo =
    periodos.find((p) => p.id_periodo === Number(primero(sp.periodo))) ?? periodos.find((p) => p.estado === 'Abierto') ?? periodos[0];
  const reporte = ciclo && periodo ? await getConsolidado(ciclo.id_ciclo, periodo.id_periodo) : null;

  const nota = (v: number | null) => (v === null ? '—' : v.toFixed(2));
  const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)}%`);
  const bajoPromedio = (v: number | null) => v !== null && v < NOTA_MINIMA_APROBACION;
  const bajaAsistencia = (v: number | null) => v !== null && v < UMBRAL_INASISTENCIA;

  const filtros = (
    <form method="get" className="mt-6 flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="space-y-2">
        <label htmlFor="ciclo" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('ciclo')}</label>
        <select id="ciclo" name="ciclo" defaultValue={ciclo?.id_ciclo ?? ''} className={inputClass}>
          {ciclos.map((c) => (
            <option key={c.id_ciclo} value={c.id_ciclo}>{c.anio} ({tCiclos(`estados.${c.estado}`)})</option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <label htmlFor="periodo" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('periodo')}</label>
        <select id="periodo" name="periodo" defaultValue={periodo?.id_periodo ?? ''} className={inputClass}>
          {periodos.map((p) => (
            <option key={p.id_periodo} value={p.id_periodo}>
              {tCiclos('periodoN', { numero: p.numero })} ({tCiclos(`estadosPeriodo.${p.estado}`)})
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className={submitButtonClass}>{t('ver')}</button>
    </form>
  );

  if (!reporte) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('title')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
        {ciclos.length > 0 && filtros}
        <p className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          {t('sinPeriodo')}
        </p>
      </div>
    );
  }

  const { secciones, totales } = reporte;
  const nombreSeccion = (s: { grado: number; seccion: string }) => `${s.grado}° ${s.seccion}`;
  const rango = t('rango', { inicio: formatFecha(reporte.fechaInicio, locale), cierre: formatFecha(reporte.fechaCierre, locale) });
  const incidenciasTotal = totales.leves + totales.graves + totales.muyGraves;

  const indicadores = [
    { key: 'matriculados', value: String(totales.matriculados), detalle: t('kpi.bajasDetalle', { retirados: totales.retirados, trasladados: totales.trasladados }) },
    { key: 'promedio', value: nota(totales.promedio), detalle: t('kpi.promedioDetalle', { minima: NOTA_MINIMA_APROBACION.toFixed(2) }), alerta: bajoPromedio(totales.promedio) },
    { key: 'enRiesgo', value: String(totales.enRiesgo), detalle: t('kpi.enRiesgoDetalle'), alerta: totales.enRiesgo > 0 },
    { key: 'asistencia', value: pct(totales.asistencia), detalle: t('kpi.asistenciaDetalle', { umbral: UMBRAL_INASISTENCIA }), alerta: bajaAsistencia(totales.asistencia) },
    { key: 'incidencias', value: String(incidenciasTotal), detalle: t('kpi.incidenciasDetalle', { leves: totales.leves, graves: totales.graves, muyGraves: totales.muyGraves }) },
    { key: 'pendientes', value: String(totales.incidenciasPendientes), detalle: t('kpi.pendientesDetalle') },
    { key: 'citaciones', value: String(totales.citaciones), detalle: t('kpi.citacionesDetalle') },
  ];

  const rows: RowsTableRow[] = secciones.map((s) => ({
    key: String(s.id_seccion),
    cells: [
      nombreSeccion(s),
      s.especialidad,
      s.matriculados,
      <span key="p" className={bajoPromedio(s.promedio) ? alertaClass : undefined}>{nota(s.promedio)}</span>,
      s.enRiesgo,
      <span key="a" className={bajaAsistencia(s.asistencia) ? alertaClass : undefined}>{pct(s.asistencia)}</span>,
      s.leves,
      s.graves,
      s.muyGraves,
    ],
    sort: [`${s.grado} ${s.seccion}`, s.especialidad, s.matriculados, s.promedio, s.enRiesgo, s.asistencia, s.leves, s.graves, s.muyGraves],
    search: `${nombreSeccion(s)} ${s.especialidad}`,
  }));

  const sufijo = `${reporte.anio}_P${reporte.numeroPeriodo}`;
  const documento: DocumentoPdfDatos = {
    institucion: tBoletas('doc.institucion'),
    lema: tUi('tagline'),
    titulo: t('doc.titulo'),
    subtitulos: [
      tBoletas('doc.cicloPeriodo', { anio: reporte.anio, numero: reporte.numeroPeriodo }),
      rango,
      tBoletas('doc.emitido', { fecha: formatFecha(hoyISO(), locale) }),
    ],
    datos: indicadores.map((i) => ({ label: t(`kpi.${i.key}`), value: i.value })),
    tabla: {
      columnas: [t('col.seccion'), t('doc.matr'), t('doc.prom'), t('doc.riesgo'), t('doc.asist'), t('col.leves'), t('col.graves'), t('doc.muyGraves')],
      filas: [
        // la especialidad va en la primera celda: el PDF usa esa celda como clave de fila
        ...secciones.map((s) => [
          `${nombreSeccion(s)} · ${s.especialidad}`,
          String(s.matriculados), nota(s.promedio), String(s.enRiesgo), pct(s.asistencia), String(s.leves), String(s.graves), String(s.muyGraves),
        ]),
        ...(secciones.length
          ? [[
              t('doc.total'),
              String(totales.matriculados), nota(totales.promedio), String(totales.enRiesgo), pct(totales.asistencia),
              String(totales.leves), String(totales.graves), String(totales.muyGraves),
            ]]
          : []),
      ],
      vacio: t('empty'),
    },
    firmas: [tBoletas('doc.firmaDireccion')],
  };

  const csv: CeldaCsv[][] = [
    [
      t('csv.grado'), t('col.seccion'), t('col.especialidad'), t('col.matriculados'), t('csv.retirados'), t('csv.trasladados'),
      t('col.promedio'), t('col.enRiesgo'), t('csv.asistencia'), t('col.leves'), t('col.graves'), t('col.muyGraves'),
    ],
    ...secciones.map((s) => [
      s.grado, s.seccion, s.especialidad, s.matriculados, s.retirados, s.trasladados, s.promedio, s.enRiesgo, s.asistencia, s.leves, s.graves, s.muyGraves,
    ]),
    [
      null, t('doc.total'), null, totales.matriculados, totales.retirados, totales.trasladados,
      totales.promedio, totales.enRiesgo, totales.asistencia, totales.leves, totales.graves, totales.muyGraves,
    ],
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <DescargarCsvBoton filas={csv} fileName={`Consolidado_${sufijo}.csv`} label={t('descargarCsv')} />
          <DescargarPdfBoton
            documento={documento}
            fileName={`Consolidado_${sufijo}.pdf`}
            label={tBoletas('descargarPdf')}
            pendingLabel={tBoletas('generandoPdf')}
            errorLabel={tBoletas('errorPdf')}
          />
        </div>
      </div>

      {filtros}

      <h2 className="mt-8 text-sm font-semibold text-intess-dark dark:text-slate-100">
        {tBoletas('doc.cicloPeriodo', { anio: reporte.anio, numero: reporte.numeroPeriodo })}
        <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">{rango}</span>
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicadores.map((i) => (
          <div key={i.key} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{t(`kpi.${i.key}`)}</dt>
            <dd className={`mt-1.5 text-2xl font-bold tabular-nums ${i.alerta ? 'text-red-600 dark:text-red-400' : 'text-intess-dark dark:text-slate-100'}`}>
              {i.value}
            </dd>
            <dd className="mt-1 text-xs text-slate-500 dark:text-slate-400">{i.detalle}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 text-sm font-semibold text-intess-dark dark:text-slate-100">{t('seccionesTitulo')}</h2>
      <div className="mt-3">
        <RowsTable
          columns={[
            { header: t('col.seccion'), sortable: true },
            { header: t('col.especialidad'), sortable: true },
            { header: t('col.matriculados'), sortable: true, align: 'right' },
            { header: t('col.promedio'), sortable: true, align: 'right' },
            { header: t('col.enRiesgo'), sortable: true, align: 'right' },
            { header: t('col.asistencia'), sortable: true, align: 'right' },
            { header: t('col.leves'), sortable: true, align: 'right' },
            { header: t('col.graves'), sortable: true, align: 'right' },
            { header: t('col.muyGraves'), sortable: true, align: 'right' },
          ]}
          rows={rows}
          emptyText={t('empty')}
          pageSize={50}
        />
      </div>
    </div>
  );
}
