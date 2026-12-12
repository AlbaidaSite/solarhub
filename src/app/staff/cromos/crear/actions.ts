"use server";

import { revalidatePath } from "next/cache";
import { requireStaffActionClient } from "../../lib/actionAuth";
import { getFile } from "../../lib/formData";
import { parseCromoFields } from "../../lib/cromoSchema";
import {
  buildCromoImagePaths,
  safeRemoveFromBucket,
  uploadCromoWebp,
} from "../../lib/cromoStorage";
import {
  SMALLINT_RANGE,
  pickUniqueCodes,
} from "../../lib/codeGeneration";
import {
  isNumber,
  isRpcFailure,
  isRpcSuccessWith,
} from "@/lib/supabase/rpcResult";
import { tryGetBunnyCromosConfig } from "@/lib/bunny/config";
import { parseCromoVideoFields } from "../../lib/cromoVideoSchema";
import {
  CROMO_VIDEOS_UNAVAILABLE,
  discardUnusedCromoVideos,
  verifyCromoVideos,
} from "../../lib/cromoVideos";

// ─────────────────────────────────────────────────────────────────────────────
// generateCodesAction (sin cambios estructurales: pura lógica TS)
// ─────────────────────────────────────────────────────────────────────────────

export type GenerateCodesResult =
  | { ok: true; codes: number[] }
  | { ok: false; error: string };

export async function generateCodesAction(
  categoryId: number,
  copies: number,
): Promise<GenerateCodesResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;
  const { supabase } = auth;

  const errors: string[] = [];
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    errors.push("Categoría inválida.");
  }
  if (!Number.isInteger(copies) || copies <= 0) {
    errors.push("Copias debe ser un entero positivo.");
  } else if (copies > 1000) {
    errors.push("Máximo 1000 copias por cromo.");
  }
  if (errors.length > 0) return { ok: false, error: errors.join("\n") };

  const { data: existing, error: existErr } = await supabase
    .from("unique_cromo")
    .select("code, cromo:cromo_id!inner(category_id)")
    .eq("cromo.category_id", categoryId);
  if (existErr) return { ok: false, error: existErr.message };

  const { data: reserved, error: resErr } = await supabase
    .from("unique_reserved_code")
    .select("code");
  if (resErr) return { ok: false, error: resErr.message };

  const used = new Set<number>();
  for (const row of existing ?? []) {
    if (typeof row.code === "number") used.add(row.code);
  }
  for (const row of reserved ?? []) {
    if (typeof row.code === "number") used.add(row.code);
  }

  const free = SMALLINT_RANGE - used.size;
  if (copies > free) {
    return {
      ok: false,
      error: `No hay suficientes codes libres en esta categoría (${free} disponibles).`,
    };
  }

  const codes = pickUniqueCodes(used, copies);
  return { ok: true, codes };
}

// ─────────────────────────────────────────────────────────────────────────────
// createCromoAction — TS solo valida y sube imágenes; los 4 inserts viven
// dentro de la RPC `create_cromo_full` en una sola transacción.
//
// Cromo animado: el navegador ya ha subido los dos vídeos a Bunny y manda
// sus GUID. Se comprueban en Bunny antes de nada y se guardan con un UPDATE
// aparte justo después de la RPC (que no cambia). Si el alta no llega a
// guardarse, los vídeos se borran de Bunny.
// ─────────────────────────────────────────────────────────────────────────────

// Sin export: un fichero "use server" solo puede exportar funciones async.
const CREATED_WITHOUT_ANIMATION =
  "El cromo se ha creado, pero sin animación: añádela desde la edición.";

export type CreateCromoResult =
  // warning: el cromo existe, pero algo opcional (la animación) no se ha
  // guardado. Es ok: true para que el formulario no lo cree dos veces.
  | { ok: true; cromoId: number; warning?: string }
  | { ok: false; error: string };

