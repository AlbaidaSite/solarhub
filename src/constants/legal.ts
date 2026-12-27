// Datos que comparten la política de privacidad y el aviso del registro.

export const POLICY_UPDATED = "27 de diciembre de 2026";
export const MIN_AGE = 14;

// Nombre del responsable y correo de contacto, cifrados para que no aparezcan
// en claro en el HTML, en el JavaScript ni en el repositorio. Frena a los
// recolectores automáticos, no a una persona. No los escribas en claro en
// ningún comentario ni test. Para cambiarlos: encodeHidden(texto) da la lista
// nueva.
const CONTROLLER_CODES = [176, 191, 163, 175, 143, 156, 212, 67, 196, 210, 248, 213, 171, 235, 20, 21, 14, 26, 14, 18];
const EMAIL_CODES = [125, 102, 97, 213, 152, 132, 135, 178, 191, 145, 168, 182, 212, 199, 207, 203, 207, 234, 185, 228, 239, 24, 17, 0, 10, 14, 40];

const mask = (i: number) => (0x5a + i * 7) % 256;

export function encodeHidden(text: string): number[] {
  return [...text].map((c, i) => c.charCodeAt(0) ^ mask(i)).reverse();
}

function decodeHidden(codes: number[]): string {
  return [...codes]
    .reverse()
    .map((code, i) => String.fromCharCode(code ^ mask(i)))
    .join("");
}

/** Llamar solo tras una acción del usuario, nunca al renderizar. */
export function revealContact(): { name: string; email: string } {
  return { name: decodeHidden(CONTROLLER_CODES), email: decodeHidden(EMAIL_CODES) };
}
