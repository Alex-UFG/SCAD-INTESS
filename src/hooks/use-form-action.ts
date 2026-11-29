'use client';

import { useCallback, useState, useTransition, type FormEvent } from 'react';
import { useToast } from '@/components/ui/toast';
import type { ActionState } from '@/types/actions';

interface Opciones<R extends ActionState> {
  onSuccess?: (resultado: R) => void;
  /**Los errores sin campo salen como toast en vez de quedar en `state` para un banner */
  toastErrors?: boolean;
}

/**
 * Envia un formulario a una server action sin `<form action>`: React reinicia
 * los campos no controlados al terminar la accion y un error de validacion
 * borraria lo escrito. El exito se anuncia con un toast; el error queda en
 * `state` (banner y errores por campo) o sale como toast con `toastErrors`.
 */
export function useFormAction<R extends ActionState>(
  action: (prev: ActionState, formData: FormData) => Promise<R>,
  { onSuccess, toastErrors = false }: Opciones<R> = {}
) {
  const toast = useToast();
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();

  const run = useCallback(
    (datos: FormData) => {
      start(async () => {
        const r = await action({}, datos);
        if (r.success) {
          setState({});
          if (r.message) toast.success(r.message);
          onSuccess?.(r);
          return;
        }
        if (toastErrors && r.message) toast.error(r.message);
        setState(toastErrors ? { success: false, errors: r.errors } : r);
      });
    },
    [action, onSuccess, toastErrors, toast]
  );

  const onSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      run(new FormData(e.currentTarget));
    },
    [run]
  );

  const reset = useCallback(() => setState({}), []);

  return { state, pending, run, onSubmit, reset };
}
