"use client";

// Imágenes y vídeos de un cromo en los formularios de alta y edición.
//
//   · Estático: los dos .webp de siempre.
//   · Animado: los dos .webp hacen de póster y cada cara lleva su MP4.
//     Cada vídeo se valida al elegirlo (cabecera, metadatos y proporción
//     frente al póster de su cara) y se vuelve a validar si cambia ese
//     póster. Al guardar, los vídeos nuevos se suben directos a Bunny por
//     TUS y la action recibe solo sus GUID.

import { useCallback, useEffect, useRef, useState } from "react";
import { getStorageUrl } from "@/lib/supabase/storage";
import { uploadToBunny } from "@/lib/bunny/tusUpload";
import { inspectMp4Header, MP4_HEADER_BYTES } from "../../lib/mp4Header";
import {
  CROMO_VIDEO_MESSAGES,
  validateCromoVideo,
  type CromoVideoError,
} from "../../lib/cromoVideoValidation";
import { readImageDimensions, readVideoMetadata } from "../../lib/mediaProbe";
import { discardCromoVideosAction, prepareCromoVideoUploadsAction } from "../video-actions";

export type CromoSide = "front" | "back";
export const CROMO_SIDES: readonly CromoSide[] = ["front", "back"];

export const SIDE_NAME: Record<CromoSide, string> = {
  front: "frontal",
  back: "del dorso",
};

export interface SideMedia {
  /** .webp nuevo (imagen en estático, póster en animado). */
  image: File | null;
  /** .mp4 nuevo (solo animado). */
  video: File | null;
  /** URL local del .mp4 para la vista previa. */
  previewUrl: string | null;
  checking: boolean;
  errors: CromoVideoError[];
}

export interface CurrentCromoMedia {
  frontImgPath: string;
  backImgPath: string;
  frontVideoId: string | null;
  backVideoId: string | null;
}

export type CromoVideoUploadOutcome =
  | { ok: true; frontId: string | null; backId: string | null }
  | { ok: false; error: string };

const EMPTY_SIDE: SideMedia = {
  image: null,
  video: null,
  previewUrl: null,
  checking: false,
  errors: [],
};

const PREPARE_ERROR = "No se ha podido preparar la subida del vídeo. Inténtalo de nuevo.";
const UPLOAD_ERROR = "No se ha podido subir el vídeo. Revisa la conexión y reinténtalo.";

async function readHeaderBytes(file: Blob): Promise<Uint8Array> {
  const slice = file.slice(0, MP4_HEADER_BYTES);
  if (typeof slice.arrayBuffer === "function") return new Uint8Array(await slice.arrayBuffer());
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => resolve(new Uint8Array());
    reader.readAsArrayBuffer(slice);
  });
}

