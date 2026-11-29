'use client';

import { useTranslations } from 'next-intl';
import { guardarPeriodo, cambiarEstadoPeriodo, type Periodo } from '@/app/actions/ciclos';
import { useFormAction } from '@/hooks/use-form-action';
import { buttonClass } from '@/components/ui/button';
import { ActionMessageBanner, FormField, inputClass } from '@/components/ui/form-field';
import { ActionButton } from '@/components/ui/action-button';
import { Badge, TONO_PERIODO } from '@/components/ui/badge';

function FilaPeriodo({ periodo, editable, cicloActivo }: { periodo: Periodo; editable: boolean; cicloActivo: boolean }) {
  const t = useTranslations('ciclos');

  const tCommon = useTranslations('common');
  const { state, pending, onSubmit } = useFormAction(guardarPeriodo);
  const bloqueado = !editable || periodo.estado === 'Cerrado';

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-800 dark:text-slate-100">
          {t('periodoN', { numero: periodo.numero })}{' '}
          <Badge tono={TONO_PERIODO[periodo.estado]}>{t(`estadosPeriodo.${periodo.estado}`)}</Badge>
        </h3>
        {editable && (
          <div className="flex gap-2">
            {periodo.estado === 'Pendiente' && (
              <ActionButton
                action={cambiarEstadoPeriodo}
                fields={{ id_periodo: periodo.id_periodo, estado: 'Abierto' }}
                label={t('abrirPeriodo')}
                disabled={!cicloActivo}
                confirm={{ title: t('abrirPeriodo'), text: t('confirmarAbrirPeriodo', { numero: periodo.numero }) }}
              />
            )}
            {periodo.estado === 'Abierto' && (
              <ActionButton
                action={cambiarEstadoPeriodo}
                fields={{ id_periodo: periodo.id_periodo, estado: 'Cerrado' }}
                label={t('cerrarPeriodo')}
                danger
                confirm={{ title: t('cerrarPeriodo'), text: t('confirmarCerrarPeriodo', { numero: periodo.numero }) }}
              />
            )}
          </div>
        )}
      </div>
      <ActionMessageBanner state={state} />
      <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <input type="hidden" name="id_periodo" value={periodo.id_periodo} />
        <FormField label={t('fechaInicio')} required error={state.errors?.fecha_inicio?.[0]}>
          <input type="date" name="fecha_inicio" defaultValue={periodo.fecha_inicio} disabled={bloqueado} required className={`${inputClass} disabled:opacity-60`} />
        </FormField>
        <FormField label={t('fechaCierre')} required error={state.errors?.fecha_cierre?.[0]}>
          <input type="date" name="fecha_cierre" defaultValue={periodo.fecha_cierre} disabled={bloqueado} required className={`${inputClass} disabled:opacity-60`} />
        </FormField>
        {!bloqueado && (
          <button type="submit" disabled={pending} className={buttonClass.outline}>
            {pending ? tCommon('guardando') : t('guardarFechas')}
          </button>
        )}
      </form>
    </div>
  );
}

export function Periodos({ periodos, editable, cicloActivo }: { periodos: Periodo[]; editable: boolean; cicloActivo: boolean }) {
  return (
    <div className="space-y-3">
      {periodos.map((p) => (
        <FilaPeriodo key={p.id_periodo} periodo={p} editable={editable} cicloActivo={cicloActivo} />
      ))}
    </div>
  );
}
