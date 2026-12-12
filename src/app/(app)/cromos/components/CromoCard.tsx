"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Film } from "lucide-react";
import { getStorageUrl } from "@/lib/supabase/storage";
import {
  HOVER_POINTER_QUERY,
  REDUCED_MOTION_QUERY,
  useMediaQuery,
} from "@/hooks/useMediaQuery";
import type { CromoOwnershipState } from "@/types/cromo";
import { shouldPlayAnimation } from "../lib/animation";
import { useCromoAnimation } from "../hooks/useCromoAnimation";

const LOCKED_URL = getStorageUrl("cromos/locked.webp");

interface CromoCardProps {
  cromo: {
    id: number;
    name: string;
    front_thumb: string;
    ownershipState: CromoOwnershipState;
    isImageLocked: boolean;
    how_to: string | null;
    /** Versión ligera del anverso para el hover; null si el cromo es estático. */
    front_video_album?: string | null;
  };
  onClick?: () => void;
  /** Hay un detalle abierto encima: la tarjeta no se anima. */
  isModalOpen?: boolean;
}

interface VanillaTiltNode extends HTMLButtonElement {
  vanillaTilt?: { destroy: () => void };
}

const GENERIC_BLUR_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAQAAAAlAOY/AAAAFklEQVR42mNk+M9Qz8DAwMjA8B8AB44C/4gtoeMAAAAASUVORK5CYII=";

export default function CromoCard({ cromo, onClick, isModalOpen = false }: CromoCardProps) {
  const tiltRef = useRef<VanillaTiltNode>(null);

  // ── Animación al pasar el ratón ────────────────────────────────────────────
  // Quieta con su póster y el icono Film; con ratón se anima mientras está
  // encima y al salir vuelve al póster. El <video> no existe hasta el
  // primer hover, así que mientras tanto no se descarga nada.
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const canHover = useMediaQuery(HOVER_POINTER_QUERY);
  const [isHovered, setIsHovered] = useState(false);
  const [hasHovered, setHasHovered] = useState(false);

  const videoSrc = cromo.isImageLocked ? null : (cromo.front_video_album ?? null);
  const hasVideo = videoSrc !== null;
  const hoverAnimates = hasVideo && canHover && !prefersReducedMotion;
  const shouldPlay = shouldPlayAnimation({
    context: "album",
    hasVideo,
    prefersReducedMotion,
    isHovered,
    canHover,
    isModalOpen,
    isFaceVisible: true,
    userPaused: false,
  });
  const { videoRef, isPlaying } = useCromoAnimation(shouldPlay, { resetOnStop: true });

  const handlePointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    setIsHovered(true);
    if (hoverAnimates) setHasHovered(true);
  };
  const handlePointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    setIsHovered(false);
  };

  useEffect(() => {
    if (!tiltRef.current) return;

    let mounted = true;
    const node = tiltRef.current;

    import("vanilla-tilt")
      .then((mod) => {
        if (!mounted) return;
        const VanillaTilt = mod.default ?? mod;
        VanillaTilt.init(node, {
          max: 12,
          perspective: 1200,
          scale: 1.03,
          speed: 300,
        });
      })
      .catch(() => {
        // tilt is a progressive enhancement — fail silently
      });

    return () => {
      mounted = false;
      node.vanillaTilt?.destroy();
    };
  }, []);

  const displayThumb  = cromo.isImageLocked ? LOCKED_URL : cromo.front_thumb;
  const isGrayscale   = cromo.ownershipState !== "owned" && !cromo.isImageLocked;
  // El gris de un cromo que no se tiene es un filtro CSS sobre la imagen
  // DE VERDAD, así que arrastrarla fuera o abrirla con el botón derecho la
  // enseñaba a todo color. Se le quitan los dos gestos. Ojo: esto tapa el
  // atajo, no la imagen — la URL sigue en la red y en el inspector; para
  // cerrarlo del todo habría que servir una versión ya en gris.
  const isProtected   = cromo.ownershipState !== "owned";
  const showHowToOverlay = cromo.ownershipState === "never_owned" && cromo.how_to;

  return (
    <button
      ref={tiltRef}
      type="button"
      onClick={onClick}
      onPointerEnter={hasVideo ? handlePointerEnter : undefined}
      onPointerLeave={hasVideo ? handlePointerLeave : undefined}
      aria-label={cromo.name}
      className="group will-change-transform rounded-xl block w-full p-0 text-left cursor-pointer bg-transparent border-0"
    >
      <div className="relative w-full aspect-1642/2223 rounded-xl overflow-hidden bg-zinc-900 transition-all duration-300 hover:shadow-[0_0_0_2px_#343742,0_0_12px_#E0E7FF]">
        <Image
          src={displayThumb}
          alt={cromo.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 20vw"
          className={`object-cover scale-[1.1] transition-opacity duration-300${isGrayscale ? " grayscale" : ""}`}
          placeholder="blur"
          blurDataURL={GENERIC_BLUR_DATA_URL}
          draggable={!isProtected}
          onContextMenu={isProtected ? (e) => e.preventDefault() : undefined}
        />

        {hasVideo && hoverAnimates && hasHovered && (
          <video
            ref={videoRef}
            src={videoSrc}
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden
            tabIndex={-1}
            draggable={!isProtected}
            onContextMenu={isProtected ? (e) => e.preventDefault() : undefined}
            className={`absolute inset-0 w-full h-full object-cover scale-[1.1] pointer-events-none transition-opacity duration-200 ${
              shouldPlay && isPlaying ? "opacity-100" : "opacity-0"
            }${isGrayscale ? " grayscale" : ""}`}
          />
        )}

        {hasVideo && (
          <span
            aria-hidden
            data-testid="cromo-film-icon"
            className={`pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white/90 transition-opacity duration-200 ${
              shouldPlay ? "opacity-0" : "opacity-100"
            }`}
          >
            <Film size={14} />
          </span>
        )}

        {showHowToOverlay && (
          <div className="absolute inset-0 flex items-center justify-center p-3">
            <div className="bg-black/80 rounded-md px-3 py-2 max-w-full">
              <p className="text-white text-xs text-center leading-snug line-clamp-6">
                {cromo.how_to}
              </p>
            </div>
          </div>
        )}
      </div>
    </button>
  );
}
