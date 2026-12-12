// SUT: src/app/(app)/cromos/lib/artists.ts
//
// El desplegable «Buscar por artista» ordena a los artistas por número de
// cromos (de más a menos) y, a igualdad, por nombre. Los cromos que el
// usuario solo ve por ser superusuario (hide_til_registered sin registrar,
// for_loukou sin ser loukou) no cuentan ni salen al elegir el artista.

import { describe, it, expect } from "vitest";
import { buildArtistOptions, matchesArtist } from "@/app/(app)/cromos/lib/artists";

type Artist = { id: number; name: string; url: string | null };

const ana: Artist = { id: 1, name: "Ana", url: null };
const bea: Artist = { id: 2, name: "Bea", url: "https://bea.example" };
const ciro: Artist = { id: 3, name: "Ciro", url: null };
const alvaro: Artist = { id: 4, name: "Álvaro", url: null };

const c = (...artists: Artist[]) => ({ artists, superuserOnly: false });
const soloSuper = (...artists: Artist[]) => ({ artists, superuserOnly: true });

describe("buildArtistOptions", () => {
  it("ordena por número de cromos, de más a menos", () => {
    const options = buildArtistOptions([c(ana), c(bea), c(bea), c(ciro, bea), c(ciro)]);

    expect(options).toEqual([
      { id: 2, name: "Bea", cromoCount: 3 },
      { id: 3, name: "Ciro", cromoCount: 2 },
      { id: 1, name: "Ana", cromoCount: 1 },
    ]);
  });

  it("a igualdad de cromos, ordena por nombre sin que las tildes lo alteren", () => {
    const options = buildArtistOptions([c(ciro), c(bea), c(alvaro), c(ana)]);

    expect(options.map((a) => a.name)).toEqual(["Álvaro", "Ana", "Bea", "Ciro"]);
  });

  it("agrupa por id: dos artistas con el mismo nombre no se mezclan", () => {
    const otraAna: Artist = { id: 9, name: "Ana", url: null };
    const options = buildArtistOptions([c(ana), c(otraAna)]);

    expect(options.map((a) => a.id).sort()).toEqual([1, 9]);
  });

  it("sin cromos con artista, no hay opciones", () => {
    expect(buildArtistOptions([c()])).toEqual([]);
  });

  it("los cromos solo de superusuario no cuentan para el orden", () => {
    // Con ellos Bea tendría 3 y pasaría delante de Ana.
    const options = buildArtistOptions([c(ana), c(ana), c(bea), soloSuper(bea), soloSuper(bea)]);

    expect(options).toEqual([
      { id: 1, name: "Ana", cromoCount: 2 },
      { id: 2, name: "Bea", cromoCount: 1 },
    ]);
  });

  it("un artista con solo cromos de superusuario no sale en la lista", () => {
    const options = buildArtistOptions([c(ana), soloSuper(ciro)]);

    expect(options.map((a) => a.name)).toEqual(["Ana"]);
  });
});

describe("matchesArtist", () => {
  it("encaja si el artista firma el cromo, aunque haya más artistas", () => {
    expect(matchesArtist(c(ana, bea), 2)).toBe(true);
    expect(matchesArtist(c(ana), 2)).toBe(false);
  });

  it("un cromo solo de superusuario nunca encaja", () => {
    expect(matchesArtist(soloSuper(ana), 1)).toBe(false);
  });
});
