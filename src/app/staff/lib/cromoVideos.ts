import "server-only";

// Operaciones de servidor sobre los vídeos de los cromos animados en la
// biblioteca de cromos de Bunny Stream. Las usan las actions de alta,
// edición y borrado de cromos y las de subida (video-actions.ts).
//
// Los borrados en Bunny nunca hacen fallar la operación del usuario: si
// fallan se registran y los recoge `pnpm bunny:cleanup`.

import { deleteVideo, getVideo, type BunnyApiConfig } from "@/lib/bunny/api";
import { DURATION_TOLERANCE_S } from "@/lib/bunny/constants";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_CROMO_VIDEO_DURATION_S } from "./cromoVideoValidation";
import { isUuid } from "./cromoVideoSchema";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type CromoSide = "front" | "back";

const SIDE_LABEL: Record<CromoSide, string> = {
  front: "frontal",
  back: "del dorso",
};

export const CROMO_VIDEOS_UNAVAILABLE =
  "La animación no está disponible: faltan las variables BUNNY_CROMOS_* del servidor.";

/**
 * Comprueba en Bunny que cada vídeo existe, que la subida no ha fallado y,
 * si Bunny ya conoce la duración, que no pasa del máximo. Devuelve los
 * errores en español (vacío si todo va bien).
 */
export async function verifyCromoVideos(
  cfg: BunnyApiConfig,
  entries: Array<{ side: CromoSide; id: string }>,
): Promise<string[]> {
  const errors: string[] = [];
  for (const { side, id } of entries) {
    const label = SIDE_LABEL[side];
    try {
      const video = await getVideo(cfg, id);
      if (!video) {
        errors.push(`El vídeo ${label} no está en Bunny. Vuelve a subirlo.`);
        continue;
      }
      // 5 Error, 6 UploadFailed (enum del objeto Video).
      if (video.status === 5 || video.status === 6) {
        errors.push(`Bunny no ha podido procesar el vídeo ${label}. Vuelve a subirlo.`);
        continue;
      }
      if (video.length > MAX_CROMO_VIDEO_DURATION_S + DURATION_TOLERANCE_S) {
        errors.push(`El vídeo ${label} dura más de ${MAX_CROMO_VIDEO_DURATION_S} s.`);
      }
    } catch (err) {
      console.error(`getVideo (cromo, ${side}) ${id}:`, err);
      errors.push(`No se ha podido comprobar el vídeo ${label} en Bunny. Inténtalo más tarde.`);
    }
  }
  return errors;
}

/** Borra en Bunny sin propagar errores (solo los registra). */
export async function deleteCromoVideosQuietly(
  cfg: BunnyApiConfig,
  guids: string[],
): Promise<void> {
  for (const guid of new Set(guids.filter(isUuid))) {
    try {
      await deleteVideo(cfg, guid);
    } catch (err) {
      console.error(`No se ha podido borrar el vídeo de cromo ${guid} en Bunny:`, err);
    }
  }
}

/**
 * Descarta vídeos que ningún cromo usa: subidas que no han llegado a
 * guardarse o vídeos sustituidos. Antes de borrar comprueba en la BD que
 * no estén referenciados, para que un GUID equivocado (doble envío, un
 * formulario viejo) nunca se lleve por delante el vídeo de otro cromo. Si
 * esa consulta falla no borra nada.
 */
export async function discardUnusedCromoVideos(
  supabase: Client,
  cfg: BunnyApiConfig,
  guids: string[],
): Promise<void> {
  const candidates = [...new Set(guids.filter(isUuid).map((g) => g.toLowerCase()))];
  if (candidates.length === 0) return;

  const list = candidates.join(",");
  const { data, error } = await supabase
    .from("cromo")
    .select("front_bunny_video_id, back_bunny_video_id")
    .or(`front_bunny_video_id.in.(${list}),back_bunny_video_id.in.(${list})`)
    .returns<Array<{ front_bunny_video_id: string | null; back_bunny_video_id: string | null }>>();
  if (error) {
    console.error("No se han podido comprobar los vídeos de cromo antes de borrarlos:", error);
    return;
  }

  const used = new Set<string>();
  for (const row of data ?? []) {
    if (row.front_bunny_video_id) used.add(row.front_bunny_video_id.toLowerCase());
    if (row.back_bunny_video_id) used.add(row.back_bunny_video_id.toLowerCase());
  }
  await deleteCromoVideosQuietly(
    cfg,
    candidates.filter((g) => !used.has(g)),
  );
}
