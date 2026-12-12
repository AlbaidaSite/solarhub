// SUT: src/app/(app)/cromos/lib/videoUrls.ts

import { describe, it, expect } from "vitest";
import { ALBUM_HOVER_RENDITION, buildCromoVideoUrls } from "@/app/(app)/cromos/lib/videoUrls";

const FRONT = "11111111-2222-4333-8444-555555555555";
const BACK = "66666666-7777-4888-9999-000000000000";

describe("buildCromoVideoUrls", () => {
  it("detalle: los originales; álbum: la versión ligera del anverso", () => {
    expect(buildCromoVideoUrls("vz-test.b-cdn.net", FRONT, BACK)).toEqual({
      front: `https://vz-test.b-cdn.net/${FRONT}/original`,
      frontAlbum: `https://vz-test.b-cdn.net/${FRONT}/play_480p.mp4`,
      back: `https://vz-test.b-cdn.net/${BACK}/original`,
    });
  });

  it("la resolución del hover sale de la constante", () => {
    expect(buildCromoVideoUrls("cdn", FRONT, BACK).frontAlbum).toMatch(
      new RegExp(`/${ALBUM_HOVER_RENDITION}$`),
    );
  });
});
