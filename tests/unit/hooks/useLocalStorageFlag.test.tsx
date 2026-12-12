// @vitest-environment jsdom
// SUT: src/hooks/useLocalStorageFlag.ts
//
// Lee la preferencia guardada, la guarda al cambiarla y avisa a todos los
// componentes que usan la misma clave.

import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useLocalStorageFlag } from "@/hooks/useLocalStorageFlag";

const KEY = "test:flag";

beforeEach(() => {
  window.localStorage.clear();
});

describe("useLocalStorageFlag", () => {
  it("sin valor guardado vale false", () => {
    const { result } = renderHook(() => useLocalStorageFlag(KEY));
    expect(result.current[0]).toBe(false);
  });

  it("lee el valor guardado", () => {
    window.localStorage.setItem(KEY, "1");
    const { result } = renderHook(() => useLocalStorageFlag(KEY));
    expect(result.current[0]).toBe(true);
  });

  it("al cambiarlo lo guarda y actualiza a todos los que lo usan", () => {
    const a = renderHook(() => useLocalStorageFlag(KEY));
    const b = renderHook(() => useLocalStorageFlag(KEY));

    act(() => a.result.current[1](true));
    expect(window.localStorage.getItem(KEY)).toBe("1");
    expect(a.result.current[0]).toBe(true);
    expect(b.result.current[0]).toBe(true);

    act(() => b.result.current[1](false));
    expect(window.localStorage.getItem(KEY)).toBe("0");
    expect(a.result.current[0]).toBe(false);
  });
});
