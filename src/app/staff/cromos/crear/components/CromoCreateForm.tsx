"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ArtistMultiSelect, { type ArtistOption } from "./ArtistMultiSelect";
import CodeGridPreview from "./CodeGridPreview";
import {
  Field,
  FIELD_CLASS,
  LABEL_CLASS,
} from "../../../components/form";
import { createCromoAction, generateCodesAction } from "../actions";
import { downloadCromoCodesZip } from "@/scripts/generator";
import CromoMediaFields, { AnimationModeToggle } from "../../components/CromoMediaFields";
import { appendCromoVideoFields, useCromoMedia } from "../../components/useCromoMedia";

const SMALLINT_MIN = -32768;
const SMALLINT_MAX = 32767;

// Acepta opcional signo, dígitos y nada más. Evita que parseInt acepte
// "12abc" como 12 (truncamiento silencioso) y bloquea inputs no enteros.
const INT_RE = /^-?\d+$/;

function parseCode(raw: string): number | null {
  const s = raw.trim();
  if (!INT_RE.test(s)) return null;
  const n = Number(s);
  if (!Number.isInteger(n)) return null;
  if (n < SMALLINT_MIN || n > SMALLINT_MAX) return null;
  return n;
}

interface CategoryOpt {
  id: number;
  name: string;
}
interface RarityOpt {
  id: number;
  name: string;
}

interface CromoCreateFormProps {
  categories: CategoryOpt[];
  rarities: RarityOpt[];
  artists: ArtistOption[];
  /** Hay biblioteca de cromos en Bunny: se puede elegir «Animado». */
  animationAvailable: boolean;
}

