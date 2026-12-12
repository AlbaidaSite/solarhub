// Lectura en el navegador de lo que necesita la validación de los cromos
// animados: metadatos de un vídeo y dimensiones de una imagen. Nunca
// lanzan: si el navegador no puede leer el fichero devuelven null.

import type { VideoFileMetadata } from "./cromoVideoValidation";

export const VIDEO_METADATA_TIMEOUT_MS = 5000;
const IMAGE_TIMEOUT_MS = 10_000;

/** Metadatos con un <video> oculto que nunca se añade al DOM. */
export function readVideoMetadata(
  file: File,
  timeoutMs = VIDEO_METADATA_TIMEOUT_MS,
): Promise<VideoFileMetadata | null> {
  return new Promise((resolve) => {
    let url: string;
    try {
      url = URL.createObjectURL(file);
    } catch {
      resolve(null);
      return;
    }
    const video = document.createElement("video");
    let settled = false;

    const finish = (value: VideoFileMetadata | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);

    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () =>
      finish({
        mimeType: file.type,
        sizeBytes: file.size,
        durationSec: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth,
        height: video.videoHeight,
      });
    video.onerror = () => finish(null);
    video.src = url;
  });
}

/** Dimensiones naturales de una imagen local (File) o remota (URL). */
export function readImageDimensions(
  source: Blob | string,
  timeoutMs = IMAGE_TIMEOUT_MS,
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const isBlob = typeof source !== "string";
    let url: string;
    try {
      url = isBlob ? URL.createObjectURL(source) : source;
    } catch {
      resolve(null);
      return;
    }
    const img = new Image();
    let settled = false;

    const finish = (value: { width: number; height: number } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (isBlob) URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);

    img.onload = () =>
      finish(
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? { width: img.naturalWidth, height: img.naturalHeight }
          : null,
      );
    img.onerror = () => finish(null);
    img.src = url;
  });
}
