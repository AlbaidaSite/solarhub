"use client";

import { Pause, Play } from "lucide-react";

interface AnimationToggleButtonProps {
  paused: boolean;
  onToggle: () => void;
}

// Pausa / reanuda la animación del cromo en el detalle. Va fuera del botón
// que voltea la tarjeta, para que pulsarlo nunca la gire.
export default function AnimationToggleButton({ paused, onToggle }: AnimationToggleButtonProps) {
  const label = paused ? "Reanudar animación" : "Pausar animación";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={label}
      title={label}
      className="p-2 rounded-full text-white/80 hover:text-amber-300 hover:bg-white/5 transition-colors cursor-pointer"
    >
      {paused ? <Play size={22} aria-hidden /> : <Pause size={22} aria-hidden />}
    </button>
  );
}