export async function createCromoAction(
  formData: FormData,
): Promise<CreateCromoResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;
  const { supabase } = auth;

  // Unificamos validación de campos + validación de ficheros en una sola
  // lista de errores. Tras el guard, TS estrecha frontImage/backImage a
  // File (no-nullable) sin necesidad de assertions.
  const parsed = parseCromoFields(formData);
  const frontImage = getFile(formData, "frontImage");
  const backImage = getFile(formData, "backImage");
  const video = parseCromoVideoFields(formData);

  // Vídeos subidos para este alta: si no llega a guardarse, sobran.
  const videoIds = video.ok
    ? video.data.animated ? [video.data.frontId, video.data.backId] : []
    : video.receivedIds;
  const videoCfg = videoIds.length > 0 ? tryGetBunnyCromosConfig() : null;
  const discardVideos = () =>
    videoCfg ? discardUnusedCromoVideos(supabase, videoCfg, videoIds) : Promise.resolve();

  const validationErrors: string[] = parsed.ok ? [] : [...parsed.errors];
  if (!frontImage) validationErrors.push("Falta la imagen frontal.");
  if (!backImage) validationErrors.push("Falta la imagen del dorso.");
  if (!video.ok) validationErrors.push(...video.errors);
  else if (video.data.animated && !videoCfg) validationErrors.push(CROMO_VIDEOS_UNAVAILABLE);

  if (!parsed.ok || !frontImage || !backImage || !video.ok || validationErrors.length > 0) {
    await discardVideos();
    return { ok: false, error: validationErrors.join("\n") };
  }
  const fields = parsed.data;
  const animation = video.data;

  if (animation.animated && videoCfg) {
    const videoErrors = await verifyCromoVideos(videoCfg, [
      { side: "front", id: animation.frontId },
      { side: "back", id: animation.backId },
    ]);
    if (videoErrors.length > 0) {
      await discardVideos();
      return { ok: false, error: videoErrors.join("\n") };
    }
  }

  // Subida de imágenes a Storage. Si falla la segunda, limpiamos la primera.
  const paths = buildCromoImagePaths(fields.name);

  const upFront = await uploadCromoWebp(supabase, paths.front, frontImage);
  if (!upFront.ok) {
    await discardVideos();
    return { ok: false, error: `Error subiendo frente: ${upFront.error}` };
  }

  const upBack = await uploadCromoWebp(supabase, paths.back, backImage);
  if (!upBack.ok) {
    await safeRemoveFromBucket([paths.front]);
    await discardVideos();
    return { ok: false, error: `Error subiendo dorso: ${upBack.error}` };
  }

  // Single round-trip: todos los inserts en una transacción Postgres.
  const { data, error } = await supabase.rpc("create_cromo_full", {
    p_name: fields.name,
    p_description: fields.description,
    p_number: fields.number,
    p_variant: fields.variant,
    p_category_id: fields.categoryId,
    p_rarity_id: fields.rarityId,
    p_how_to: fields.howTo,
    p_how_to_extended: fields.howToExtended,
    p_copies: fields.copies,
    p_allow_multiple: fields.allowMultiple,
    p_for_loukou: fields.forLoukou,
    p_is_numberless: fields.isNumberless,
    p_hide_til_registered: fields.hideTilRegistered,
    p_front_img: paths.front,
    p_back_img: paths.back,
    p_artist_ids: fields.artistIds,
    p_codes: fields.codes,
  });

  if (error) {
    await safeRemoveFromBucket([paths.front, paths.back]);
    await discardVideos();
    return { ok: false, error: error.message };
  }

  if (isRpcFailure(data)) {
    await safeRemoveFromBucket([paths.front, paths.back]);
    await discardVideos();
    return { ok: false, error: data.error };
  }

  if (!isRpcSuccessWith(data, "cromo_id", isNumber)) {
    await safeRemoveFromBucket([paths.front, paths.back]);
    await discardVideos();
    return { ok: false, error: "Respuesta inesperada al crear cromo." };
  }

  const cromoId = data.cromo_id;
  let warning: string | undefined;

  if (animation.animated) {
    // Las dos columnas a la vez: el CHECK cromo_bunny_videos_pair exige
    // las dos o ninguna.
    const { error: videoError } = await supabase
      .from("cromo")
      .update({
        front_bunny_video_id: animation.frontId,
        back_bunny_video_id: animation.backId,
      })
      .eq("id", cromoId);
    if (videoError) {
      console.error(`cromo ${cromoId}: no se han podido guardar los vídeos:`, videoError);
      await discardVideos();
      warning = CREATED_WITHOUT_ANIMATION;
    }
  }

  revalidatePath("/staff/cromos");
  return warning ? { ok: true, cromoId, warning } : { ok: true, cromoId };
}
