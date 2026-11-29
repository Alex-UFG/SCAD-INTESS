'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { crearAccesoEstudiante, quitarAccesoEstudiante, type AccesoEstudiante } from '@/app/actions/acceso-estudiante';
import { Alert } from '@/components/ui/alert';
import { Badge, TONO_USUARIO } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormField, ServerErrorBanner, inputClass, submitButtonClass } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';

interface Props {
  nie: number;
  acceso: AccesoEstudiante | null;
  puedeCrear: boolean;
  puedeQuitar: boolean;
}

/**Cuenta del portal del estudiante: crearla o vincularla, y quitar el vinculo */
export function AccesoPortal({ nie, acceso, puedeCrear, puedeQuitar }: Props) {
  const t = useTranslations('estudiantes');
  const tUsuarios = useTranslations('usuarios');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const toast = useToast();
  const [crear, setCrear] = useState(false);
  const [quitar, setQuitar] = useState(false);
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creada, setCreada] = useState<{ email: string; password: string } | null>(null);

  const cerrarCrear = () => {
    setCrear(false);
    setError(null);
    setEmail('');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const r = await crearAccesoEstudiante({ nie, email });
      if (!r.success) {
        setError(r.message);
        return;
      }
      cerrarCrear();
      if (r.password) setCreada({ email: r.email, password: r.password });
      else toast.success(t('acceso.vinculado'));
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  const confirmarQuitar = async () => {
    const r = await quitarAccesoEstudiante(nie);
    if (!r.success) {
      toast.error(r.message);
      return false;
    }
    toast.success(t('acceso.quitado'));
    router.refresh();
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-4 border-b pb-2 text-lg font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
        {t('acceso.title')}
      </h2>

      {acceso ? (
        <div className="space-y-3">
          <p className="break-all font-medium text-slate-900 dark:text-slate-200">{acceso.email}</p>
          <Badge tono={TONO_USUARIO[acceso.estado]}>{tUsuarios(`estados.${acceso.estado}`)}</Badge>
          {!acceso.esEstudiante && <Alert tono="warning">{t('acceso.rolCambiado')}</Alert>}
          {puedeQuitar && (
            <div>
              <button type="button" onClick={() => setQuitar(true)} className={buttonClass.linkDanger}>
                {t('acceso.quitar')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm italic text-slate-500">{t('acceso.sinAcceso')}</p>
          {puedeCrear && (
            <button type="button" onClick={() => setCrear(true)} className={buttonClass.link}>
              {t('acceso.crear')}
            </button>
          )}
        </div>
      )}

      <Modal title={t('acceso.crearTitle')} open={crear} onClose={pending ? () => {} : cerrarCrear}>
        <ServerErrorBanner message={error} />
        <form onSubmit={onSubmit} className="space-y-6">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('acceso.crearTexto')}</p>
          <FormField label={t('acceso.correo')} required hint={t('acceso.correoAyuda')}>
            <input
              type="email"
              required
              maxLength={100}
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
            <button type="submit" disabled={pending} className={submitButtonClass}>
              {pending ? tCommon('guardando') : t('acceso.crear')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal title={t('acceso.creadaTitle')} open={creada !== null} onClose={() => setCreada(null)}>
        {creada && (
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
            <p>{t('acceso.creadaTexto', { email: creada.email })}</p>
            <p className="select-all rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-center font-mono text-lg tracking-wider text-intess-dark dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              {creada.password}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('acceso.creadaAyuda')}</p>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={quitar}
        title={t('acceso.quitar')}
        message={t('acceso.quitarTexto', { email: acceso?.email ?? '' })}
        confirmLabel={t('acceso.quitar')}
        onConfirm={confirmarQuitar}
        onClose={() => setQuitar(false)}
        danger
      />
    </div>
  );
}
