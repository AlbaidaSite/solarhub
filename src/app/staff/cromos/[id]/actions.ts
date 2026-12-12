"use server";

import { revalidatePath } from "next/cache";
import { requireStaffActionClient } from "../../lib/actionAuth";
import { getFile, getString } from "../../lib/formData";
import { parseCromoFields } from "../../lib/cromoSchema";
import {
  buildSingleCromoImagePath,
  uploadCromoWebp,
} from "../../lib/cromoStorage";
import { isRpcFailure, isRpcSuccessVoid } from "@/lib/supabase/rpcResult";
import { tryGetBunnyCromosConfig } from "@/lib/bunny/config";
import { parseCromoVideoFields } from "../../lib/cromoVideoSchema";
import {
  CROMO_VIDEOS_UNAVAILABLE,
  discardUnusedCromoVideos,
  verifyCromoVideos,
  type CromoSide,
} from "../../lib/cromoVideos";

export type UpdateCromoResult = { ok: true } | { ok: false; error: string };

interface CurrentVideos {
  front_bunny_video_id: string | null;
  back_bunny_video_id: string | null;
}

// Toda la cadena update labels → update cromo → reset cromo_artist →
// purge+upsert unique_cromo vive ahora dentro de la RPC `update_cromo_full`,
// que envuelve esos 6 ops en una sola transacción. La TS solo gestiona
// subida opcional de imágenes y resuelve las rutas finales que se mandan al
// SQL (las nuevas si se subieron, las actuales si no).
//
// Animación: el navegador manda los GUID finales de las dos caras (los ya
// guardados o los recién subidos) o animated = false. Tras la RPC, si
// cambian, se guardan las dos columnas con un UPDATE aparte; después se
// borran en Bunny los vídeos que el cromo ha dejado de usar. Si algo falla
// antes, se borran los recién subidos.
export async function updateCromoAction(
  cromoId: number,
  labelsId: number,
  formData: FormData,
): Promise<UpdateCromoResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;
  const { supabase } = auth;

  const parsed = parseCromoFields(formData);
  const video = parseCromoVideoFields(formData);

  const { data: current, error: currentError } = await supabase
    .from("cromo")
    .select("front_bunny_video_id, back_bunny_video_id")
    .eq("id", cromoId)
    .maybeSingle<CurrentVideos>();

  const currentIds = [current?.front_bunny_video_id, current?.back_bunny_video_id]
    .filter((id): id is string => !!id)
    .map((id) => id.toLowerCase());
  const incomingIds = video.ok
    ? video.data.animated ? [video.data.frontId, video.data.backId] : []
    : video.receivedIds;
  const newIds = incomingIds.filter((id) => !currentIds.includes(id));

  const animated = video.ok && video.data.animated;
  const videoCfg =
    animated || newIds.length > 0 || currentIds.length > 0 ? tryGetBunnyCromosConfig() : null;
  const discardNewVideos = () =>
    videoCfg ? discardUnusedCromoVideos(supabase, videoCfg, newIds) : Promise.resolve();

  const errors: string[] = parsed.ok ? [] : [...parsed.errors];
  if (!video.ok) errors.push(...video.errors);
  if (currentError) errors.push(currentError.message);
  else if (!current) errors.push("No se ha encontrado el cromo.");
  if (animated && !videoCfg) errors.push(CROMO_VIDEOS_UNAVAILABLE);

  if (!parsed.ok || !video.ok || !current || errors.length > 0) {
    await discardNewVideos();
    return { ok: false, error: errors.join("\n") };
  }
  const fields = parsed.data;
  const animation = video.data;

  if (animation.animated && videoCfg && newIds.length > 0) {
    const sides: Array<{ side: CromoSide; id: string }> = [
      { side: "front", id: animation.frontId },
      { side: "back", id: animation.backId },
    ];
    const videoErrors = await verifyCromoVideos(
      videoCfg,
      sides.filter((s) => newIds.includes(s.id)),
    );
    if (videoErrors.length > 0) {
      await discardNewVideos();
      return { ok: false, error: videoErrors.join("\n") };
    }
  }

  let frontPath = getString(formData, "currentFrontPath");
  let backPath = getString(formData, "currentBackPath");

  const frontFile = getFile(formData, "frontImage");
  const backFile = getFile(formData, "backImage");

  if (frontFile) {
    const newPath = buildSingleCromoImagePath(fields.name, "front");
    const up = await uploadCromoWebp(supabase, newPath, frontFile);
    if (!up.ok) {
      await discardNewVideos();
      return { ok: false, error: `Error subiendo frente: ${up.error}` };
    }
    frontPath = newPath;
  }

  if (backFile) {
    const newPath = buildSingleCromoImagePath(fields.name, "back");
    const up = await uploadCromoWebp(supabase, newPath, backFile);
    if (!up.ok) {
      await discardNewVideos();
      return { ok: false, error: `Error subiendo dorso: ${up.error}` };
    }
    backPath = newPath;
  }

  const { data, error } = await supabase.rpc("update_cromo_full", {
    p_cromo_id: cromoId,
    p_labels_id: labelsId,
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
    p_front_img: frontPath,
    p_back_img: backPath,
    p_artist_ids: fields.artistIds,
    p_codes: fields.codes,
  });

  const rpcError = error
    ? error.message
    : isRpcFailure(data)
      ? data.error
      : !isRpcSuccessVoid(data)
        ? "Respuesta inesperada al actualizar cromo."
        : null;
  if (rpcError) {
    await discardNewVideos();
    return { ok: false, error: rpcError };
  }

  revalidatePath("/staff/cromos");
  revalidatePath(`/staff/cromos/${cromoId}`);

  // ── Vídeos ────────────────────────────────────────────────────────────────
  const nextFront = animation.animated ? animation.frontId : null;
  const nextBack = animation.animated ? animation.backId : null;
  const currentFront = current.front_bunny_video_id?.toLowerCase() ?? null;
  const currentBack = current.back_bunny_video_id?.toLowerCase() ?? null;
  if (nextFront === currentFront && nextBack === currentBack) return { ok: true };

  // Las dos columnas a la vez: el CHECK cromo_bunny_videos_pair exige las
  // dos o ninguna.
  const { error: videoError } = await supabase
    .from("cromo")
    .update({ front_bunny_video_id: nextFront, back_bunny_video_id: nextBack })
    .eq("id", cromoId);
  if (videoError) {
    console.error(`cromo ${cromoId}: no se han podido guardar los vídeos:`, videoError);
    await discardNewVideos();
    return {
      ok: false,
      error: animation.animated
        ? "Los datos se han guardado, pero la animación no: vuelve a guardar con los vídeos."
        : "Los datos se han guardado, pero no se ha podido quitar la animación. Vuelve a guardar.",
    };
  }

  // Los que este cromo ya no usa (sustituidos o quitados).
  const replaced = currentIds.filter((id) => id !== nextFront && id !== nextBack);
  if (replaced.length > 0) {
    if (videoCfg) await discardUnusedCromoVideos(supabase, videoCfg, replaced);
    else console.error(`Sin configuración de Bunny de cromos: quedan en Bunny ${replaced.join(", ")}`);
  }
  return { ok: true };
}
