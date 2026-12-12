// Lectura mínima de la cabecera de un MP4 en el navegador, sin dependencias.
// Puro: recibe los primeros bytes del fichero (file.slice(0, 262144)) y
// nunca lanza. Sirve para rechazar en el formulario de staff los vídeos que
// no se reproducirían bien en la web: sin faststart (el índice `moov` al
// final obliga a descargar todo antes de empezar) o con un códec que no
// es H.264.

export const MP4_HEADER_BYTES = 256 * 1024;

export type VideoCodec = "h264" | "hevc" | "av1" | "unknown";

export interface Mp4HeaderInfo {
  /** Tipos de caja de primer nivel en orden, p. ej. ['ftyp','moov','free','mdat']. */
  topLevelBoxes: string[];
  /** `moov` aparece antes que `mdat` (o `moov` sin `mdat` en el fragmento). */
  isFaststart: boolean;
  codec: VideoCodec;
}

const CODEC_FOURCCS: Array<[string, VideoCodec]> = [
  ["avc1", "h264"],
  ["avc3", "h264"],
  ["hvc1", "hevc"],
  ["hev1", "hevc"],
  ["av01", "av1"],
];

function fourcc(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

function isPrintableType(type: string): boolean {
  return /^[\x20-\x7e]{4}$/.test(type);
}

// Primera aparición de un fourcc de códec conocido en [start, end).
function findCodec(bytes: Uint8Array, start: number, end: number): VideoCodec {
  let best: { at: number; codec: VideoCodec } | null = null;
  for (const [tag, codec] of CODEC_FOURCCS) {
    for (let i = start; i + 4 <= end; i++) {
      if (
        bytes[i] === tag.charCodeAt(0) &&
        bytes[i + 1] === tag.charCodeAt(1) &&
        bytes[i + 2] === tag.charCodeAt(2) &&
        bytes[i + 3] === tag.charCodeAt(3)
      ) {
        if (!best || i < best.at) best = { at: i, codec };
        break;
      }
    }
  }
  return best?.codec ?? "unknown";
}

export function inspectMp4Header(input: Uint8Array | ArrayBuffer): Mp4HeaderInfo {
  const result: Mp4HeaderInfo = { topLevelBoxes: [], isFaststart: false, codec: "unknown" };
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const length = bytes.byteLength;

    let offset = 0;
    let moovRange: { start: number; end: number } | null = null;

    while (offset + 8 <= length) {
      let size = view.getUint32(offset);
      const type = fourcc(bytes, offset + 4);
      if (!isPrintableType(type)) break;
      let headerSize = 8;

      if (size === 1) {
        if (offset + 16 > length) {
          result.topLevelBoxes.push(type);
          break;
        }
        const big = view.getBigUint64(offset + 8);
        size = big > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Number(big);
        headerSize = 16;
        if (size < headerSize) break;
      } else if (size !== 0 && size < 8) {
        break;
      }

      result.topLevelBoxes.push(type);

      const extendsToEnd = size === 0;
      const end = extendsToEnd ? length : offset + size;

      if (type === "moov" && !moovRange) {
        moovRange = { start: offset + headerSize, end: Math.min(end, length) };
      }

      if (extendsToEnd || end > length) break;
      offset = end;
    }

    const moovIndex = result.topLevelBoxes.indexOf("moov");
    const mdatIndex = result.topLevelBoxes.indexOf("mdat");
    result.isFaststart = moovIndex >= 0 && (mdatIndex < 0 || moovIndex < mdatIndex);

    // Dentro de moov (la parte que quepa en el fragmento). Si moov no
    // aparece, en todo el fragmento: ffmpeg pone «avc1» entre las marcas
    // compatibles de ftyp, así que un H.264 sin faststart se reconoce igual.
    result.codec = moovRange
      ? findCodec(bytes, moovRange.start, moovRange.end)
      : findCodec(bytes, 0, length);
  } catch {
    // Entrada basura: se devuelve lo que se haya podido leer.
  }
  return result;
}
