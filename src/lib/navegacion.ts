/**
 * Evento con el que un componente avisa a la barra de progreso de que inicia
 * una navegacion por codigo (router.push). Los clics en enlaces y los
 * formularios GET los detecta la barra sola.
 */
export const EVENTO_NAVEGACION = 'scad:navegando';

/** Llamar justo antes de router.push / router.replace */
export function avisarNavegacion(): void {
  window.dispatchEvent(new Event(EVENTO_NAVEGACION));
}

let esqueletos = 0;
const oyentes = new Set<() => void>();

function cambiar(delta: number): void {
  esqueletos = Math.max(0, esqueletos + delta);
  for (const avisar of oyentes) avisar();
}

export const cargaEnCurso = {
  entrar: () => cambiar(1),
  salir: () => cambiar(-1),
  hay: () => esqueletos > 0,
  suscribir(avisar: () => void): () => void {
    oyentes.add(avisar);
    return () => {
      oyentes.delete(avisar);
    };
  },
};
