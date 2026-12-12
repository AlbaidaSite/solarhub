// @vitest-environment jsdom
// SUT: src/app/(app)/cromos/components/AlbumFilters.tsx
//
// La barra de filtros móvil se esconde al bajar el scroll del <main> del
// layout y vuelve al subirlo. La barra localiza ese <main> con un ref al
// montarse (antes era un useEffect con setState).

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import AlbumFilters from "@/app/(app)/cromos/components/AlbumFilters";

const noop = () => {};

function renderInMain() {
  const main = document.createElement("main");
  document.body.appendChild(main);
  render(
    <AlbumFilters
      categories={[]}
      rarities={[]}
      selectedCategoryId={null}
      selectedRarityId={null}
      onCategoryChange={noop}
      onRarityChange={noop}
      sortBy="number"
      onSortChange={noop}
      searchQuery=""
      onSearchChange={noop}
      isModalOpen={false}
      showAll={false}
      onShowAllToggle={noop}
      isSuperuser={false}
      showSuperAll={false}
      onShowSuperAllToggle={noop}
    />,
    { container: main },
  );
  return main;
}

// El hook agrupa los eventos de scroll en un requestAnimationFrame: se
// encolan y se ejecutan a mano, como haría el navegador en el siguiente frame.
let frames: FrameRequestCallback[] = [];

function scrollTo(main: HTMLElement, y: number) {
  Object.defineProperty(main, "scrollTop", { value: y, configurable: true });
  fireEvent.scroll(main);
  act(() => {
    const pending = frames;
    frames = [];
    for (const cb of pending) cb(0);
  });
}

const mobileBar = () =>
  screen.getByRole("button", { name: "Abrir filtros" }).closest(".fixed") as HTMLElement;

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", noop);
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("AlbumFilters · barra móvil y scroll del <main>", () => {
  it("se esconde al bajar y vuelve al subir", () => {
    const main = renderInMain();
    expect(mobileBar()).toHaveClass("translate-y-0");

    scrollTo(main, 200);
    expect(mobileBar()).toHaveClass("-translate-y-full");

    scrollTo(main, 120);
    expect(mobileBar()).toHaveClass("translate-y-0");
  });
});
