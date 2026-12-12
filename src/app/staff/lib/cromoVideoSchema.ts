// Campos de animación del FormData de alta y edición de cromos. Puro.
//
//   animated     "true" | "false"
//   frontVideoId GUID del vídeo del anverso en la biblioteca de cromos
//   backVideoId  GUID del vídeo del dorso
//
// Un cromo es animado entero: con animated = true hacen falta los dos GUID,
// con formato UUID y distintos entre sí (cada columna es unique y cada cara
// es un vídeo propio en Bunny, aunque se haya subido el mismo fichero).

import { getBool, getString } from "./formData";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export type CromoVideoFields =
  | { animated: false }
  | { animated: true; frontId: string; backId: string };

export type CromoVideoParseResult =
  | { ok: true; data: CromoVideoFields }
  | {
      ok: false;
      errors: string[];
      /** GUID bien formados que llegaron: el llamador los descarta en Bunny. */
      receivedIds: string[];
    };

export function parseCromoVideoFields(fd: FormData): CromoVideoParseResult {
  if (!getBool(fd, "animated")) return { ok: true, data: { animated: false } };

  const frontId = getString(fd, "frontVideoId").toLowerCase();
  const backId = getString(fd, "backVideoId").toLowerCase();
  const errors: string[] = [];

  if (!frontId) errors.push("Falta el vídeo frontal.");
  else if (!isUuid(frontId)) errors.push("El identificador del vídeo frontal no es válido.");

  if (!backId) errors.push("Falta el vídeo del dorso.");
  else if (!isUuid(backId)) errors.push("El identificador del vídeo del dorso no es válido.");

  if (errors.length === 0 && frontId === backId) {
    errors.push("El anverso y el dorso no pueden compartir el mismo vídeo de Bunny.");
  }

  if (errors.length > 0) {
    const receivedIds = [...new Set([frontId, backId].filter(isUuid))];
    return { ok: false, errors, receivedIds };
  }
  return { ok: true, data: { animated: true, frontId, backId } };
}
