"use server";

// Subida de los vídeos de los cromos animados a la biblioteca de cromos de
// Bunny Stream. Igual que en los pins, los bytes nunca pasan por aquí: el
// navegador los sube directo a Bunny por TUS con la firma que devuelve
// prepareCromoVideoUploadsAction. Los GUID se guardan en el cromo después,
// con la action de alta o de edición.

import { requireStaffActionClient } from "../lib/actionAuth";
import { createVideo } from "@/lib/bunny/api";
import { tryGetBunnyCromosConfig } from "@/lib/bunny/config";
import { TUS_SIGNATURE_TTL_S } from "@/lib/bunny/constants";
import { signTusUpload } from "@/lib/bunny/signing";
import {
  CROMO_VIDEOS_UNAVAILABLE,
  deleteCromoVideosQuietly,
  discardUnusedCromoVideos,
  type CromoSide,
} from "../lib/cromoVideos";
import { isUuid } from "../lib/cromoVideoSchema";

type Failure = { ok: false; error: string };

export interface CromoVideoUpload {
  side: CromoSide;
  videoId: string;
  libraryId: string;
  title: string;
  expires: number;
  signature: string;
}

export type PrepareCromoVideoUploadsResult =
  | { ok: true; uploads: CromoVideoUpload[] }
  | Failure;

function isSide(value: unknown): value is CromoSide {
  return value === "front" || value === "back";
}

export async function prepareCromoVideoUploadsAction(
  sides: CromoSide[],
): Promise<PrepareCromoVideoUploadsResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;

  if (!Array.isArray(sides) || sides.length === 0 || !sides.every(isSide)) {
    return { ok: false, error: "Caras de vídeo no válidas." };
  }
  const unique = [...new Set(sides)];
  if (unique.length !== sides.length) {
    return { ok: false, error: "Caras de vídeo no válidas." };
  }

  const cfg = tryGetBunnyCromosConfig();
  if (!cfg) return { ok: false, error: CROMO_VIDEOS_UNAVAILABLE };

  const expires = Math.floor(Date.now() / 1000) + TUS_SIGNATURE_TTL_S;
  const uploads: CromoVideoUpload[] = [];
  for (const side of unique) {
    const title = `cromo-${side}-${Date.now()}`;
    try {
      const { guid } = await createVideo(cfg, title);
      uploads.push({
        side,
        videoId: guid,
        libraryId: cfg.libraryId,
        title,
        expires,
        signature: signTusUpload({
          libraryId: cfg.libraryId,
          apiKey: cfg.apiKey,
          expires,
          videoId: guid,
        }),
      });
    } catch (err) {
      console.error(`createVideo (cromo, ${side}):`, err);
      // No dejar a medias: lo ya creado no lo va a usar nadie.
      await deleteCromoVideosQuietly(cfg, uploads.map((u) => u.videoId));
      return { ok: false, error: "No se ha podido preparar la subida del vídeo." };
    }
  }

  return { ok: true, uploads };
}

export type DiscardCromoVideosResult = { ok: true } | Failure;

/**
 * Borra vídeos recién creados cuando la subida falla o se abandona. Solo
 * los que ningún cromo usa; un 404 cuenta como borrado.
 */
export async function discardCromoVideosAction(
  guids: string[],
): Promise<DiscardCromoVideosResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;

  if (!Array.isArray(guids) || guids.length > 4 || !guids.every(isUuid)) {
    return { ok: false, error: "Identificadores de vídeo no válidos." };
  }
  const cfg = tryGetBunnyCromosConfig();
  if (!cfg) return { ok: false, error: CROMO_VIDEOS_UNAVAILABLE };

  await discardUnusedCromoVideos(auth.supabase, cfg, guids);
  return { ok: true };
}
