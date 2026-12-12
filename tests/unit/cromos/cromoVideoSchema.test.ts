// SUT: src/app/staff/lib/cromoVideoSchema.ts → parseCromoVideoFields

import { describe, it, expect } from "vitest";
import { isUuid, parseCromoVideoFields } from "@/app/staff/lib/cromoVideoSchema";

const FRONT = "11111111-2222-4333-8444-555555555555";
const BACK = "66666666-7777-4888-9999-000000000000";

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}

describe("parseCromoVideoFields", () => {
  it("sin animated (o animated=false) es estático y no mira los GUID", () => {
    expect(parseCromoVideoFields(fd({}))).toEqual({ ok: true, data: { animated: false } });
    expect(parseCromoVideoFields(fd({ animated: "false", frontVideoId: "x" }))).toEqual({
      ok: true,
      data: { animated: false },
    });
  });

  it("animado con dos GUID distintos (normalizados a minúsculas)", () => {
    expect(
      parseCromoVideoFields(
        fd({ animated: "true", frontVideoId: FRONT.toUpperCase(), backVideoId: BACK }),
      ),
    ).toEqual({ ok: true, data: { animated: true, frontId: FRONT, backId: BACK } });
  });

  it("animado sin los dos GUID: un error por cara", () => {
    const result = parseCromoVideoFields(fd({ animated: "true" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(["Falta el vídeo frontal.", "Falta el vídeo del dorso."]);
      expect(result.receivedIds).toEqual([]);
    }
  });

  it("rechaza GUID mal formados y devuelve los válidos para descartarlos", () => {
    const result = parseCromoVideoFields(
      fd({ animated: "true", frontVideoId: FRONT, backVideoId: "../../etc" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(["El identificador del vídeo del dorso no es válido."]);
      expect(result.receivedIds).toEqual([FRONT]);
    }
  });

  it("rechaza el mismo GUID en las dos caras", () => {
    const result = parseCromoVideoFields(
      fd({ animated: "true", frontVideoId: FRONT, backVideoId: FRONT }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toContain("mismo vídeo");
      expect(result.receivedIds).toEqual([FRONT]);
    }
  });
});

describe("isUuid", () => {
  it("solo acepta UUID completos", () => {
    expect(isUuid(FRONT)).toBe(true);
    expect(isUuid(`${FRONT} `)).toBe(false);
    expect(isUuid("1234")).toBe(false);
    expect(isUuid(null)).toBe(false);
  });
});
