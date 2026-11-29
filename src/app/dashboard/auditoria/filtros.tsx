'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/button';
import { inputSmClass as selectClass } from '@/components/ui/form-field';

interface Props {
  usuarios: { id_usuario: number; email: string; nombre: string | null }[];
  tablas: string[];
  acciones: string[];
  valores: { usuario: string; tabla: string; accion: string; desde: string; hasta: string };
}

export function FiltrosAuditoriaForm({ usuarios, tablas, acciones, valores }: Props) {
  const t = useTranslations('auditoria');
  const hayFiltros = Object.values(valores).some(Boolean);

  return (
    <form
      method="get"
      className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {t('filtroUsuario')}
        <select name="usuario" defaultValue={valores.usuario} className={`mt-1 ${selectClass}`}>
          <option value="">{t('todos')}</option>
          {usuarios.map((u) => (
            <option key={u.id_usuario} value={u.id_usuario}>
              {u.nombre ? `${u.nombre} · ${u.email}` : u.email}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {t('filtroTabla')}
        <select name="tabla" defaultValue={valores.tabla} className={`mt-1 ${selectClass}`}>
          <option value="">{t('todas')}</option>
          {tablas.map((tb) => (
            <option key={tb} value={tb}>
              {tb}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {t('filtroAccion')}
        <select name="accion" defaultValue={valores.accion} className={`mt-1 ${selectClass}`}>
          <option value="">{t('todas')}</option>
          {acciones.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {t('filtroDesde')}
        <input type="date" name="desde" defaultValue={valores.desde} className={`mt-1 ${selectClass}`} />
      </label>
      <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {t('filtroHasta')}
        <input type="date" name="hasta" defaultValue={valores.hasta} className={`mt-1 ${selectClass}`} />
      </label>
      <div className="flex items-end gap-2">
        <button
          type="submit"
          className={buttonClass.primary}
        >
          {t('filtrar')}
        </button>
        {hayFiltros && (
          <Link
            href="/dashboard/auditoria"
            className={buttonClass.neutral}
          >
            {t('limpiar')}
          </Link>
        )}
      </div>
    </form>
  );
}