export function useCromoMedia({
  initialAnimated = false,
  current,
}: { initialAnimated?: boolean; current?: CurrentCromoMedia } = {}) {
  const [animated, setAnimatedState] = useState(initialAnimated);
  const [sides, setSides] = useState<Record<CromoSide, SideMedia>>({
    front: EMPTY_SIDE,
    back: EMPTY_SIDE,
  });
  const [upload, setUpload] = useState<{ side: CromoSide; percent: number } | null>(null);

  // Una validación más nueva invalida la anterior de la misma cara.
  const tokens = useRef<Record<CromoSide, number>>({ front: 0, back: 0 });
  const previews = useRef<Record<CromoSide, string | null>>({ front: null, back: null });

  useEffect(() => {
    const urls = previews.current;
    return () => {
      for (const side of CROMO_SIDES) {
        const url = urls[side];
        if (url) URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Cerrar o recargar la pestaña a mitad cortaría la subida: se avisa.
  useEffect(() => {
    if (!upload) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [upload]);

  const patchSide = useCallback((side: CromoSide, patch: Partial<SideMedia>) => {
    setSides((prev) => ({ ...prev, [side]: { ...prev[side], ...patch } }));
  }, []);

  const currentFrontImg = current?.frontImgPath;
  const currentBackImg = current?.backImgPath;

  const validate = useCallback(
    async (side: CromoSide, video: File, image: File | null) => {
      const token = ++tokens.current[side];
      patchSide(side, { checking: true, errors: [] });

      const savedPoster = side === "front" ? currentFrontImg : currentBackImg;
      const posterSource = image ?? (savedPoster ? getStorageUrl(savedPoster) : null);

      const [bytes, metadata, poster] = await Promise.all([
        readHeaderBytes(video).catch(() => new Uint8Array()),
        readVideoMetadata(video),
        posterSource ? readImageDimensions(posterSource) : Promise.resolve(null),
      ]);
      if (tokens.current[side] !== token) return;
      patchSide(side, {
        checking: false,
        errors: validateCromoVideo(metadata, inspectMp4Header(bytes), poster),
      });
    },
    [patchSide, currentFrontImg, currentBackImg],
  );

  const clearVideo = (side: CromoSide) => {
    tokens.current[side]++;
    const url = previews.current[side];
    if (url) URL.revokeObjectURL(url);
    previews.current[side] = null;
    patchSide(side, { video: null, previewUrl: null, checking: false, errors: [] });
  };

  const setImage = (side: CromoSide, file: File | null) => {
    patchSide(side, { image: file });
    const video = sides[side].video;
    if (animated && video) void validate(side, video, file);
  };

  const setVideo = (side: CromoSide, file: File | null) => {
    if (!file) {
      clearVideo(side);
      return;
    }
    const old = previews.current[side];
    if (old) URL.revokeObjectURL(old);
    const previewUrl = URL.createObjectURL(file);
    previews.current[side] = previewUrl;
    patchSide(side, { video: file, previewUrl });
    void validate(side, file, sides[side].image);
  };

  const setAnimated = (next: boolean) => {
    setAnimatedState(next);
    // Los vídeos elegidos no se usan en estático: fuera, para no subirlos.
    if (!next) for (const side of CROMO_SIDES) clearVideo(side);
  };

  const savedVideoId = (side: CromoSide) =>
    (side === "front" ? current?.frontVideoId : current?.backVideoId) ?? null;

  // Lo que impide guardar, ya en español.
  const blockingErrors: string[] = [];
  if (animated) {
    for (const side of CROMO_SIDES) {
      const s = sides[side];
      if (s.checking) blockingErrors.push(`Comprobando el vídeo ${SIDE_NAME[side]}…`);
      for (const e of s.errors) {
        blockingErrors.push(`Vídeo ${SIDE_NAME[side]}: ${CROMO_VIDEO_MESSAGES[e]}`);
      }
      if (!s.video && !savedVideoId(side)) {
        blockingErrors.push(CROMO_VIDEO_MESSAGES[side === "front" ? "missing_front" : "missing_back"]);
      }
    }
  }

  const hasSavedVideos = !!current?.frontVideoId && !!current?.backVideoId;

  /**
   * Sube a Bunny los vídeos nuevos y devuelve los GUID finales de las dos
   * caras (los nuevos o los ya guardados). Si una subida falla, descarta
   * en Bunny lo creado para este intento.
   */
  const uploadVideos = async (): Promise<CromoVideoUploadOutcome> => {
    if (!animated) return { ok: true, frontId: null, backId: null };

    const ids: Record<CromoSide, string | null> = {
      front: savedVideoId("front"),
      back: savedVideoId("back"),
    };
    const pending = CROMO_SIDES.filter((side) => sides[side].video);
    if (pending.length === 0) return { ok: true, frontId: ids.front, backId: ids.back };

    let prepared;
    try {
      prepared = await prepareCromoVideoUploadsAction([...pending]);
    } catch (err) {
      console.error("prepareCromoVideoUploadsAction:", err);
      return { ok: false, error: PREPARE_ERROR };
    }
    if (!prepared.ok) return { ok: false, error: prepared.error };

    try {
      for (const auth of prepared.uploads) {
        const file = sides[auth.side].video;
        if (!file) continue;
        setUpload({ side: auth.side, percent: 0 });
        await uploadToBunny(file, auth, "video/mp4", (percent) =>
          setUpload({ side: auth.side, percent }),
        );
        ids[auth.side] = auth.videoId;
      }
    } catch (err) {
      console.error("Subida de vídeo de cromo:", err);
      await discardCromoVideosAction(prepared.uploads.map((u) => u.videoId)).catch(() => undefined);
      return { ok: false, error: UPLOAD_ERROR };
    } finally {
      setUpload(null);
    }
    return { ok: true, frontId: ids.front, backId: ids.back };
  };

  const uploadLabel = upload
    ? `Subiendo vídeo ${SIDE_NAME[upload.side]}… ${upload.percent} %`
    : null;

  return {
    animated,
    setAnimated,
    sides,
    setImage,
    setVideo,
    blockingErrors,
    /** Guardar ahora quitaría la animación de un cromo que la tenía. */
    removesAnimation: hasSavedVideos && !animated,
    hasSavedVideos,
    savedVideoId,
    uploadVideos,
    uploadLabel,
    isUploading: upload !== null,
  };
}

export type CromoMedia = ReturnType<typeof useCromoMedia>;

/** Campos de animación del FormData (ver lib/cromoVideoSchema.ts). */
export function appendCromoVideoFields(
  fd: FormData,
  animated: boolean,
  ids: { frontId: string | null; backId: string | null },
): void {
  fd.append("animated", animated ? "true" : "false");
  if (!animated) return;
  if (ids.frontId) fd.append("frontVideoId", ids.frontId);
  if (ids.backId) fd.append("backVideoId", ids.backId);
}
