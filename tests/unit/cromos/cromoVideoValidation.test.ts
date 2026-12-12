// SUT: src/app/staff/lib/cromoVideoValidation.ts → validateCromoVideo
// Mismo patrón que validateVideoFile: todos los errores en un intento y
// los límites exactos se aceptan.

import { describe, it, expect } from "vitest";
import {
  CROMO_VIDEO_ASPECT_TOLERANCE,
  CROMO_VIDEO_MESSAGES,
  MAX_CROMO_VIDEO_BYTES,
  MAX_CROMO_VIDEO_DURATION_S,
  validateCromoVideo,
  type VideoFileMetadata,
} from "@/app/staff/lib/cromoVideoValidation";
import type { Mp4HeaderInfo } from "@/app/staff/lib/mp4Header";

const GOOD_META: VideoFileMetadata = {
  mimeType: "video/mp4",
  sizeBytes: 3 * 1024 * 1024,
  durationSec: 1,
  width: 1200,
  height: 1624,
};
const GOOD_HEADER: Mp4HeaderInfo = {
  topLevelBoxes: ["ftyp", "moov", "free", "mdat"],
  isFaststart: true,
  codec: "h264",
};
const POSTER = { width: 1642, height: 2223 }; // misma proporción que 1200×1624 (±0,1 %)

describe("validateCromoVideo", () => {
  it("un vídeo correcto no da errores", () => {
    expect(validateCromoVideo(GOOD_META, GOOD_HEADER, POSTER)).toEqual([]);
  });

  it("cada error por separado", () => {
    expect(validateCromoVideo({ ...GOOD_META, mimeType: "video/quicktime" }, GOOD_HEADER, POSTER))
      .toEqual(["not_mp4"]);
    expect(validateCromoVideo(null, GOOD_HEADER, POSTER)).toEqual(["unreadable"]);
    expect(validateCromoVideo({ ...GOOD_META, sizeBytes: MAX_CROMO_VIDEO_BYTES + 1 }, GOOD_HEADER, POSTER))
      .toEqual(["too_large"]);
    expect(validateCromoVideo({ ...GOOD_META, durationSec: 15.5 }, GOOD_HEADER, POSTER))
      .toEqual(["too_long"]);
    expect(validateCromoVideo(GOOD_META, { ...GOOD_HEADER, codec: "hevc" }, POSTER))
      .toEqual(["not_h264"]);
    expect(validateCromoVideo(GOOD_META, { ...GOOD_HEADER, isFaststart: false }, POSTER))
      .toEqual(["not_faststart"]);
    expect(validateCromoVideo(GOOD_META, GOOD_HEADER, null)).toEqual(["missing_poster"]);
    expect(validateCromoVideo({ ...GOOD_META, width: 1200, height: 1200 }, GOOD_HEADER, POSTER))
      .toEqual(["aspect_mismatch"]);
  });

  it("acumula varios errores a la vez", () => {
    const errors = validateCromoVideo(
      { ...GOOD_META, mimeType: "video/webm", sizeBytes: 20 * 1024 * 1024, durationSec: 30 },
      { topLevelBoxes: ["ftyp", "mdat"], isFaststart: false, codec: "av1" },
      null,
    );
    expect(errors).toEqual(["not_mp4", "too_large", "too_long", "not_h264", "not_faststart", "missing_poster"]);
  });

  it("los límites exactos (15 MB, 15 s) se aceptan", () => {
    expect(
      validateCromoVideo(
        { ...GOOD_META, sizeBytes: MAX_CROMO_VIDEO_BYTES, durationSec: MAX_CROMO_VIDEO_DURATION_S },
        GOOD_HEADER,
        POSTER,
      ),
    ).toEqual([]);
  });

  it("borde de la tolerancia de proporción", () => {
    const poster = { width: 1000, height: 1000 };
    const at = (ratio: number) => ({ ...GOOD_META, width: Math.round(ratio * 10000), height: 10000 });
    // Justo dentro (0,99 % de diferencia) y justo fuera (1,01 %).
    expect(validateCromoVideo(at(1 + CROMO_VIDEO_ASPECT_TOLERANCE - 0.0001), GOOD_HEADER, poster))
      .toEqual([]);
    expect(validateCromoVideo(at(1 + CROMO_VIDEO_ASPECT_TOLERANCE + 0.0001), GOOD_HEADER, poster))
      .toEqual(["aspect_mismatch"]);
    expect(validateCromoVideo(at(1 - CROMO_VIDEO_ASPECT_TOLERANCE - 0.0001), GOOD_HEADER, poster))
      .toEqual(["aspect_mismatch"]);
  });

  it("sin metadatos no se puede comparar la proporción: solo unreadable", () => {
    expect(validateCromoVideo(null, GOOD_HEADER, POSTER)).not.toContain("aspect_mismatch");
  });

  it("hay mensaje en español para cada error y para las caras que faltan", () => {
    for (const msg of Object.values(CROMO_VIDEO_MESSAGES)) {
      expect(msg.length).toBeGreaterThan(10);
    }
    expect(CROMO_VIDEO_MESSAGES.not_faststart).toContain("Convert-CromoAnimado.ps1");
    expect(CROMO_VIDEO_MESSAGES.missing_front).toBe("Falta el vídeo frontal.");
    expect(CROMO_VIDEO_MESSAGES.missing_back).toBe("Falta el vídeo del dorso.");
  });
});
