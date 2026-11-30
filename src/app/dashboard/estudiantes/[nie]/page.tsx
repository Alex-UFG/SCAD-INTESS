import { getLocale, getTranslations } from 'next-intl/server';
import { RowsTable } from '@/components/ui/rows-table';
import { getEstudiantePorNie } from '@/app/actions/estudiantes';
import { getMatriculasPorEstudiante, getCiclosAbiertos } from '@/app/actions/matriculas';
import { getSecciones } from '@/app/actions/secciones';
import { getTutores } from '@/app/actions/tutores';
import { requirePermiso } from '@/lib/permisos';
import { nombreCompleto, formatFecha } from '@/lib/format';
import { EstadoEstudianteBadge } from '@/components/ui/estado-badge';
import { Badge, TONO_MATRICULA } from '@/components/ui/badge';
import { VincularTutorModal } from '@/components/estudiantes/vincular-tutor-modal';
import { MatricularModal } from '@/components/estudiantes/matricular-modal';
import { FotoEstudiante } from '@/components/estudiantes/foto-estudiante';
import { EstadoEstudianteAcciones } from '@/components/estudiantes/estado-estudiante-acciones';
import { DesvincularTutorButton } from '@/components/estudiantes/desvincular-tutor-button';
import { MatriculaAcciones } from '@/components/estudiantes/matricula-acciones';
import { AccesoPortal } from '@/components/estudiantes/acceso-portal';
import { getAccesoEstudiante } from '@/app/actions/acceso-estudiante';
import { getAsistenciaCicloActivo } from '@/app/actions/asistencia';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

