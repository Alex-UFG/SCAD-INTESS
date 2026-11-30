import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import type { RowDataPacket } from 'mysql2';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { getIndicadoresAsistencia } from '@/app/actions/asistencia';
import { getIncidencias } from '@/app/actions/incidencias';
import { accesoDisciplina } from '@/lib/acceso-disciplina';
import { formatFecha } from '@/lib/format';
import { Badge, CLAVE_CUPO, TONO_CUPO, TONO_FALTA, TONO_INCIDENCIA, type EstadoCupo } from '@/components/ui/badge';
import { requirePermiso } from '@/lib/permisos';
import { filasDeProcedimiento } from '@/lib/procedimientos';
import { ROL_ESTUDIANTE } from '@/lib/roles';
import { RUTA_PORTAL } from '@/lib/estudiante-guard';

interface CountRow extends RowDataPacket {
  total: number;
}

interface RolRow extends RowDataPacket {
  nombre: string;
}

interface FilaCupo {
  id_seccion: number;
  seccion: string;
  especialidad: string;
  capacidad: number;
  matriculados: number;
  cupos_libres: number;
  estado: EstadoCupo;
}

/**
 * Cupos de las secciones del ciclo Activo. Los arma sp_reporte_secciones
 * (005_procedimientos.sql), que recorre las secciones con un cursor y calcula
 * cada cupo con fn_cupos_disponibles. Solo para quien consulta matriculas.
 */
async function reporteCupos(): Promise<FilaCupo[]> {
  if (!(await requirePermiso('matricula.ver'))) return [];
  const [[ciclo]] = await db.query<RowDataPacket[]>("SELECT id_ciclo FROM ciclo_escolar WHERE estado = 'Activo' LIMIT 1");
  return ciclo ? filasDeProcedimiento<FilaCupo>('CALL sp_reporte_secciones(?)', [ciclo.id_ciclo]) : [];
}

/**Cuantas incidencias muestra el panel */
const INCIDENCIAS_RECIENTES = 5;

async function contar(tabla: string): Promise<number> {
  const [rows] = await db.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM \`${tabla}\``
  );
  return rows[0]?.total ?? 0;
}

