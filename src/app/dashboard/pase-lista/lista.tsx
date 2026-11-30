'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { guardarPaseLista, type PaseLista } from '@/app/actions/asistencia';
import { ESTADOS_ASISTENCIA, type EstadoAsistencia } from '@/lib/asistencia';
import { useFormAction } from '@/hooks/use-form-action';
import { buttonClass } from '@/components/ui/button';
import { inputClass, submitButtonClass } from '@/components/ui/form-field';

export function Lista({ paseLista }: { paseLista: PaseLista }) {
  const t = useTranslations('paseLista');

  const tCommon = useTranslations('common');
  const { carga, fecha, filas } = paseLista;
  const [estados, setEstados] = useState<Record<number, EstadoAsistencia | null>>(
    () => Object.fromEntries(filas.map((f) => [f.nie, f.estado]))
  );
  // Envio manual (useFormAction): con <form action> React reinicia el formulario y los radios quedan en blanco
  const { pending, onSubmit } = useFormAction(guardarPaseLista, { toastErrors: true });

  if (filas.length === 0) {
    return <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{t('sinEstudiantes')}</p>;
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <input type="hidden" name="id_carga" value={carga.id_carga} />
      <input type="hidden" name="fecha" value={fecha} />

      <button
        type="button"
        onClick={() => setEstados(Object.fromEntries(filas.map((f) => [f.nie, 'Presente'])))}
        className={buttonClass.neutral}
      >
        {t('marcarTodos')}
      </button>

      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {filas.map((f) => (
          <li key={f.nie} className="space-y-2 py-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{f.nombre}</p>
            <div role="radiogroup" aria-label={f.nombre} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-x-5 sm:gap-y-1">
              {ESTADOS_ASISTENCIA.map((e) => (
                <label
                  key={e}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 has-checked:border-intess has-checked:bg-intess/5 dark:border-slate-700 dark:text-slate-300 dark:has-checked:border-intess-accent dark:has-checked:bg-intess-accent/10 sm:gap-1.5 sm:rounded-none sm:border-0 sm:p-0 sm:has-checked:bg-transparent dark:sm:has-checked:bg-transparent"
                >
                  <input
                    type="radio"
                    name={`estado[${f.nie}]`}
                    value={e}
                    checked={estados[f.nie] === e}
                    onChange={() => setEstados((prev) => ({ ...prev, [f.nie]: e }))}
                  />
                  {t(`estados.${e}`)}
                </label>
              ))}
            </div>
            {estados[f.nie] === 'Justificado' && (
              <input
                type="text"
                name={`observacion[${f.nie}]`}
                defaultValue={f.observacion ?? ''}
                maxLength={200}
                required
                aria-label={t('observacion')}
                placeholder={t('observacion')}
                className={inputClass}
              />
            )}
          </li>
        ))}
      </ul>

      <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
        <button type="submit" disabled={pending} className={submitButtonClass}>
          {pending ? tCommon('guardando') : t('guardar')}
        </button>
      </div>
    </form>
  );
}