export default async function ExpedienteEstudiantePage({ params }: { params: Promise<{ nie: string }> }) {
  const resolvedParams = await params;
  // parseInt solo no basta: '123abc' resolveria al estudiante 123
  if (!/^\d+$/.test(resolvedParams.nie)) return notFound();
  const nie = parseInt(resolvedParams.nie);

  const [t, tCommon, tMatriculas, tTutores, locale, estudiante, matriculas, tutores, ciclos, secciones, puedeCrear, puedeEditar, puedeRetirar, acceso, puedeCrearAcceso, puedeQuitarAcceso, asistencia] =
    await Promise.all([
      getTranslations('estudiantes'),
      getTranslations('common'),
      getTranslations('matriculas'),
      getTranslations('tutores'),
      getLocale(),
      getEstudiantePorNie(nie),
      getMatriculasPorEstudiante(nie),
      getTutores(),
      getCiclosAbiertos(),
      getSecciones(),
      requirePermiso('matricula.crear'),
      requirePermiso('matricula.editar'),
      requirePermiso('matricula.retirar'),
      getAccesoEstudiante(nie),
      requirePermiso('usuarios.crear'),
      requirePermiso('usuarios.editar'),
      getAsistenciaCicloActivo(nie),
    ]);

  if (!estudiante) return notFound();
  const editar = Boolean(puedeEditar);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href="/dashboard/estudiantes" className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
            ← {tCommon('volver')}
          </Link>
          <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('expedienteTitle')}</h1>
        </div>
        {editar && (
          <Link
            href={`/dashboard/estudiantes/${nie}/editar`}
            className={buttonClass.primary}
          >
            {t('editar')}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Datos Personales */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6">
            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 border-b pb-2 dark:border-slate-800">
              {t('datosPersonales')}
            </h2>
            <div className="mb-4">
              <FotoEstudiante nie={nie} fotoUrl={estudiante.foto_url} nombre={estudiante.primer_nombre} puedeEditar={editar} />
            </div>
            <div className="space-y-3">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('nie')}</p>
                <p className="font-medium text-slate-900 dark:text-slate-200">{estudiante.nie}</p>
              </div>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('nombreCompleto')}</p>
                <p className="font-medium text-slate-900 dark:text-slate-200">{nombreCompleto(estudiante)}</p>
              </div>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('fechaNacimiento')}</p>
                <p className="font-medium text-slate-900 dark:text-slate-200">{formatFecha(estudiante.fecha_nacimiento, locale)}</p>
              </div>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('genero')}</p>
                <p className="font-medium text-slate-900 dark:text-slate-200">{t(`generos.${estudiante.genero}`)}</p>
              </div>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('direccion')}</p>
                <p className="font-medium text-slate-900 dark:text-slate-200">{estudiante.direccion || '—'}</p>
              </div>
              {asistencia && (
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t('asistenciaCiclo', { anio: asistencia.anio })}</p>
                  <p className="font-medium text-slate-900 dark:text-slate-200">
                    {asistencia.porcentaje === null ? '—' : (
                      <Link href={`/dashboard/asistencia/${nie}`} className="hover:underline">{asistencia.porcentaje}%</Link>
                    )}
                  </p>
                </div>
              )}
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('estado')}</p>
                <div className="mt-1 flex flex-col gap-3">
                  <EstadoEstudianteBadge estado={estudiante.estado} />
                  {editar && <EstadoEstudianteAcciones nie={nie} estado={estudiante.estado} />}
                </div>
              </div>
            </div>
          </div>

          {/* Cuenta del portal del estudiante */}
          {(acceso || puedeCrearAcceso) && (
            <AccesoPortal nie={nie} acceso={acceso} puedeCrear={Boolean(puedeCrearAcceso)} puedeQuitar={Boolean(puedeQuitarAcceso)} />
          )}
        </div>

        {/* Tutores y Matriculas */}
        <div className="lg:col-span-2 space-y-6">

          {/* Tutores */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-2 mb-4 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">{t('tutoresTitle')}</h2>
              {editar && <VincularTutorModal nie={nie} tutores={tutores} />}
            </div>

            {estudiante.tutores && estudiante.tutores.length > 0 ? (
              <div className="space-y-4">
                {estudiante.tutores.map(tutor => (
                  <div key={tutor.dui_tutor} className="flex justify-between items-start gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-md border border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-200">
                        <Link href={`/dashboard/tutores/${tutor.dui_tutor}`} className="hover:underline">{nombreCompleto(tutor)}</Link>
                        {tutor.pivot.contacto_principal && (
                          <span className="ml-2"><Badge tono="amarillo">{t('principal')}</Badge></span>
                        )}
                      </p>
                      <p className="text-sm text-slate-500">{t('duiLabel')}: {tutor.dui_tutor} • {t('parentescoLabel')}: {tTutores(`parentescos.${tutor.pivot.parentesco}`)}</p>
                      <p className="text-sm text-slate-500">{t('telLabel')}: {tutor.telefono_principal}</p>
                    </div>
                    {editar && <DesvincularTutorButton nie={nie} duiTutor={tutor.dui_tutor} nombre={nombreCompleto(tutor)} />}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 italic">{t('tutoresEmpty')}</p>
            )}
          </div>

          {/* Historial de Matriculas */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-2 mb-4 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">{tMatriculas('historialTitle')}</h2>
              {puedeCrear && estudiante.estado !== 'Egresado' && <MatricularModal nie={nie} ciclos={ciclos} secciones={secciones} />}
            </div>

            <RowsTable
              embedded
              searchable={false}
              pageSize={0}
              emptyText={tMatriculas('historialEmpty')}
              defaultSort={{ column: 0, dir: 'desc' }}
              columns={[
                { header: tMatriculas('colCiclo'), sortable: true },
                { header: tMatriculas('colSeccion'), sortable: true },
                { header: tMatriculas('colEspecialidad'), sortable: true },
                { header: tMatriculas('colFecha'), sortable: true },
                { header: tMatriculas('colEstado'), sortable: true },
                { header: tMatriculas('colAcciones') },
              ]}
              rows={(matriculas ?? []).map((mat) => ({
                key: String(mat.id_matricula),
                cells: [
                  mat.ciclo_anio,
                  `${mat.grado}° ${mat.seccion_nombre}`,
                  mat.especialidad_nombre,
                  formatFecha(mat.fecha_matricula, locale),
                  <div key="e">
                    <Badge tono={TONO_MATRICULA[mat.estado]}>{tMatriculas(`estados.${mat.estado}`)}</Badge>
                    {mat.observaciones && <p className="mt-1 max-w-xs whitespace-pre-line text-xs text-slate-500">{mat.observaciones}</p>}
                  </div>,
                  mat.estado === 'Vigente' ? (
                    <MatriculaAcciones
                      key="a"
                      idMatricula={mat.id_matricula}
                      idSeccion={mat.id_seccion}
                      idCiclo={mat.id_ciclo}
                      secciones={secciones}
                      puedeRetirar={Boolean(puedeRetirar)}
                      puedeTrasladar={editar}
                    />
                  ) : null,
                ],
                sort: [mat.ciclo_anio, `${mat.grado}${mat.seccion_nombre}`, mat.especialidad_nombre, new Date(mat.fecha_matricula).getTime(), mat.estado, null],
                search: '',
              }))}
            />
          </div>

        </div>
      </div>
    </div>
  );
}
