// @vitest-environment jsdom
// SUT: src/app/(app)/cromos/components/AlbumGrid.tsx + AlbumSearchBar.tsx
//
// La barra del álbum alterna entre «Buscar» (por nombre de cromo) y «Buscar
// por artista» con el botón de la derecha. En modo artista el texto filtra
// un desplegable de artistas, ordenado por número de cromos; al elegir uno
// salen todos sus cromos, como con el ojo: los que no se tienen siguen en
// gris y los bloqueados, bloqueados.

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import type { CromoDetail } from "@/types/cromo";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

// La tarjeta real carga vanilla-tilt y vídeo; aquí basta con saber qué
// cromo se pinta y en qué estado.
vi.mock("@/app/(app)/cromos/components/CromoCard", () => ({
  default: ({ cromo }: { cromo: CromoDetail }) => (
    <div
      data-testid="card"
      data-ownership={cromo.ownershipState}
      data-locked={String(cromo.isImageLocked)}
    >
      {cromo.name}
    </div>
  ),
}));
vi.mock("@/app/(app)/cromos/components/CromoModal", () => ({ default: () => null }));

import AlbumGrid from "@/app/(app)/cromos/components/AlbumGrid";

const ana = { id: 1, name: "Ana", url: null };
const bea = { id: 2, name: "Bea", url: null };

let nextId = 1;
function cromo(
  name: string,
  overrides: Partial<CromoDetail> = {},
): CromoDetail {
  const id = nextId++;
  return {
    id,
    name,
    number: id,
    is_numberless: false,
    variant: 0,
    description: null,
    copies: 5,
    how_to: null,
    how_to_extended: null,
    front_img: `${name}.webp`,
    front_thumb: `${name}-thumb.webp`,
    back_img: `${name}-back.webp`,
    front_video: null,
    front_video_album: null,
    back_video: null,
    ownershipState: "owned",
    isImageLocked: false,
    superuserOnly: false,
    firstAcquiredAt: null,
    userOwnedUniques: [],
    rarity: null,
    category: null,
    artists: [],
    ...overrides,
  };
}

function renderAlbum({ extra = [], isSuperuser = false }: {
  extra?: Array<[string, Partial<CromoDetail>]>;
  isSuperuser?: boolean;
} = {}) {
  nextId = 1;
  const cromos = [
    cromo("Sol", { artists: [ana] }),
    cromo("Luna", { artists: [ana], ownershipState: "never_owned" }),
    cromo("Marte", { artists: [bea], ownershipState: "never_owned" }),
    cromo("Tierra", { artists: [bea] }),
    cromo("Cometa", { artists: [ana], ownershipState: "never_owned", isImageLocked: true }),
    ...extra.map(([name, overrides]) => cromo(name, overrides)),
  ];
  const main = document.createElement("main");
  document.body.appendChild(main);
  render(<AlbumGrid cromos={cromos} categories={[]} rarities={[]} isSuperuser={isSuperuser} />, {
    container: main,
  });
}

// AlbumFilters pinta la barra dos veces (escritorio y panel móvil); se usa
// la primera, la de escritorio.
const nameBox = () => screen.getAllByRole("searchbox", { name: "Buscar" })[0];
const artistBox = () => screen.getAllByRole("combobox", { name: "Buscar por artista" })[0];
const toArtistMode = () =>
  fireEvent.click(screen.getAllByRole("button", { name: "Buscar por artista" })[0]);
const toNameMode = () =>
  fireEvent.click(screen.getAllByRole("button", { name: "Buscar por nombre" })[0]);
