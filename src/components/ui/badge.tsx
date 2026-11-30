import type { EstadoEstudiante } from '@/types/persona';

const base = 'inline-block px-2.5 py-1 rounded-full text-xs font-semibold';

export const TONOS = {
  verde: 'bg-aprobado-bg text-aprobado dark:bg-aprobado/15',
  amarillo: 'bg-riesgo-bg text-riesgo dark:bg-riesgo/15',
  naranja: 'bg-grave-bg text-grave dark:bg-grave/15',
  rojo: 'bg-reprobado-bg text-reprobado dark:bg-reprobado/15',
  azul: 'bg-intess-light text-intess dark:bg-intess/20 dark:text-intess-accent',
  gris: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
} as const;

export type Tono = keyof typeof TONOS;

/**Etiqueta de estado; el tono lo decide el caller segun el enum de su tabla */
export function Badge({ tono, children }: { tono: Tono; children: React.ReactNode }) {
  return <span className={`${base} ${TONOS[tono]}`}>{children}</span>;
}

export const TONO_CICLO: Record<string, Tono> = { Planificado: 'gris', Activo: 'verde', Cerrado: 'azul' };
export const TONO_PERIODO: Record<string, Tono> = { Pendiente: 'gris', Abierto: 'verde', Cerrado: 'azul' };
export const TONO_DOCENTE: Record<string, Tono> = { Activo: 'verde', Inactivo: 'gris', Licencia: 'amarillo' };
export const TONO_ESTUDIANTE: Record<EstadoEstudiante, Tono> = { Activo: 'verde', Inactivo: 'amarillo', Retirado: 'rojo', Egresado: 'azul' };
export const TONO_USUARIO: Record<string, Tono> = { Activo: 'verde', Inactivo: 'amarillo', Bloqueado: 'rojo' };
export type EstadoCupo = 'LLENA' | 'CASI LLENA' | 'DISPONIBLE';
export const TONO_CUPO: Record<EstadoCupo, Tono> = { LLENA: 'rojo', 'CASI LLENA': 'amarillo', DISPONIBLE: 'verde' };
export const CLAVE_CUPO: Record<EstadoCupo, 'llena' | 'casiLlena' | 'disponible'> = { LLENA: 'llena', 'CASI LLENA': 'casiLlena', DISPONIBLE: 'disponible' };
export const TONO_MATRICULA: Record<string, Tono> = { Vigente: 'verde', Retirado: 'rojo', Trasladado: 'amarillo' };
export const TONO_FALTA: Record<string, Tono> = { Leve: 'amarillo', Grave: 'naranja', 'Muy Grave': 'rojo' };
export const TONO_INCIDENCIA: Record<string, Tono> = { Abierta: 'amarillo', En_Proceso: 'azul', Resuelta: 'verde', Apelada: 'rojo' };
export const TONO_CITACION: Record<string, Tono> = { Emitida: 'gris', Entregada: 'azul', Atendida: 'verde', No_Asistio: 'rojo' };
