import { describe, expect, it } from "vitest";
import { safeRedirect } from "@/lib/safeRedirect";

const ORIGIN = "https://solarhub.test";

describe("safeRedirect", () => {
  it("conserva las rutas internas", () => {
    expect(safeRedirect("/cromos/3?x=1#a", ORIGIN)).toBe("/cromos/3?x=1#a");
  });

  it.each([null, "", "https://malo.test", "//malo.test", "/\\malo.test", "/\t/malo.test", "javascript:alert(1)"])(
    "manda a la portada con %j",
    (target) => {
      expect(safeRedirect(target, ORIGIN)).toBe("/");
    },
  );
});
