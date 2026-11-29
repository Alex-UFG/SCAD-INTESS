import { randomBytes } from 'node:crypto';

/**Sin caracteres ambiguos (0/O, 1/l/I): la contrasena se entrega a mano */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

/**Contrasena temporal de 12 caracteres; quien la recibe debe cambiarla (PREF_CAMBIAR_PASSWORD) */
export function generarPasswordTemporal(): string {
  return Array.from(randomBytes(12), (b) => ALFABETO[b % ALFABETO.length]).join('');
}