export default async function DashboardPage() {
  const session = await auth();
  if (!session) redirect('/auth');
  // Los indicadores son institucionales: el estudiante entra directo a su portal
  if (session.user.rol === ROL_ESTUDIANTE) redirect(RUTA_PORTAL);

  const [t, tIncidencias, tSecciones, locale] = await Promise.all([
    getTranslations('dash'),
    getTranslations('incidencias'),
    getTranslations('secciones'),
    getLocale(),
  ]);

  // getIncidencias respeta el alcance: sin disciplina.ver solo trae las que registro el usuario
  const [estudiantes, docentes, matriculas, incidencias, roles, asistencia, disciplina, listaIncidencias, cupos] =
    await Promise.all([
      contar('estudiante'),
      contar('docente'),
      contar('matricula'),
      contar('incidencia'),
      db
        .query<RolRow[]>('SELECT nombre FROM rol WHERE id_rol = ? LIMIT 1', [
          session.user.rol,
        ])
        .then(([r]) => r),
      getIndicadoresAsistencia(),
      accesoDisciplina(),
      getIncidencias(),
      reporteCupos(),
    ]);
  const recientes = listaIncidencias.slice(0, INCIDENCIAS_RECIENTES);

  const stats = [
    { key: 'estudiantes', value: estudiantes, href: '/dashboard/estudiantes' },
    { key: 'docentes', value: docentes, href: '/dashboard/usuarios' },
    { key: 'matriculas', value: matriculas, href: '/dashboard/matriculas' },
    { key: 'incidencias', value: incidencias, href: '/dashboard/incidencias' },
  ];

  const accesos = [
    { key: 'paseLista', href: '/dashboard/pase-lista' },
    { key: 'notas', href: '/dashboard/notas' },
    { key: 'incidencia', href: '/dashboard/incidencias' },
    { key: 'reportes', href: '/dashboard/reportes' },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">
        {t('bienvenida', { name: session.user.name ?? session.user.email ?? '' })}
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {roles[0]?.nombre} · {t('subtitle')}
      </p>

      {/* Indicadores */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link
            key={s.key}
            href={s.href}
            className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-intess dark:border-slate-800 dark:bg-slate-900 dark:hover:border-intess-accent"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {t(`indicadores.${s.key}`)}
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-intess-dark dark:text-slate-100">
              {s.value}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {asistencia && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-intess-dark dark:text-slate-100">
              {t('asistenciaTitle')}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(['ausenciasHoy', 'bajoUmbral'] as const).map((k) => (
                <Link
                  key={k}
                  href="/dashboard/asistencia"
                  className="rounded-lg border border-slate-200 p-4 transition-colors hover:border-intess dark:border-slate-700 dark:hover:border-intess-accent"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    {t(`asistencia.${k}`)}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums text-intess-dark dark:text-slate-100">
                    {asistencia[k]}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-intess-dark dark:text-slate-100">
            {t('accesosTitle')}
          </h2>
          <ul className="mt-3 space-y-1.5">
            {accesos.map((a) => (
              <li key={a.key}>
                <Link
                  href={a.href}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-600 transition-colors hover:border-intess hover:text-intess dark:border-slate-700 dark:text-slate-300 dark:hover:border-intess-accent dark:hover:text-intess-accent"
                >
                  {t(`accesos.${a.key}`)}
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {cupos.length > 0 && (
        <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-intess-dark dark:text-slate-100">{t('cuposTitle')}</h2>
            <Link href="/dashboard/secciones" className="text-sm font-medium text-intess hover:underline dark:text-intess-accent">
              {t('cuposVerSecciones')}
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <th scope="col" className="px-2 py-2 font-medium">{t('cuposColSeccion')}</th>
                  <th scope="col" className="px-2 py-2 text-center font-medium">{t('cuposColMatriculados')}</th>
                  <th scope="col" className="px-2 py-2 text-center font-medium">{t('cuposColLibres')}</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">{t('cuposColEstado')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cupos.map((c) => (
                  <tr key={c.id_seccion}>
                    <td className="px-2 py-2.5">
                      <span className="font-medium text-slate-800 dark:text-slate-100">{c.seccion}</span>
                      <span className="ml-2 text-slate-500 dark:text-slate-400">{c.especialidad}</span>
                    </td>
                    <td className="px-2 py-2.5 text-center tabular-nums text-slate-700 dark:text-slate-200">{c.matriculados} / {c.capacidad}</td>
                    <td className="px-2 py-2.5 text-center font-semibold tabular-nums text-slate-800 dark:text-slate-100">{c.cupos_libres}</td>
                    <td className="px-2 py-2.5 text-right">
                      <Badge tono={TONO_CUPO[c.estado]}>{tSecciones(`cupo.${CLAVE_CUPO[c.estado]}`)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {disciplina && (
        <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-intess-dark dark:text-slate-100">
              {t('incidenciasTitle')}
            </h2>
            {recientes.length > 0 && (
              <Link href="/dashboard/incidencias" className="text-sm font-medium text-intess hover:underline dark:text-intess-accent">
                {t('incidenciasVerTodas', { total: listaIncidencias.length })}
              </Link>
            )}
          </div>
          {recientes.length === 0 ? (
            <div className="mt-4 flex h-28 items-center justify-center rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-700">
              <p className="max-w-xs text-center text-sm text-slate-400 dark:text-slate-500">
                {t('incidenciasEmpty')}
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {recientes.map((i) => (
                <li key={i.id_incidencia}>
                  <Link
                    href={`/dashboard/incidencias/${i.id_incidencia}`}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{i.estudiante}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {formatFecha(i.fecha, locale)} · {i.descripcion}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Badge tono={TONO_FALTA[i.tipo_falta]}>{tIncidencias(`tipos.${i.tipo_falta}`)}</Badge>
                      <Badge tono={TONO_INCIDENCIA[i.estado]}>{tIncidencias(`estados.${i.estado}`)}</Badge>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
