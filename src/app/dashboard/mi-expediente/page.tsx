import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { getMiExpediente } from '@/app/actions/portal';
import { requireSession } from '@/lib/session';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { formatFecha } from '@/lib/format';
import { Badge, TONO_MATRICULA } from '@/components/ui/badge';
import { EstadoEstudianteBadge } from '@/components/ui/estado-badge';
import { RowsTable } from '@/components/ui/rows-table';
import { FotoEstudiante } from '@/components/estudiantes/foto-estudiante';
import { PortalAviso } from '@/components/portal/portal-aviso';

export const dynamic = 'force-dynamic';

export default async function MiExpedientePage() {
  const session = await requireSession();
  if (!session) redirect('/auth');
  if (session.user.rol !== ROL_ESTUDIANTE) redirect('/dashboard');

  const [t, tEst, tMat, tTut, locale, expediente] = await Promise.all([
    getTranslations('portal'),
    getTranslations('estudiantes'),
    getTranslations('matriculas'),
    getTranslations('tutores'),
    getLocale(),
    getMiExpediente(),
  ]);
  if (!expediente) return <PortalAviso title={t('expedienteTitle')} texto={t('sinVincular')} />;

  const datos = [
    { label: tEst('nie'), value: expediente.nie },
    { label: tEst('nombreCompleto'), value: expediente.nombre },
    { label: tEst('fechaNacimiento'), value: formatFecha(expediente.fecha_nacimiento, locale) },
    { label: tEst('genero'), value: tEst(`generos.${expediente.genero}`) },
    { label: tEst('direccion'), value: expediente.direccion || '—' },
    ...(expediente.asistencia
      ? [{ label: tEst('asistenciaCiclo', { anio: expediente.asistencia.anio }), value: expediente.asistencia.porcentaje === null ? '—' : `${expediente.asistencia.porcentaje}%` }]
      : []),
  ];
  const card = 'rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900';
  const h2 = 'mb-4 border-b pb-2 text-lg font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('expedienteTitle')}</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('expedienteSubtitle')}</p>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className={`${card} lg:col-span-1`}>
          <h2 className={h2}>{tEst('datosPersonales')}</h2>
          <div className="mb-4">
            <FotoEstudiante nie={expediente.nie} fotoUrl={expediente.foto_url} nombre={expediente.nombre} puedeEditar={false} />
          </div>
          <dl className="space-y-3">
            {datos.map((d) => (
              <div key={d.label}>
                <dt className="text-sm text-slate-500 dark:text-slate-400">{d.label}</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-200">{d.value}</dd>
              </div>
            ))}
            <div>
              <dt className="text-sm text-slate-500 dark:text-slate-400">{tEst('estado')}</dt>
              <dd className="mt-1"><EstadoEstudianteBadge estado={expediente.estado} /></dd>
            </div>
          </dl>
        </section>

        <div className="space-y-6 lg:col-span-2">
          <section className={card}>
            <h2 className={h2}>{tEst('tutoresTitle')}</h2>
            {expediente.tutores.length > 0 ? (
              <ul className="space-y-3">
                {expediente.tutores.map((tutor) => (
                  <li key={`${tutor.nombre}-${tutor.parentesco}`} className="rounded-md border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="font-medium text-slate-900 dark:text-slate-200">
                      {tutor.nombre}
                      {tutor.contacto_principal && <span className="ml-2"><Badge tono="amarillo">{tEst('principal')}</Badge></span>}
                    </p>
                    <p className="text-sm text-slate-500">
                      {tEst('parentescoLabel')}: {tTut(`parentescos.${tutor.parentesco}`)} • {tEst('telLabel')}: {tutor.telefono_principal}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm italic text-slate-500">{t('sinTutores')}</p>
            )}
          </section>

          <section className={card}>
            <h2 className={h2}>{tMat('historialTitle')}</h2>
            <RowsTable
              embedded
              searchable={false}
              pageSize={0}
              emptyText={t('sinMatriculas')}
              defaultSort={{ column: 0, dir: 'desc' }}
              columns={[
                { header: tMat('colCiclo'), sortable: true },
                { header: tMat('colSeccion') },
                { header: tMat('colEspecialidad') },
                { header: tMat('colFecha') },
                { header: tMat('colEstado') },
              ]}
              rows={expediente.matriculas.map((m) => ({
                key: String(m.id_ciclo),
                cells: [
                  m.anio,
                  `${m.grado}° ${m.seccion}`,
                  m.especialidad,
                  formatFecha(m.fecha_matricula, locale),
                  <Badge key="e" tono={TONO_MATRICULA[m.estado]}>{tMat(`estados.${m.estado}`)}</Badge>,
                ],
                sort: [m.anio, null, null, null, null],
                search: '',
              }))}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
