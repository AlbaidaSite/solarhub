// Datos que comparten la política de privacidad y el aviso del registro.

export const POLICY_UPDATED = "27 de diciembre de 2026";
export const MIN_AGE = 14;

// Nombre del responsable y correo de contacto, cifrados para que no aparezcan
// en claro en el HTML, en el JavaScript ni en el repositorio. Frena a los
// recolectores automáticos, no a una persona. No los escribas en claro en
// ningún comentario ni test. Para cambiarlos: encodeHidden(texto) da la lista
// nueva.
const CONTROLLER_CODES = [176, 191, 163, 175, 143, 156, 212, 67, 196, 210, 248, 213, 171, 235, 20, 21, 14, 26, 14, 18];
const EMAIL_CODES = [122, 127, 106, 44, 151, 157, 140, 139, 184, 152, 179, 175, 180, 151, 211, 200, 198, 212, 234, 188, 233, 241, 21, 4, 14, 4, 14, 41];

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
