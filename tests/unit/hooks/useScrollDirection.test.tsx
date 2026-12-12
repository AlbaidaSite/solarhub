// @vitest-environment jsdom
// SUT: src/hooks/useScrollDirection.ts
//
// Bajar el scroll oculta, subirlo muestra. Al cambiar de contenedor (cada
// navegación remonta el <main>) vuelve a ser visible sin esperar a ningún
// evento de scroll.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, fireEvent, act } from "@testing-library/react";
import { useScrollDirection } from "@/hooks/useScrollDirection";

// Los eventos de scroll se agrupan en un requestAnimationFrame: se encolan
// y se ejecutan a mano, como haría el navegador en el siguiente frame.
let frames: FrameRequestCallback[] = [];

function scrollTo(el: HTMLElement, y: number) {
  Object.defineProperty(el, "scrollTop", { value: y, configurable: true });
  fireEvent.scroll(el);
  act(() => {
    const pending = frames;
    frames = [];
    for (const cb of pending) cb(0);
  });
}

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useScrollDirection", () => {
  it("se oculta al bajar y vuelve al subir", () => {
    const main = document.createElement("main");
    const { result } = renderHook(() => useScrollDirection(main));
    expect(result.current).toBe(true);
    scrollTo(main, 200);
    expect(result.current).toBe(false);
    scrollTo(main, 120);
    expect(result.current).toBe(true);
  });

  it("con un contenedor nuevo vuelve a ser visible sin hacer scroll", () => {
    const first = document.createElement("main");
    const { result, rerender } = renderHook(({ el }) => useScrollDirection(el), {
      initialProps: { el: first },
    });
    scrollTo(first, 200);
    expect(result.current).toBe(false);

    rerender({ el: document.createElement("main") });
    expect(result.current).toBe(true);
  });
});
