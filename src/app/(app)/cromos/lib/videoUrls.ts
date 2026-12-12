// URLs de los vídeos de un cromo animado en el CDN de Bunny Stream. Puro:
// lo usan cromos-fetch.ts (servidor) y los tests.
//
//   · Detalle: /original, el MP4 exacto que subió el staff (H.264 con
//     faststart). Requiere «Keep original files» y «Enable Early-Play» en
//     la biblioteca: sin Early-Play, Bunny guarda el original pero no lo
//     sirve en público (403).
//   · Hover del álbum: la versión ligera que genera Bunny (MP4 fallback),
//     solo del anverso. Si se ve pobre, se cambia aquí la resolución y se
//     habilita en la biblioteca.

export const ALBUM_HOVER_RENDITION = "play_480p.mp4";

export interface CromoVideoUrls {
  front: string;
  frontAlbum: string;
  back: string;
}

export function buildCromoVideoUrls(
  cdnHostname: string,
  frontId: string,
  backId: string,
): CromoVideoUrls {
  const base = `https://${cdnHostname}`;
  return {
    front: `${base}/${frontId}/original`,
    frontAlbum: `${base}/${frontId}/${ALBUM_HOVER_RENDITION}`,
    back: `${base}/${backId}/original`,
  };
}
