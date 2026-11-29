'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { actualizarNombreAction, cambiarPasswordAction } from '@/app/actions/cuenta';
import { FormField, inputClass, submitButtonClass } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { useFormAction } from '@/hooks/use-form-action';

export function FormNombre({ nombreActual }: { nombreActual: string }) {
  const t = useTranslations('cuenta');

  const tCommon = useTranslations('common');
  const { state, pending: isPending, onSubmit } = useFormAction(actualizarNombreAction, { toastErrors: true });

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <FormField label={t('nombre')} required error={state.errors?.nombre?.[0]}>
        <input
          type="text"
          name="nombre"
          defaultValue={nombreActual}
          maxLength={120}
          required
          autoComplete="name"
          className={inputClass}
        />
      </FormField>
      <div className="flex justify-end">
        <button type="submit" disabled={isPending} className={submitButtonClass}>
          {isPending ? tCommon('guardando') : t('guardarNombre')}
        </button>
      </div>
    </form>
  );
}

export function FormPassword({ debeCambiar }: { debeCambiar: boolean }) {
  const t = useTranslations('cuenta');

  const tCommon = useTranslations('common');
  const formRef = useRef<HTMLFormElement>(null);
  const { state, pending: isPending, onSubmit } = useFormAction(cambiarPasswordAction, {
    toastErrors: true,
    onSuccess: () => formRef.current?.reset(),
  });

  return (
    <form ref={formRef} onSubmit={onSubmit} className="mt-4 space-y-4">
      {debeCambiar && (
        <Alert tono="warning">{t('contrasenaTemporal')}</Alert>
      )}
      <FormField label={t('contrasenaActual')} required error={state.errors?.actual?.[0]}>
        <input
          type="password"
          name="actual"
          required
          autoComplete="current-password"
          className={inputClass}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t('contrasenaNueva')} required error={state.errors?.nueva?.[0]}>
          <input
            type="password"
            name="nueva"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            className={inputClass}
          />
        </FormField>
        <FormField
          label={t('contrasenaConfirmar')}
          required
          error={state.errors?.confirmar?.[0]}
        >
          <input
            type="password"
            name="confirmar"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            className={inputClass}
          />
        </FormField>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('contrasenaAyuda')}</p>
      <div className="flex justify-end">
        <button type="submit" disabled={isPending} className={submitButtonClass}>
          {isPending ? tCommon('guardando') : t('guardarContrasena')}
        </button>
      </div>
    </form>
  );
}