export default function CromoCreateForm({
  categories,
  rarities,
  artists,
  animationAvailable,
}: CromoCreateFormProps) {
  const router = useRouter();

  // Imágenes (y vídeos, si es animado)
  const media = useCromoMedia();
  const frontImage = media.sides.front.image;
  const backImage = media.sides.back.image;

  // Campos del formulario
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [number, setNumber] = useState("");
  const [variant, setVariant] = useState("0");
  const [categoryId, setCategoryId] = useState<string>("");
  const [rarityId, setRarityId] = useState<string>("");
  const [howTo, setHowTo] = useState("");
  const [howToExtended, setHowToExtended] = useState("");
  const [artistIds, setArtistIds] = useState<number[]>([]);
  const [copies, setCopies] = useState("");
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [forLoukou, setForLoukou] = useState(false);
  const [isNumberless, setIsNumberless] = useState(false);
  const [hideTilRegistered, setHideTilRegistered] = useState(false);

  // Estado de generación / creación. Los codes se guardan como strings
  // para permitir edición libre (incluido "-" intermedio). Se parsean a
  // números al validar/enviar.
  const [codes, setCodes] = useState<string[] | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isGenerating, startGenerating] = useTransition();
  // Estado normal, no useTransition: el router.push() del final dejaría la
  // transición pendiente hasta que cargue el listado, y una navegación
  // atascada congelaría el botón con el cromo ya guardado. Sigue puesto al
  // navegar, para no enviar dos veces.
  const [isCreating, setIsCreating] = useState(false);

  // Si cambian categoría o copias después de generar, los códigos quedan
  // desincronizados con la categoría/copias actual: invalidamos.
  const invalidateCodes = () => {
    if (codes !== null) setCodes(null);
    if (createError) setCreateError(null);
  };

  // Parseo derivado: códigos válidos como números, o null si alguno falla.
  const codesNumeric = codes?.map(parseCode) ?? null;
  const codesValid =
    codesNumeric !== null && codesNumeric.every((n) => n !== null);

  const updateCode = (idx: number, value: string) => {
    setCodes((prev) => (prev ? prev.map((c, i) => (i === idx ? value : c)) : null));
    if (createError) setCreateError(null);
  };

  const handleGenerate = () => {
    setGenerateError(null);
    setCreateError(null);

    const catId = Number(categoryId);
    const cop = Number(copies);

    const errors: string[] = [];
    if (!Number.isInteger(catId) || catId <= 0) {
      errors.push("Selecciona una categoría primero.");
    }
    if (!Number.isInteger(cop) || cop <= 0) {
      errors.push("Indica el número de copias (entero positivo).");
    }
    if (errors.length > 0) {
      setGenerateError(errors.join("\n"));
      return;
    }

    startGenerating(async () => {
      const result = await generateCodesAction(catId, cop);
      if (result.ok) {
        setCodes(result.codes.map((c) => String(c)));
      } else {
        setCodes(null);
        setGenerateError(result.error);
      }
    });
  };

  const handleCreate = async () => {
    setCreateError(null);

    // Acumulamos todos los problemas antes de devolver, así el usuario ve la
    // lista completa de avisos en un único intento.
    const errors: string[] = [];
    if (!codes || codes.length === 0) {
      errors.push("Genera primero los códigos.");
    } else if (!codesValid || !codesNumeric) {
      errors.push(
        `Hay códigos inválidos. Cada code debe ser un entero en [${SMALLINT_MIN}, ${SMALLINT_MAX}].`,
      );
    }
    if (!frontImage) {
      errors.push(media.animated ? "Falta el póster frontal." : "Falta la imagen frontal.");
    }
    if (!backImage) {
      errors.push(media.animated ? "Falta el póster del dorso." : "Falta la imagen del dorso.");
    }
    if (!name.trim()) errors.push("El nombre es obligatorio.");
    errors.push(...media.blockingErrors);

    if (errors.length > 0) {
      setCreateError(errors.join("\n"));
      return;
    }

    setIsCreating(true);

    // Animado: los vídeos van directos del navegador a Bunny; a la action
    // solo llegan sus GUID.
    const videos = await media.uploadVideos();
    if (!videos.ok) {
      setCreateError(videos.error);
      setIsCreating(false);
      return;
    }

    const finalCodes = codesNumeric as number[];

    const fd = new FormData();
    fd.append("name", name.trim());
    fd.append("description", description);
    fd.append("number", number);
    fd.append("variant", variant);
    fd.append("categoryId", categoryId);
    fd.append("rarityId", rarityId);
    fd.append("howTo", howTo);
    fd.append("howToExtended", howToExtended);
    fd.append("copies", copies);
    fd.append("allowMultiple", allowMultiple ? "true" : "false");
    fd.append("forLoukou", forLoukou ? "true" : "false");
    fd.append("isNumberless", isNumberless ? "true" : "false");
    fd.append("hideTilRegistered", hideTilRegistered ? "true" : "false");
    fd.append("artistIds", JSON.stringify(artistIds));
    fd.append("codes", JSON.stringify(finalCodes));
    fd.append("frontImage", frontImage!);
    fd.append("backImage", backImage!);
    appendCromoVideoFields(fd, media.animated, videos);

    const result = await createCromoAction(fd);
    if (!result.ok) {
      setCreateError(result.error);
      setIsCreating(false);
      return;
    }
    // El cromo existe aunque la animación no se haya guardado: se avisa y
    // se sigue (volver a pulsar lo crearía dos veces).
    if (result.warning) window.alert(result.warning);

    // Tras guardar OK, dispara la descarga del ZIP con un SVG por code.
    // Si la descarga fallase, navegamos igualmente al listado.
    try {
      await downloadCromoCodesZip(finalCodes, name.trim(), Number(number));
    } catch (err) {
      console.error("Error generando ZIP:", err);
    }
    router.push("/staff/cromos");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-6xl mx-auto w-full">
      {/* ── COLUMNA IZQUIERDA: FORMULARIO ────────────────────────────── */}
      <div className="rounded-xl border border-white/15 bg-black/30 p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white">Datos del cromo</h2>
          <AnimationModeToggle
            animated={media.animated}
            onChange={media.setAnimated}
            available={animationAvailable}
          />
        </div>

        <Field label="Nombre">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={FIELD_CLASS}
            required
          />
        </Field>

        <CromoMediaFields media={media} />

        <Field label="Descripción">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className={`${FIELD_CLASS} resize-y`}
          />
        </Field>

        <div className="grid grid-cols-4 gap-3">
          <Field label="Número">
            <input
              type="number"
              min={1}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                invalidateCodes();
              }}
              className={FIELD_CLASS}
            />
          </Field>

          <Field label="Variante">
            <input
              type="number"
              min={0}
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>

          <Field label="Categoría">
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                invalidateCodes();
              }}
              className={`${FIELD_CLASS} cursor-pointer [&>option]:bg-zinc-900`}
            >
              <option value="">Selecciona…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Rareza">
          <select
            value={rarityId}
            onChange={(e) => setRarityId(e.target.value)}
            className={`${FIELD_CLASS} cursor-pointer [&>option]:bg-zinc-900`}
          >
            <option value="">Selecciona…</option>
            {rarities.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        </div>

        <Field label="Pista corta (how_to)">
          <input
            type="text"
            value={howTo}
            onChange={(e) => setHowTo(e.target.value)}
            className={FIELD_CLASS}
          />
        </Field>

        <Field label="Pista (how_to_extended)">
          <textarea
            value={howToExtended}
            onChange={(e) => setHowToExtended(e.target.value)}
            rows={3}
            className={`${FIELD_CLASS} resize-y`}
          />
        </Field>

        <div className="flex flex-col gap-1">
          <span className={LABEL_CLASS}>Artistas</span>
          <ArtistMultiSelect
            artists={artists}
            selectedIds={artistIds}
            onChange={setArtistIds}
          />
        </div>

        <Field label="Copias">
          <input
            type="number"
            min={1}
            value={copies}
            onChange={(e) => {
              setCopies(e.target.value);
              invalidateCodes();
            }}
            className={FIELD_CLASS}
          />
        </Field>

        <div className="flex flex-col gap-2">
          <label className="inline-flex items-center gap-2 text-sm text-white/80 cursor-pointer">
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
              className="size-4 rounded accent-amber-300 cursor-pointer"
            />
            Múltiple? <span className="text-white/40 text-xs">(allow_multiple_users)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-white/80 cursor-pointer">
            <input
              type="checkbox"
              checked={forLoukou}
              onChange={(e) => setForLoukou(e.target.checked)}
              className="size-4 rounded accent-amber-300 cursor-pointer"
            />
            Restringido? <span className="text-white/40 text-xs">(for_loukou)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-white/80 cursor-pointer">
            <input
              type="checkbox"
              checked={isNumberless}
              onChange={(e) => setIsNumberless(e.target.checked)}
              className="size-4 rounded accent-amber-300 cursor-pointer"
            />
            Sin número? <span className="text-white/40 text-xs">(is_numberless)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-white/80 cursor-pointer">
            <input
              type="checkbox"
              checked={hideTilRegistered}
              onChange={(e) => setHideTilRegistered(e.target.checked)}
              className="size-4 rounded accent-amber-300 cursor-pointer"
            />
            Oculto? <span className="text-white/40 text-xs">(hide_til_registered)</span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="mt-2 w-full px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white font-semibold shadow transition-colors cursor-pointer"
        >
          {isGenerating ? "Generando…" : "Generar"}
        </button>

        {generateError && (
          <p className="text-red-400 text-sm whitespace-pre-line">
            {generateError}
          </p>
        )}
      </div>

      {/* ── COLUMNA DERECHA: CÓDIGOS GENERADOS ───────────────────────── */}
      <div className="rounded-xl border border-white/15 bg-black/30 p-5 flex flex-col gap-4">
        <h2 className="text-lg font-bold text-white">Códigos por copia</h2>

        {!codes && (
          <p className="text-white/50 text-sm">
            Pulsa <span className="text-white/80">Generar</span> en la columna izquierda
            para obtener un código aleatorio por cada copia (
            {Number(copies) || "—"} en total).
          </p>
        )}

        {codes && codes.length > 0 && (
          <>
            <p className="text-xs text-white/50">
              Los códigos son sugerencias aleatorias; puedes editarlos antes
              de crear el cromo. La cuadrícula se actualiza al instante.
            </p>

            <div className="rounded-lg border border-white/10 overflow-hidden">
              <table className="w-full text-sm text-white">
                <thead className="bg-white/10 text-white/60 uppercase text-xs">
                  <tr>
                    <th className="px-3 py-2 text-left">Copia</th>
                    <th className="px-3 py-2 text-left">Code</th>
                    <th className="px-3 py-2 text-center">Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {codes.map((codeStr, i) => {
                    const parsed = parseCode(codeStr);
                    const invalid = parsed === null;
                    return (
                      <tr key={i} className="hover:bg-white/5">
                        <td className="px-3 py-1.5 tabular-nums w-14">#{i + 1}</td>
                        <td className="px-3 py-1.5">
                          <input
                            type="number"
                            min={SMALLINT_MIN}
                            max={SMALLINT_MAX}
                            step={1}
                            value={codeStr}
                            onChange={(e) => updateCode(i, e.target.value)}
                            aria-invalid={invalid}
                            className={`w-full px-2 py-1 rounded bg-white/5 border text-right font-mono text-sm focus:outline-none transition-colors ${
                              invalid
                                ? "border-red-500/60 text-red-300 focus:border-red-400"
                                : "border-white/15 text-white focus:border-amber-300"
                            }`}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="flex justify-center">
                            {/* Si el code es inválido, mostramos el grid con
                                code=0 (todos los anillos vacíos) como
                                placeholder visual. */}
                            <CodeGridPreview code={parsed ?? 0} cellSize={3} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={handleCreate}
              disabled={isCreating || !codesValid || media.blockingErrors.length > 0}
              className="mt-2 w-full px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-700 disabled:cursor-not-allowed text-zinc-900 font-bold shadow transition-colors cursor-pointer"
            >
              {isCreating ? (media.uploadLabel ?? "Creando…") : "Crear Cromo"}
            </button>

            {media.blockingErrors.length > 0 && (
              <p className="text-amber-300 text-xs whitespace-pre-line">
                {media.blockingErrors.join("\n")}
              </p>
            )}

            {!codesValid && (
              <p className="text-amber-300 text-xs">
                Hay códigos inválidos: deben ser enteros en [{SMALLINT_MIN}, {SMALLINT_MAX}].
              </p>
            )}
            {createError && (
              <p className="text-red-400 text-sm whitespace-pre-line">
                {createError}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
