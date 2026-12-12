// SUT: src/app/staff/lib/mp4Header.ts → inspectMp4Header
//
// Cajas sintéticas para cada caso del recorrido y dos MP4 reales de pocos
// KB generados una vez con ffmpeg (así la CI no necesita ffmpeg):
//
//   ffmpeg -f lavfi -i testsrc2=size=32x44:rate=6:duration=0.5 -an \
//     -c:v libx264 -preset veryslow -crf 40 -pix_fmt yuv420p \
//     -map_metadata -1 -fflags +bitexact -flags:v +bitexact \
//     [-movflags +faststart] cromo-sample[-no-faststart].mp4

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { inspectMp4Header } from "@/app/staff/lib/mp4Header";

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function ascii(s: string): number[] {
  return [...s].map((c) => c.charCodeAt(0));
}

/** Caja con tamaño de 32 bits. */
function box(type: string, payload: number[] = []): number[] {
  return [...u32(8 + payload.length), ...ascii(type), ...payload];
}

/** Caja con tamaño de 64 bits (size === 1). */
function largeBox(type: string, payload: number[] = []): number[] {
  const size = 16 + payload.length;
  return [...u32(1), ...ascii(type), ...u32(0), ...u32(size), ...payload];
}

/** moov mínimo con una entrada de muestra del códec dado. */
function moov(codec: string): number[] {
  const stsd = box("stsd", [...u32(0), ...u32(1), ...box(codec, new Array(16).fill(0))]);
  return box("moov", box("trak", box("mdia", box("minf", box("stbl", stsd)))));
}

const FTYP = box("ftyp", [...ascii("isom"), ...u32(512), ...ascii("isom"), ...ascii("iso2")]);
const MDAT = box("mdat", new Array(32).fill(7));

const bytes = (...parts: number[][]) => new Uint8Array(parts.flat());

describe("inspectMp4Header · cajas sintéticas", () => {
  it("ftyp + moov(avc1) + mdat → h264 con faststart", () => {
    expect(inspectMp4Header(bytes(FTYP, moov("avc1"), MDAT))).toEqual({
      topLevelBoxes: ["ftyp", "moov", "mdat"],
      isFaststart: true,
      codec: "h264",
    });
  });

  it("ftyp + mdat + moov → sin faststart", () => {
    const info = inspectMp4Header(bytes(FTYP, MDAT, moov("avc1")));
    expect(info.topLevelBoxes).toEqual(["ftyp", "mdat", "moov"]);
    expect(info.isFaststart).toBe(false);
    expect(info.codec).toBe("h264");
  });

  it("avc3 también es h264", () => {
    expect(inspectMp4Header(bytes(FTYP, moov("avc3"), MDAT)).codec).toBe("h264");
  });

  it("hvc1 y hev1 → hevc; av01 → av1", () => {
    expect(inspectMp4Header(bytes(FTYP, moov("hvc1"), MDAT)).codec).toBe("hevc");
    expect(inspectMp4Header(bytes(FTYP, moov("hev1"), MDAT)).codec).toBe("hevc");
    expect(inspectMp4Header(bytes(FTYP, moov("av01"), MDAT)).codec).toBe("av1");
  });

  it("un códec desconocido → unknown", () => {
    expect(inspectMp4Header(bytes(FTYP, moov("mp4v"), MDAT)).codec).toBe("unknown");
  });

  it("size === 1: lee el tamaño de 64 bits y sigue", () => {
    const info = inspectMp4Header(bytes(FTYP, largeBox("free", [1, 2, 3, 4]), moov("avc1"), MDAT));
    expect(info.topLevelBoxes).toEqual(["ftyp", "free", "moov", "mdat"]);
    expect(info.isFaststart).toBe(true);
  });

  it("size === 0: la caja llega hasta el final; se registra y para", () => {
    const openMdat = [...u32(0), ...ascii("mdat"), 1, 2, 3];
    const info = inspectMp4Header(bytes(FTYP, moov("avc1"), openMdat));
    expect(info.topLevelBoxes).toEqual(["ftyp", "moov", "mdat"]);
    expect(info.isFaststart).toBe(true);
  });

  it("moov sin mdat dentro del fragmento cuenta como faststart", () => {
    expect(inspectMp4Header(bytes(FTYP, moov("avc1"))).isFaststart).toBe(true);
  });

  it("una caja que termina fuera del fragmento se registra y se para", () => {
    const full = bytes(FTYP, moov("avc1"), MDAT);
    const truncated = full.slice(0, FTYP.length + 20); // a mitad de moov
    const info = inspectMp4Header(truncated);
    expect(info.topLevelBoxes).toEqual(["ftyp", "moov"]);
    expect(info.isFaststart).toBe(true);
  });

  it("tamaño inválido (< 8 sin ser 0 ni 1): para sin lanzar", () => {
    const bad = [...u32(4), ...ascii("junk"), 0, 0, 0, 0];
    expect(inspectMp4Header(bytes(FTYP, bad))).toEqual({
      topLevelBoxes: ["ftyp"],
      isFaststart: false,
      codec: "unknown",
    });
  });

  it("basura y vacío: nunca lanza", () => {
    const garbage = new Uint8Array(64).map((_, i) => (i * 37) % 256);
    expect(() => inspectMp4Header(garbage)).not.toThrow();
    expect(inspectMp4Header(garbage).isFaststart).toBe(false);
    expect(inspectMp4Header(new Uint8Array())).toEqual({
      topLevelBoxes: [],
      isFaststart: false,
      codec: "unknown",
    });
  });

  it("acepta también un ArrayBuffer", () => {
    expect(inspectMp4Header(bytes(FTYP, moov("avc1"), MDAT).buffer).codec).toBe("h264");
  });
});

describe("inspectMp4Header · MP4 reales (tests/fixtures)", () => {
  const fixture = (name: string) =>
    new Uint8Array(readFileSync(fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url))));

  it("cromo-sample.mp4 (con +faststart): h264 y faststart", () => {
    const info = inspectMp4Header(fixture("cromo-sample.mp4"));
    expect(info.topLevelBoxes.slice(0, 2)).toEqual(["ftyp", "moov"]);
    expect(info.isFaststart).toBe(true);
    expect(info.codec).toBe("h264");
  });

  it("cromo-sample-no-faststart.mp4: h264 pero moov al final", () => {
    const info = inspectMp4Header(fixture("cromo-sample-no-faststart.mp4"));
    expect(info.topLevelBoxes.indexOf("mdat")).toBeLessThan(info.topLevelBoxes.indexOf("moov"));
    expect(info.isFaststart).toBe(false);
    expect(info.codec).toBe("h264");
  });

  it("con solo los primeros bytes (como el formulario) el resultado es el mismo", () => {
    const full = fixture("cromo-sample.mp4");
    expect(inspectMp4Header(full.slice(0, 262144))).toEqual(inspectMp4Header(full));
  });
});
