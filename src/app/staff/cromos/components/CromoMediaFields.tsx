"use client";

import { Film } from "lucide-react";
import { Field, FIELD_CLASS } from "../../components/form";
import { CROMO_VIDEO_MESSAGES } from "../../lib/cromoVideoValidation";
import { CROMO_SIDES, SIDE_NAME, type CromoMedia, type CromoSide } from "./useCromoMedia";

const FILE_CLASS = `${FIELD_CLASS} file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:bg-white/10 file:text-white/80 file:cursor-pointer`;

const UNAVAILABLE_TITLE =
  "La animación no está disponible: faltan las variables BUNNY_CROMOS_* del servidor.";

// ─── Botón «Estático / Animado» ──────────────────────────────────────────────

interface AnimationModeToggleProps {
  animated: boolean;
  onChange: (animated: boolean) => void;
  /** Hay biblioteca de cromos en Bunny configurada. */
  available: boolean;
}

// Píldora sin borde ni fondo; al pasar el ratón, borde blanco (transparente
// en reposo para que no se mueva nada). Sin Bunny no deja pasar a
// «Animado», pero sí volver a «Estático» a un cromo que ya lo era.
export function AnimationModeToggle({ animated, onChange, available }: AnimationModeToggleProps) {
  const disabled = !available && !animated;
  return (
    <button
      type="button"
      onClick={() => onChange(!animated)}
      aria-pressed={animated}
      disabled={disabled}
      title={
        disabled
          ? UNAVAILABLE_TITLE
          : animated
            ? "Pulsa para hacerlo estático"
            : "Pulsa para hacerlo animado"
      }
      className="inline-flex items-center gap-1.5 rounded-full border border-transparent bg-transparent px-4 py-1 text-sm font-semibold text-white transition-colors hover:border-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-transparent"
    >
      {animated && <Film size={14} aria-hidden />}
      {animated ? "Animado" : "Estático"}
    </button>
  );
}

// ─── Campos de imagen y vídeo ────────────────────────────────────────────────

interface CromoMediaFieldsProps {
  media: CromoMedia;
  /** Rutas de los .webp guardados (solo en la edición). */
  currentImagePaths?: { front: string; back: string };
}

function fileName(path: string): string {
  return path.split("/").pop() ?? path;
}

export default function CromoMediaFields({ media, currentImagePaths }: CromoMediaFieldsProps) {
  const imageLabel = (side: CromoSide) => {
    const base = media.animated
      ? side === "front" ? "Póster frontal (.webp)" : "Póster del dorso (.webp)"
      : side === "front" ? "Img. Frontal (.webp)" : "Img. Dorso (.webp)";
    return currentImagePaths ? `${base} — actual: ${fileName(currentImagePaths[side])}` : base;
  };

  const videoLabel = (side: CromoSide) => {
    const base = side === "front" ? "Vídeo frontal (.mp4)" : "Vídeo del dorso (.mp4)";
    return media.savedVideoId(side) ? `${base} — actual: guardado en Bunny` : base;
  };

  return (
    <>
      {CROMO_SIDES.map((side) => {
        const s = media.sides[side];
        return (
          // Mismo nodo en los dos modos: cambiar de modo no pierde el .webp
          // ya elegido, solo la etiqueta.
          <div key={side} className="flex flex-col gap-4">
            <Field label={imageLabel(side)}>
              <input
                type="file"
                accept="image/webp"
                onChange={(e) => media.setImage(side, e.target.files?.[0] ?? null)}
                className={FILE_CLASS}
              />
            </Field>

            {media.animated && (
              <div className="flex flex-col gap-2">
                <Field label={videoLabel(side)}>
                  <input
                    type="file"
                    accept="video/mp4"
                    onChange={(e) => media.setVideo(side, e.target.files?.[0] ?? null)}
                    className={FILE_CLASS}
                  />
                </Field>

                {s.previewUrl && (
                  <video
                    src={s.previewUrl}
                    muted
                    loop
                    playsInline
                    autoPlay
                    aria-label={`Vista previa del vídeo ${SIDE_NAME[side]}`}
                    className="h-32 w-auto self-start rounded-md border border-white/15 bg-black"
                  />
                )}

                {s.checking && (
                  <p className="text-white/60 text-xs">Comprobando el vídeo…</p>
                )}

                {s.errors.length > 0 && (
                  <ul className="text-red-400 text-xs list-disc pl-4 flex flex-col gap-0.5">
                    {s.errors.map((e) => (
                      <li key={e}>{CROMO_VIDEO_MESSAGES[e]}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
