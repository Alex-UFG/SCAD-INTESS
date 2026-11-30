import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { RowDataPacket } from 'mysql2';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/session';
import { consultarVista, getInventarioBd } from '@/app/actions/objetos-bd';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { EjecutarObjeto, type CampoObjeto } from '@/components/base-datos/ejecutar-objeto';
import { TablaResultado } from '@/components/base-datos/tabla-resultado';

export const dynamic = 'force-dynamic';

const VISTAS = ['vw_ocupacion_secciones', 'vw_rendimiento_estudiante', 'vw_resumen_asistencia', 'vw_carga_docente', 'vw_estudiantes_matriculados'];
const TRIGGERS = ['trg_nota_bi', 'trg_nota_bu', 'trg_matricula_bi', 'trg_estudiante_au'];

const h2 = 'text-base font-semibold text-intess-dark dark:text-slate-100';
const parrafo = 'mt-1 text-sm text-slate-500 dark:text-slate-400';

export default async function BaseDatosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await requireAdmin())) redirect('/dashboard');

  const sp = await searchParams;
  const pedida = Array.isArray(sp.vista) ? sp.vista[0] : sp.vista;
  const vista = VISTAS.find((v) => v === pedida) ?? VISTAS[0];

  const [t, inventario, resultadoVista, [periodos], [ciclos], [secciones]] = await Promise.all([
    getTranslations('baseDatos'),
    getInventarioBd(),
    consultarVista(vista),
    db.query<RowDataPacket[]>(
      `SELECT p.id_periodo, p.numero, p.estado, c.anio FROM periodo_evaluativo p
         INNER JOIN ciclo_escolar c ON c.id_ciclo = p.id_ciclo ORDER BY c.anio, p.numero`
    ),
    db.query<RowDataPacket[]>('SELECT id_ciclo, anio, estado FROM ciclo_escolar ORDER BY anio'),
    db.query<RowDataPacket[]>(
      `SELECT s.id_seccion, s.grado, s.nombre, e.nombre AS especialidad, c.anio FROM seccion s
         INNER JOIN especialidad e ON e.id_especialidad = s.id_especialidad
         INNER JOIN ciclo_escolar c ON c.id_ciclo = s.id_ciclo ORDER BY c.anio, s.grado, e.nombre, s.nombre`
    ),
  ]);

  const opPeriodo = periodos.map((p) => ({ value: String(p.id_periodo), label: t('opcionPeriodo', { numero: p.numero, anio: p.anio, estado: p.estado }) }));
  const opCiclo = ciclos.map((c) => ({ value: String(c.id_ciclo), label: `${c.anio} (${c.estado})` }));
  const opSeccion = secciones.map((s) => ({ value: String(s.id_seccion), label: `${s.anio} · ${s.grado}° ${s.nombre} · ${s.especialidad}` }));

  const nie: CampoObjeto = { name: 'nie', label: t('campos.nie'), placeholder: '20260001' };
  const periodo: CampoObjeto = { name: 'id_periodo', label: t('campos.periodo'), opciones: opPeriodo };
  const ciclo: CampoObjeto = { name: 'id_ciclo', label: t('campos.ciclo'), opciones: opCiclo };
  const seccion: CampoObjeto = { name: 'id_seccion', label: t('campos.seccion'), opciones: opSeccion };
  const notas: CampoObjeto[] = [
    { name: 'act1', label: t('campos.act1'), placeholder: '8.50' },
    { name: 'act2', label: t('campos.act2'), placeholder: '7.00' },
    { name: 'examen', label: t('campos.examen'), placeholder: '9.00', opcional: true },
  ];

  const textos = { ejecutar: t('ejecutar'), ejecutando: t('ejecutando'), resultado: t('resultado'), sinFilas: t('sinFilas'), error: t('error') };
  const objeto = (nombre: string, firma: string, campos: CampoObjeto[]) => (
    <EjecutarObjeto key={nombre} objeto={nombre} firma={firma} descripcion={t(`objetos.${nombre}`)} campos={campos} textos={textos} />
  );

  const instalados = new Set(inventario?.triggers.map((x) => x.nombre));
  const sinRutinas = !inventario || inventario.funciones === 0 || inventario.procedimientos === 0;
  const totales = [
    { label: t('invVistas'), value: inventario?.vistas ?? 0 },
    { label: t('invFunciones'), value: inventario?.funciones ?? 0 },
    { label: t('invProcedimientos'), value: inventario?.procedimientos ?? 0 },
    { label: t('invTriggers'), value: inventario?.triggers.length ?? 0 },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('title')}</h1>
      <p className={parrafo}>{t('subtitle')}</p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totales.map((x) => (
          <div key={x.label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{x.label}</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-intess-dark dark:text-slate-100">{x.value}</p>
          </div>
        ))}
      </div>
      {sinRutinas && <Alert tono="warning" className="mt-4">{t('sinRutinas')}</Alert>}

      {/* Vistas */}
      <section className="mt-10">
        <h2 className={h2}>{t('vistasTitle')}</h2>
        <p className={parrafo}>{t('vistasTexto')}</p>
        <nav className="mt-4 flex flex-wrap gap-2">
          {VISTAS.map((v) => (
            <Link
              key={v}
              href={`/dashboard/base-datos?vista=${v}`}
              scroll={false}
              aria-current={v === vista ? 'page' : undefined}
              className={`rounded-full border px-3 py-1 font-mono text-xs transition-colors ${
                v === vista
                  ? 'border-intess bg-intess text-white'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {v}
            </Link>
          ))}
        </nav>
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t(`vistas.${vista}`)}</p>
        <div className="mt-3">
          {resultadoVista.ok && resultadoVista.columnas ? (
            <>
              <TablaResultado columnas={resultadoVista.columnas} filas={resultadoVista.filas ?? []} vacio={t('sinFilas')} />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('limite', { filas: resultadoVista.filas?.length ?? 0 })}</p>
            </>
          ) : (
            <Alert tono="error">{resultadoVista.mensaje ?? t('error')}</Alert>
          )}
        </div>
      </section>

      {/* Funciones */}
      <section className="mt-10">
        <h2 className={h2}>{t('funcionesTitle')}</h2>
        <p className={parrafo}>{t('funcionesTexto')}</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {objeto('fn_calcular_promedio', 'fn_calcular_promedio(act1, act2, examen)', notas)}
          {objeto('fn_cupos_disponibles', 'fn_cupos_disponibles(id_seccion)', [seccion])}
          {objeto('fn_nombre_estudiante', 'fn_nombre_estudiante(nie)', [nie])}
          {objeto('fn_porcentaje_asistencia', 'fn_porcentaje_asistencia(nie, id_ciclo)', [nie, ciclo])}
        </div>
      </section>

      {/* Procedimientos */}
      <section className="mt-10">
        <h2 className={h2}>{t('procedimientosTitle')}</h2>
        <p className={parrafo}>{t('procedimientosTexto')}</p>

        <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('procSimples')}</h3>
        <div className="mt-3 grid gap-4">
          {objeto('sp_boleta_estudiante', 'CALL sp_boleta_estudiante(nie, id_periodo)', [nie, periodo])}
          {objeto('sp_registrar_nota', 'CALL sp_registrar_nota(nie, cod_materia, id_periodo, act1, act2, examen, dui_docente, OUT mensaje)', [
            nie,
            { name: 'cod_materia', label: t('campos.materia'), placeholder: 'MAT-121' },
            periodo,
            ...notas,
            { name: 'dui_docente', label: t('campos.duiDocente'), placeholder: '90000001-1' },
          ])}
        </div>

        <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('procCursores')}</h3>
        <div className="mt-3 grid gap-4">
          {objeto('sp_reporte_secciones', 'CALL sp_reporte_secciones()', [])}
          {objeto('sp_notificar_riesgo', 'CALL sp_notificar_riesgo(id_periodo, OUT total)', [periodo])}
        </div>

        <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('procTransacciones')}</h3>
        <div className="mt-3 grid gap-4">
          {objeto('sp_matricular_estudiante', 'CALL sp_matricular_estudiante(nie, id_seccion, id_ciclo, id_usuario, OUT mensaje)', [nie, seccion, ciclo])}
          {objeto('sp_guardar_notas_autorizadas', 'CALL sp_guardar_notas_autorizadas(cod_materia, id_periodo, dui_docente, id_usuario, ip, notas JSON, OUT mensaje)', [
            { name: 'cod_materia', label: t('campos.materia'), placeholder: 'MAT-121' },
            periodo,
            { name: 'dui_docente', label: t('campos.duiDocente'), placeholder: '90000001-1' },
            nie,
            ...notas,
          ])}
          {objeto('sp_retirar_matricula', 'CALL sp_retirar_matricula(id_matricula, motivo, observacion, id_usuario, OUT mensaje)', [
            { name: 'id_matricula', label: t('campos.idMatricula') },
            { name: 'motivo', label: t('campos.motivo'), opciones: [{ value: 'Retirado', label: 'Retirado' }, { value: 'Trasladado', label: 'Trasladado' }] },
            { name: 'observacion', label: t('campos.observacion'), opcional: true },
          ])}
        </div>
      </section>

      {/* Triggers */}
      <section className="mt-10">
        <h2 className={h2}>{t('triggersTitle')}</h2>
        <p className={parrafo}>{t('triggersTexto')}</p>
        <ul className="mt-4 space-y-3">
          {TRIGGERS.map((nombre) => {
            const info = inventario?.triggers.find((x) => x.nombre === nombre);
            return (
              <li key={nombre} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-sm font-semibold text-intess-dark dark:text-slate-100">{nombre}</p>
                  {info && <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{info.momento} ON {info.tabla}</span>}
                  <Badge tono={instalados.has(nombre) ? 'verde' : 'gris'}>{t(instalados.has(nombre) ? 'instalado' : 'noInstalado')}</Badge>
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t(`triggers.${nombre}.hace`)}</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  <span className="font-medium">{t('comoVerlo')}:</span> {t(`triggers.${nombre}.prueba`)}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
