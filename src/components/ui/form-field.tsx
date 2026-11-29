import { ReactNode } from 'react';
import type { ActionState } from '@/types/actions';
import { Alert } from '@/components/ui/alert';
import { buttonClass } from '@/components/ui/button';

export const inputClass =
  'w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-intess';

/**Controles compactos para barras de filtros y celdas de tabla */
export const inputSmClass =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-intess dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

export const submitButtonClass = buttonClass.submit;

interface FormFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  /**Texto de ayuda bajo el control */
  hint?: ReactNode;
  children: ReactNode;
}

/**Bloque label + control + mensaje de error usado por todos los formularios */
export function FormField({ label, required, error, hint, children }: FormFieldProps) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}{required ? ' *' : ''}</label>
      {children}
      {hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      {error && <p className="text-xs text-reprobado">{error}</p>}
    </div>
  );
}

/**Banner de error devuelto por una server action */
export function ServerErrorBanner({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return <Alert tono="error" className="mb-6">{message}</Alert>;
}

/**Banner de resultado (exito o error) de una server action */
export function ActionMessageBanner({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return <Alert tono={state.success ? 'success' : 'error'} className="mb-6">{state.message}</Alert>;
}
