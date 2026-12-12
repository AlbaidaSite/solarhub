// Cuándo se reproduce la animación de un cromo. Puro: los componentes solo
// aplican lo que decide esta función.
//
//   · Álbum: quieto con su póster; se anima mientras el ratón está encima.
//     Nunca en dispositivos sin hover (móvil), con movimiento reducido o
//     con el detalle de un cromo abierto por encima.
//   · Detalle: se anima la cara visible salvo que el usuario la pause. El
//     movimiento reducido no entra aquí: solo hace que el detalle arranque
//     pausado (valor inicial de userPaused).

export type AnimationContext = "album" | "detail";

export interface PlaybackInputs {
  context: AnimationContext;
  hasVideo: boolean;
  prefersReducedMotion: boolean;
  /** Solo álbum: el ratón está sobre la tarjeta. */
  isHovered: boolean;
  /** Solo álbum: (hover: hover) and (pointer: fine). */
  canHover: boolean;
  /** Solo álbum: hay un detalle abierto por encima. */
  isModalOpen: boolean;
  /** Solo detalle: la cara de este vídeo es la que se ve. */
  isFaceVisible: boolean;
  /** Solo detalle: el usuario ha pulsado «Pausar animación». */
  userPaused: boolean;
}

export function shouldPlayAnimation(i: PlaybackInputs): boolean {
  if (!i.hasVideo) return false;
  if (i.context === "album") {
    return i.canHover && i.isHovered && !i.prefersReducedMotion && !i.isModalOpen;
  }
  return i.isFaceVisible && !i.userPaused;
}