const cardNames = () => screen.queryAllByTestId("card").map((c) => c.textContent);
const card = (name: string) => screen.getAllByTestId("card").find((c) => c.textContent === name)!;
const listbox = () => screen.getByRole("listbox", { name: "Artistas" });
const optionNames = () => within(listbox()).getAllByRole("option").map((o) => o.textContent);

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("Álbum · buscar por artista", () => {
  it("el botón del pincel cambia la barra y su icono, y abre el desplegable", () => {
    renderAlbum();
    const toggle = screen.getAllByRole("button", { name: "Buscar por artista" })[0];
    expect(toggle.querySelector("svg")).toHaveClass("lucide-brush");

    toArtistMode();

    const box = artistBox();
    expect(box).toHaveAttribute("placeholder", "Buscar por artista");
    expect(box).toHaveFocus();
    // Icono izquierdo: pincel. Botón de la derecha: lupa, para volver.
    expect(box.parentElement!.querySelector("svg")).toHaveClass("lucide-brush");
    const back = screen.getAllByRole("button", { name: "Buscar por nombre" })[0];
    expect(back.querySelector("svg")).toHaveClass("lucide-search");
    // Ana tiene 3 cromos y Bea 2.
    expect(optionNames()).toEqual(["Ana", "Bea"]);
  });

  it("escribir filtra la lista de artistas, no los cromos", () => {
    renderAlbum();
    toArtistMode();

    fireEvent.change(artistBox(), { target: { value: "be" } });

    expect(optionNames()).toEqual(["Bea"]);
    expect(cardNames()).toEqual(["Sol", "Tierra"]);

    fireEvent.change(artistBox(), { target: { value: "zz" } });
    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
  });

  it("al elegir un artista salen todos sus cromos; grises y bloqueados se mantienen", () => {
    renderAlbum();
    expect(cardNames()).toEqual(["Sol", "Tierra"]);

    toArtistMode();
    fireEvent.click(within(listbox()).getByRole("option", { name: "Ana" }));

    expect(artistBox()).toHaveValue("Ana");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(cardNames()).toEqual(["Sol", "Luna", "Cometa"]);
    expect(card("Luna")).toHaveAttribute("data-ownership", "never_owned");
    expect(card("Cometa")).toHaveAttribute("data-locked", "true");
  });

  it("al reabrir el desplegable con un artista elegido se ven todos", () => {
    renderAlbum();
    toArtistMode();
    fireEvent.click(within(listbox()).getByRole("option", { name: "Bea" }));

    fireEvent.click(artistBox());

    expect(optionNames()).toEqual(["Ana", "Bea"]);
    expect(within(listbox()).getByRole("option", { name: "Bea" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("editar el texto suelta el artista y el álbum vuelve a lo de siempre", () => {
    renderAlbum();
    toArtistMode();
    fireEvent.click(within(listbox()).getByRole("option", { name: "Bea" }));
    expect(cardNames()).toEqual(["Marte", "Tierra"]);

    fireEvent.change(artistBox(), { target: { value: "Be" } });

    expect(cardNames()).toEqual(["Sol", "Tierra"]);
    expect(optionNames()).toEqual(["Bea"]);
  });

  it("con el teclado: flechas para moverse, Intro para elegir y Escape para cerrar", () => {
    renderAlbum();
    toArtistMode();
    const box = artistBox();

    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(box).toHaveAttribute(
      "aria-activedescendant",
      within(listbox()).getByRole("option", { name: "Bea" }).id,
    );

    fireEvent.keyDown(box, { key: "Enter" });
    expect(box).toHaveValue("Bea");
    expect(cardNames()).toEqual(["Marte", "Tierra"]);

    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(listbox()).toBeInTheDocument();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(box).toHaveValue("Bea");
  });

  it("Intro tras escribir elige el primer artista de la lista", () => {
    renderAlbum();
    toArtistMode();

    fireEvent.change(artistBox(), { target: { value: "a" } });
    fireEvent.keyDown(artistBox(), { key: "Enter" });

    expect(artistBox()).toHaveValue("Ana");
    expect(cardNames()).toEqual(["Sol", "Luna", "Cometa"]);
  });

  it("volver a «Buscar» vacía la barra y quita el filtro de artista", () => {
    renderAlbum();
    toArtistMode();
    fireEvent.click(within(listbox()).getByRole("option", { name: "Ana" }));

    toNameMode();

    expect(nameBox()).toHaveValue("");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(cardNames()).toEqual(["Sol", "Tierra"]);

    // Y la búsqueda por nombre sigue funcionando como antes.
    fireEvent.change(nameBox(), { target: { value: "tie" } });
    expect(cardNames()).toEqual(["Tierra"]);
  });

  // Al usuario normal esos cromos ni le llegan (cromos-fetch los filtra); el
  // superusuario los recibe todos, marcados con superuserOnly.
  it("superusuario: los ocultos por visibilidad no salen ni cuentan, ni en modo dios", () => {
    renderAlbum({
      isSuperuser: true,
      extra: [
        ["Eclipse", { artists: [bea], ownershipState: "never_owned", superuserOnly: true }],
        ["Aurora", { artists: [bea], ownershipState: "never_owned", superuserOnly: true }],
        ["Nebulosa", { artists: [{ id: 3, name: "Ciro", url: null }], superuserOnly: true, ownershipState: "never_owned" }],
      ],
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Ver todos los cromos (administrador)" })[0]);
    // El modo dios los sigue enseñando fuera de la búsqueda por artista.
    expect(cardNames()).toEqual(expect.arrayContaining(["Eclipse", "Aurora", "Nebulosa"]));

    toArtistMode();
    // Con ellos Bea tendría 4 cromos y Ana 3; Ciro solo tiene ocultos.
    expect(optionNames()).toEqual(["Ana", "Bea"]);

    fireEvent.click(within(listbox()).getByRole("option", { name: "Bea" }));
    expect(cardNames()).toEqual(["Marte", "Tierra"]);
  });

  it("en modo «Buscar» no hay desplegable", () => {
    renderAlbum();
    fireEvent.focus(nameBox());
    fireEvent.change(nameBox(), { target: { value: "a" } });

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Buscar por artista" })).not.toBeInTheDocument();
  });
});
