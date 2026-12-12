"use server";

import { revalidatePath } from "next/cache";
import { requireStaffActionClient } from "../lib/actionAuth";
import { tryGetBunnyCromosConfig } from "@/lib/bunny/config";
import { deleteCromoVideosQuietly } from "../lib/cromoVideos";

export type DeleteCromoResult = { ok: true } | { ok: false; error: string };

export async function deleteCromoAction(id: number): Promise<DeleteCromoResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;

  // Los vídeos de un cromo animado se leen antes de borrar la fila. Si esta
  // lectura falla se borra igual: los vídeos que queden los recoge
  // `pnpm bunny:cleanup`.
  const { data: videos } = await auth.supabase
    .from("cromo")
    .select("front_bunny_video_id, back_bunny_video_id")
    .eq("id", id)
    .maybeSingle<{ front_bunny_video_id: string | null; back_bunny_video_id: string | null }>();

  const { error } = await auth.supabase.from("cromo").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  // Primero la BD (lo autoritativo); después Bunny, sin hacer fallar el borrado.
  const guids = [videos?.front_bunny_video_id, videos?.back_bunny_video_id].filter(
    (g): g is string => !!g,
  );
  if (guids.length > 0) {
    const cfg = tryGetBunnyCromosConfig();
    if (cfg) await deleteCromoVideosQuietly(cfg, guids);
    else console.error(`Sin configuración de Bunny de cromos: quedan en Bunny ${guids.join(", ")}`);
  }

  revalidatePath("/staff/cromos");
  return { ok: true };
}
