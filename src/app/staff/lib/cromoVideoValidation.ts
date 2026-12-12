// Validación en el navegador del MP4 de una cara de un cromo animado. Puro:
// recibe lo que el formulario ha leído del fichero y devuelve TODOS los
// errores a la vez. Los límites exactos se aceptan.
//
// Constantes con nombres propios: MAX_VIDEO_BYTES de lib/bunny/constants.ts
// es el límite de los vídeos de los pins, que es otra cosa.

import type { Mp4HeaderInfo } from "./mp4Header";

export const MAX_CROMO_VIDEO_BYTES = 15 * 1024 * 1024;
export const MAX_CROMO_VIDEO_DURATION_S = 15;
export const CROMO_VIDEO_ASPECT_TOLERANCE = 0.01;

export interface VideoFileMetadata {
  mimeType: string;    // file.type
  sizeBytes: number;
  durationSec: number; // <video>.duration
  width: number;       // videoWidth
  height: number;      // videoHeight
}

export type CromoVideoError =
  | "not_mp4"         // mimeType !== 'video/mp4'
  | "unreadable"      // el navegador no pudo leer los metadatos (metadata === null)
  | "too_large"
  | "too_long"
  | "not_h264"        // header.codec !== 'h264'
  | "not_faststart"
  | "missing_poster"  // poster === null
  | "aspect_mismatch";

export function validateCromoVideo(
  metadata: VideoFileMetadata | null,
  header: Mp4HeaderInfo,
  poster: { width: number; height: number } | null,
): CromoVideoError[] {
  const errors: CromoVideoError[] = [];

  if (metadata === null) {
    errors.push("unreadable");
  } else {
    if (metadata.mimeType !== "video/mp4") errors.push("not_mp4");
    if (metadata.sizeBytes > MAX_CROMO_VIDEO_BYTES) errors.push("too_large");
    if (metadata.durationSec > MAX_CROMO_VIDEO_DURATION_S) errors.push("too_long");
  }

  if (header.codec !== "h264") errors.push("not_h264");
  if (!header.isFaststart) errors.push("not_faststart");

  if (poster === null) {
    errors.push("missing_poster");
  } else if (metadata !== null && metadata.width > 0 && metadata.height > 0) {
    const posterRatio = poster.width / poster.height;
    const videoRatio = metadata.width / metadata.height;
    if (Math.abs(videoRatio - posterRatio) / posterRatio > CROMO_VIDEO_ASPECT_TOLERANCE) {
      errors.push("aspect_mismatch");
    }
  }

  return errors;
}

export type CromoVideoMessageKey = CromoVideoError | "missing_front" | "missing_back";

const MB = (MAX_CROMO_VIDEO_BYTES / (1024 * 1024)).toString();

export const CROMO_VIDEO_MESSAGES: Record<CromoVideoMessageKey, string> = {
  not_mp4: "El vídeo tiene que ser un .mp4.",
  unreadable:
    "El navegador no ha podido leer el vídeo. Genéralo de nuevo con Convert-CromoAnimado.ps1.",
  too_large: `El vídeo pesa más de ${MB} MB. Genéralo con un -CrfDetalle más alto o un -AnchoDetalle menor.`,
  too_long: `El vídeo dura más de ${MAX_CROMO_VIDEO_DURATION_S} s.`,
  not_h264: "El vídeo no está en H.264. Genéralo con Convert-CromoAnimado.ps1.",
  not_faststart:
    "El MP4 no está optimizado para web. Genéralo con Convert-CromoAnimado.ps1.",
  missing_poster: "Elige primero el póster (.webp) de esta cara: el vídeo se compara con él.",
  aspect_mismatch:
    "El vídeo y el póster de esta cara no tienen la misma proporción. Usa el primer fotograma como póster.",
  missing_front: "Falta el vídeo frontal.",
  missing_back: "Falta el vídeo del dorso.",
};
