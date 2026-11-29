'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  resetPasswordUsuario,
  cambiarEstadoUsuario,
  cambiarRolUsuarioAction,
} from '@/app/actions/admin';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { Badge, TONO_USUARIO } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { inputSmClass } from '@/components/ui/form-field';
import { useFormAction } from '@/hooks/use-form-action';

export interface UsuarioFila {
  id_usuario: number;
  email: string;
  id_rol: number;
  estado: 'Activo' | 'Inactivo' | 'Bloqueado';
  nombre: string | null;
  ultimoAccesoTexto: string;
  ultimoAccesoMs: number | null;
}

export interface RolOpcion {
  id_rol: number;
  nombre: string;
}

interface Props {
  usuarios: UsuarioFila[];
  roles: RolOpcion[];
  selfId: string;
  puedeEditar: boolean;
  puedeBloquear: boolean;
}

/**Selector de rol de una fila: guarda y avisa con toast como el resto de acciones */
function RolForm({ usuario, roles, label }: { usuario: UsuarioFila; roles: RolOpcion[]; label: string }) {
  const { pending, onSubmit } = useFormAction(cambiarRolUsuarioAction, { toastErrors: true });
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2">
      <input type="hidden" name="id" value={usuario.id_usuario} />
      <select name="rol" defaultValue={usuario.id_rol} className={`${inputSmClass} w-auto text-xs`}>
        {roles.map((r) => (
          <option key={r.id_rol} value={r.id_rol}>
            {r.nombre}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className={buttonClass.pill}>
        {label}
      </button>
    </form>
  );
}

type Pendiente =
  | { tipo: 'estado'; usuario: UsuarioFila }
  | { tipo: 'reset'; usuario: UsuarioFila };

export function UsuariosTable({ usuarios, roles, selfId, puedeEditar, puedeBloquear }: Props) {
  const t = useTranslations('usuarios');
  const toast = useToast();
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [resetResultado, setResetResultado] = useState<{ email: string; password: string } | null>(null);

  async function confirmarPendiente() {
    if (!pendiente) return;
    if (pendiente.tipo === 'estado') {
      const nuevo = pendiente.usuario.estado === 'Bloqueado' ? 'Activo' : 'Bloqueado';
      const r = await cambiarEstadoUsuario(pendiente.usuario.id_usuario, nuevo);
      if (r.success) toast.success(nuevo === 'Bloqueado' ? t('bloqueado') : t('desbloqueado'));
      else toast.error(r.message);
      return;
    }
    const r = await resetPasswordUsuario(pendiente.usuario.id_usuario);
    if (r.success) setResetResultado({ email: r.email, password: r.password });
    else toast.error(r.message);
  }

  const columnas: Column<UsuarioFila>[] = [
    {
      key: 'usuario',
      header: t('colUsuario'),
      sortable: true,
      sortValue: (u) => u.nombre ?? u.email,
      render: (u) => (
        <>
          <p className="font-medium text-slate-800 dark:text-slate-100">
            {u.nombre ?? '—'}
            {String(u.id_usuario) === selfId && (
              <span className="ml-2 rounded-full bg-intess-light px-2 py-0.5 text-[10px] font-semibold uppercase text-intess dark:bg-intess/20 dark:text-intess-accent">
                {t('tu')}
              </span>
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
        </>
      ),
    },
    {
      key: 'rol',
      header: t('colRol'),
      sortable: true,
      sortValue: (u) => roles.find((r) => r.id_rol === u.id_rol)?.nombre ?? '',
      render: (u) =>
        !puedeEditar || String(u.id_usuario) === selfId ? (
          <span className="text-slate-600 dark:text-slate-300">
            {roles.find((r) => r.id_rol === u.id_rol)?.nombre}
          </span>
        ) : (
          <RolForm usuario={u} roles={roles} label={t('guardarRol')} />
        ),
    },
    {
      key: 'estado',
      header: t('colEstado'),
      sortable: true,
      render: (u) => (
        <Badge tono={TONO_USUARIO[u.estado]}>{t(`estados.${u.estado}`)}</Badge>
      ),
    },
    {
      key: 'acceso',
      header: t('colAcceso'),
      sortable: true,
      sortValue: (u) => u.ultimoAccesoMs,
      className: 'whitespace-nowrap text-xs',
      render: (u) => <span className="text-slate-500 dark:text-slate-400">{u.ultimoAccesoTexto}</span>,
    },
    {
      key: 'acciones',
      header: t('colAcciones'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (u) => {
        if (String(u.id_usuario) === selfId) return null;
        return (
          <div className="flex justify-end gap-2">
            {puedeEditar && (
              <button
                type="button"
                onClick={() => setPendiente({ tipo: 'reset', usuario: u })}
                className={buttonClass.pillNeutral}
              >
                {t('restablecer')}
              </button>
            )}
            {puedeBloquear && (
              <button
                type="button"
                onClick={() => setPendiente({ tipo: 'estado', usuario: u })}
                className={u.estado === 'Bloqueado' ? buttonClass.pillSuccess : buttonClass.pillDanger}
              >
                {u.estado === 'Bloqueado' ? t('desbloquear') : t('bloquear')}
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        columns={columnas}
        rows={usuarios}
        rowKey={(u) => u.id_usuario}
        pageSize={15}
        searchText={(u) => `${u.nombre ?? ''} ${u.email}`}
        emptyMessage={t('empty')}
      />

      <ConfirmModal
        open={pendiente !== null}
        onClose={() => setPendiente(null)}
        onConfirm={confirmarPendiente}
        danger={pendiente?.tipo === 'reset' || pendiente?.usuario.estado !== 'Bloqueado'}
        title={
          pendiente?.tipo === 'reset'
            ? t('restablecerTitle')
            : pendiente?.usuario.estado === 'Bloqueado'
              ? t('desbloquearTitle')
              : t('bloquearTitle')
        }
        message={
          pendiente
            ? t(
                pendiente.tipo === 'reset'
                  ? 'restablecerTexto'
                  : pendiente.usuario.estado === 'Bloqueado'
                    ? 'desbloquearTexto'
                    : 'bloquearTexto',
                { email: pendiente.usuario.email }
              )
            : ''
        }
      />

      <Modal
        title={t('restablecidaTitle')}
        open={resetResultado !== null}
        onClose={() => setResetResultado(null)}
      >
        {resetResultado && (
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
            <p>{t('restablecidaTexto', { email: resetResultado.email })}</p>
            <p className="select-all rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-center font-mono text-lg tracking-wider text-intess-dark dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              {resetResultado.password}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('restablecidaAyuda')}</p>
          </div>
        )}
      </Modal>
    </>
  );
}
