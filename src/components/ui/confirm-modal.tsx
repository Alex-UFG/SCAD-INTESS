'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Modal } from '@/components/ui/modal';
import { buttonClass } from '@/components/ui/button';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /**Deshabilita confirmar (ej. falta un campo obligatorio) */
  confirmDisabled?: boolean;
  /**Devolver false deja el modal abierto (ej. la accion fallo) */
  onConfirm: () => void | boolean | Promise<void | boolean>;
  onClose: () => void;
  /**Campos adicionales (ej. observacion obligatoria) */
  children?: ReactNode;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  confirmDisabled = false,
  onConfirm,
  onClose,
  children,
}: ConfirmModalProps) {
  const t = useTranslations('common');
  const [pending, setPending] = useState(false);

  async function confirmar() {
    setPending(true);
    try {
      const ok = await onConfirm();
      if (ok !== false) onClose();
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal title={title} open={open} onClose={pending ? () => {} : onClose}>
      <div className="text-sm text-slate-600 dark:text-slate-300">{message}</div>
      {children && <div className="mt-4 space-y-4">{children}</div>}
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className={buttonClass.neutral}
        >
          {cancelLabel ?? t('cancelar')}
        </button>
        <button
          type="button"
          onClick={confirmar}
          disabled={pending || confirmDisabled}
          className={danger ? buttonClass.danger : buttonClass.primary}
        >
          {pending ? t('guardando') : (confirmLabel ?? t('confirmar'))}
        </button>
      </div>
    </Modal>
  );
}
