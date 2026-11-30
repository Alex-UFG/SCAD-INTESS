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
