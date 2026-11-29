import type { ReactNode } from 'react';

const TONOS = {
  error: 'border-reprobado/30 bg-reprobado-bg text-reprobado dark:border-reprobado/40 dark:bg-reprobado/15',
  success: 'border-aprobado/30 bg-aprobado-bg text-aprobado dark:border-aprobado/40 dark:bg-aprobado/15',
  warning: 'border-riesgo/30 bg-riesgo-bg text-riesgo dark:border-riesgo/40 dark:bg-riesgo/15',
  info: 'border-intess/30 bg-intess-light text-intess dark:border-intess-accent/40 dark:bg-intess/20 dark:text-intess-accent',
} as const;

export type TonoAlerta = keyof typeof TONOS;

/**Aviso en linea (errores de servidor, advertencias, confirmaciones). Los toasts usan los mismos tonos */
export function Alert({ tono, className, children }: { tono: TonoAlerta; className?: string; children: ReactNode }) {
  return (
    <div
      role={tono === 'error' ? 'alert' : 'status'}
      className={`rounded-md border px-4 py-3 text-sm ${TONOS[tono]} ${className ?? ''}`}
    >
      {children}
    </div>
  );
}
