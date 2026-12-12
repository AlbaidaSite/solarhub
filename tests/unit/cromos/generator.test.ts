// @vitest-environment jsdom
// SUT: src/scripts/generator.js
//
// SVG del grid 4×4 de un code y el .zip que se descarga al crear o editar
// un cromo: cada SVG se exporta con 268 px de ancho (alto proporcional,
// 268 también porque el grid es cuadrado).

import { describe, it, expect, vi, afterEach } from "vitest";
import JSZip from "jszip";
import {
  EXPORT_WIDTH,
  downloadCromoCodesZip,
  generateGridSvgFromCode,
} from "@/scripts/generator";

function svgAttr(svg: string, name: string): string | null {
  const tag = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
}

const filledCircles = (svg: string) => (svg.match(/fill="url\(#gradientFill\)"/g) ?? []).length;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("generateGridSvgFromCode", () => {
  it("exporta a 268 px de ancho y alto, con el viewBox del grid", () => {
    const svg = generateGridSvgFromCode(12345);
    expect(EXPORT_WIDTH).toBe(268);
    expect(svgAttr(svg, "width")).toBe("268");
    expect(svgAttr(svg, "height")).toBe("268");
    expect(svgAttr(svg, "viewBox")).toBe("-1 -1 202 202");
  });

  it("dibuja 16 círculos y rellena los bits a 1", () => {
    expect((generateGridSvgFromCode(0).match(/<circle/g) ?? []).length).toBe(16);
    expect(filledCircles(generateGridSvgFromCode(0))).toBe(0);
    expect(filledCircles(generateGridSvgFromCode(-1))).toBe(16);
    expect(filledCircles(generateGridSvgFromCode(5))).toBe(2);
  });
});

describe("downloadCromoCodesZip", () => {
  it("el zip lleva un SVG de 268 px por code, con su nombre", async () => {
    let zipBlob: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      zipBlob = blob as Blob;
      return "blob:test/zip";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await downloadCromoCodesZip([7, -3], "Let it ride", 12);

    expect(click).toHaveBeenCalledTimes(1);
    const zip = await JSZip.loadAsync(zipBlob!);
    expect(Object.keys(zip.files).sort()).toEqual(["grid-1-7.svg", "grid-2--3.svg"]);
    for (const name of Object.keys(zip.files)) {
      const svg = await zip.file(name)!.async("string");
      expect(svgAttr(svg, "width")).toBe("268");
      expect(svgAttr(svg, "height")).toBe("268");
    }
  });
});
