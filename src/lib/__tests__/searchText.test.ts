import { describe, it, expect } from "vitest";
import { matchesSearch, normalizeSearchText } from "../searchText";

describe("normalizeSearchText", () => {
  it("quita tildes y diéresis y pasa a minúsculas", () => {
    expect(normalizeSearchText("García Pingüino ÁRBOL")).toBe("garcia pinguino arbol");
  });

  it("la ñ queda como n", () => {
    expect(normalizeSearchText("Niño")).toBe("nino");
  });
});

describe("matchesSearch", () => {
  it("consulta vacía o solo espacios coincide con todo", () => {
    expect(matchesSearch("", ["Sol"])).toBe(true);
    expect(matchesSearch("   ", ["Sol"])).toBe(true);
    expect(matchesSearch("", [])).toBe(true);
  });

  it("busca por subcadena sin distinguir mayúsculas ni tildes", () => {
    expect(matchesSearch("garc", ["María García"])).toBe(true);
    expect(matchesSearch("GARCÍA", ["maria garcia"])).toBe(true);
    expect(matchesSearch("lopez", ["María García"])).toBe(false);
  });

  it("ignora los espacios al inicio y al final de la consulta", () => {
    expect(matchesSearch("  sol  ", ["Solar"])).toBe(true);
  });

  it("basta con que coincida un campo; los nulos se ignoran", () => {
    expect(matchesSearch("gmail", ["Pepe", null, "pepe@gmail.com"])).toBe(true);
    expect(matchesSearch("null", [null, undefined])).toBe(false);
  });
});
