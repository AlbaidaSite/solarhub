// SUT: src/app/(app)/cromos/lib/animation.ts → shouldPlayAnimation
//
// Tabla de verdad completa (2 contextos × 2^7 entradas) contra una
// implementación de referencia escrita aquí, regla a regla:
//   · Álbum: solo con vídeo, ratón encima, dispositivo con hover, sin
//     movimiento reducido y sin un detalle abierto por encima.
//   · Detalle: solo con vídeo, en la cara visible y sin pausa del usuario.
//     El movimiento reducido no cuenta aquí (solo fija la pausa inicial).

import { describe, it, expect } from "vitest";
import {
  shouldPlayAnimation,
  type AnimationContext,
  type PlaybackInputs,
} from "@/app/(app)/cromos/lib/animation";

const FLAGS = [
  "hasVideo",
  "prefersReducedMotion",
  "isHovered",
  "canHover",
  "isModalOpen",
  "isFaceVisible",
  "userPaused",
] as const;

function reference(i: PlaybackInputs): boolean {
  if (i.context === "album") {
    if (!i.hasVideo) return false;
    if (!i.canHover) return false;
    if (!i.isHovered) return false;
    if (i.prefersReducedMotion) return false;
    if (i.isModalOpen) return false;
    return true;
  }
  if (!i.hasVideo) return false;
  if (!i.isFaceVisible) return false;
  if (i.userPaused) return false;
  return true;
}

function allInputs(): PlaybackInputs[] {
  const out: PlaybackInputs[] = [];
  for (const context of ["album", "detail"] as AnimationContext[]) {
    for (let mask = 0; mask < 1 << FLAGS.length; mask++) {
      const inputs = { context } as PlaybackInputs;
      FLAGS.forEach((flag, bit) => {
        inputs[flag] = Boolean(mask & (1 << bit));
      });
      out.push(inputs);
    }
  }
  return out;
}

describe("shouldPlayAnimation", () => {
  it("coincide con la referencia en las 256 combinaciones", () => {
    const cases = allInputs();
    expect(cases).toHaveLength(256);
    for (const inputs of cases) {
      expect({ inputs, result: shouldPlayAnimation(inputs) }).toEqual({
        inputs,
        result: reference(inputs),
      });
    }
  });

  const base: PlaybackInputs = {
    context: "album",
    hasVideo: true,
    prefersReducedMotion: false,
    isHovered: true,
    canHover: true,
    isModalOpen: false,
    isFaceVisible: true,
    userPaused: false,
  };

  it("álbum: en táctil (sin hover) nunca se anima", () => {
    expect(shouldPlayAnimation({ ...base, canHover: false })).toBe(false);
  });

  it("álbum: la pausa del detalle no le afecta", () => {
    expect(shouldPlayAnimation({ ...base, userPaused: true })).toBe(true);
  });

  it("detalle: el movimiento reducido no la para por sí solo", () => {
    expect(
      shouldPlayAnimation({ ...base, context: "detail", isHovered: false, prefersReducedMotion: true }),
    ).toBe(true);
  });
});
