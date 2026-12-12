"use client";

// Aplica a un <video> la decisión de shouldPlayAnimation: true → play(),
// false → pause(). Con resetOnStop (álbum) además vuelve al principio; en
// el detalle nunca se toca currentTime, así que la pausa congela el
// fotograma exacto y reanudar sigue desde ahí.
//
// Devuelve un ref de callback (el <video> del álbum no existe hasta el
// primer hover) y dos estados para mostrar el vídeo solo cuando ya hay
// imagen: isPlaying (ahora mismo) y hasPlayed (alguna vez).

import { useCallback, useEffect, useRef, useState } from "react";

interface Options {
  /** El navegador ha bloqueado la reproducción automática (NotAllowedError). */
  onAutoplayBlocked?: () => void;
  /** Al parar, volver al fotograma 0 (álbum). */
  resetOnStop?: boolean;
}

export function useCromoAnimation(
  shouldPlay: boolean,
  { onAutoplayBlocked, resetOnStop = false }: Options = {},
) {
  // El elemento vive en un ref (es mutable: muted, currentTime); el estado
  // isMounted solo sirve para que los efectos se repitan cuando aparece.
  const elementRef = useRef<HTMLVideoElement | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);

  const blockedRef = useRef(onAutoplayBlocked);
  useEffect(() => {
    blockedRef.current = onAutoplayBlocked;
  });

  const videoRef = useCallback((el: HTMLVideoElement | null) => {
    elementRef.current = el;
    setIsMounted(el !== null);
  }, []);

  useEffect(() => {
    const video = elementRef.current;
    if (!isMounted || !video) return;
    // Por el ref y no solo por la prop: React no siempre refleja `muted`, y
    // sin él los navegadores no dejan reproducir sin un gesto del usuario.
    video.muted = true;
    const onPlaying = () => {
      setIsPlaying(true);
      setHasPlayed(true);
    };
    const onStop = () => setIsPlaying(false);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onStop);
    video.addEventListener("emptied", onStop);
    return () => {
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onStop);
      video.removeEventListener("emptied", onStop);
    };
  }, [isMounted]);

  useEffect(() => {
    const video = elementRef.current;
    if (!isMounted || !video) return;

    if (!shouldPlay) {
      video.pause();
      if (resetOnStop) video.currentTime = 0;
      return;
    }

    const tryPlay = () => {
      const result = video.play();
      if (result && typeof result.catch === "function") {
        result.catch((err: unknown) => {
          const name =
            typeof err === "object" && err !== null && "name" in err ? String(err.name) : "";
          // AbortError: un pause() ha llegado antes; es lo esperado.
          if (name === "NotAllowedError") blockedRef.current?.();
          // Otros (p. ej. la versión ligera aún no está en Bunny): se queda
          // el póster.
        });
      }
    };
    tryPlay();

    // iOS pausa los vídeos al cambiar de pestaña o bloquear la pantalla.
    const onVisibility = () => {
      if (document.visibilityState === "visible") tryPlay();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isMounted, shouldPlay, resetOnStop]);

  return { videoRef, isPlaying, hasPlayed };
}
