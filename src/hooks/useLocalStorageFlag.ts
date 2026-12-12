"use client";

import { useCallback, useSyncExternalStore } from "react";

// Avisa a los componentes de esta pestaña de que un flag ha cambiado
// (el evento `storage` solo llega a las demás pestañas).
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Preferencia booleana guardada en localStorage como "1" / "0". En el
 * servidor (y en la hidratación) vale `false`, así que no hay desajuste;
 * justo después toma el valor guardado.
 */
export function useLocalStorageFlag(key: string): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key) === "1",
    () => false,
  );

  const setValue = useCallback(
    (next: boolean) => {
      window.localStorage.setItem(key, next ? "1" : "0");
      for (const notify of listeners) notify();
    },
    [key],
  );

  return [value, setValue];
}
