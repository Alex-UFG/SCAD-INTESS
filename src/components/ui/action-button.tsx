'use client';

import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { buttonClass } from '@/components/ui/button';
import { useFormAction } from '@/hooks/use-form-action';
import type { ActionState } from '@/types/actions';

interface ActionButtonProps {
  /**Server action con firma (prev, formData) */
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  /**Campos ocultos que se envian */
  fields: Record<string, string | number>;
  label: string;
  /**Si se indica, pide confirmacion antes de ejecutar */
  confirm?: { title: string; text: string };
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Boton que dispara una server action (con confirmacion opcional) y muestra
 * el mensaje resultante como toast. Para cambios de estado y bajas.
 */
export function ActionButton({ action, fields, label, confirm, danger, disabled, className }: ActionButtonProps) {
  const { pending, run } = useFormAction(action, { toastErrors: true });
  const [abierto, setAbierto] = useState(false);

  const ejecutar = () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, String(v));
    run(fd);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => (confirm ? setAbierto(true) : ejecutar())}
        className={`${danger ? buttonClass.pillDanger : buttonClass.pill} ${className ?? ''}`}
      >
        {label}
      </button>
      {confirm && (
        <ConfirmModal
          open={abierto}
          title={confirm.title}
          message={confirm.text}
          confirmLabel={label}
          onConfirm={ejecutar}
          onClose={() => setAbierto(false)}
          danger={danger}
        />
      )}
    </>
  );
}
