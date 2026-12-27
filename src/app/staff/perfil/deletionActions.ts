"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { STORAGE_BUCKET } from "@/lib/supabase/storage";
import { getBunnyConfig } from "@/lib/bunny/config";
import { deleteVideo } from "@/lib/bunny/api";
import { requireStaffActionClient, requireSuperuserActionClient } from "../lib/actionAuth";

export type DeletionActionResult = { ok: true } | { ok: false; error: string };

const PERFIL_PATH = "/staff/perfil";
const UNIQUE_VIOLATION = "23505";
const REMOVE_BATCH = 100;

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

async function isTargetSuperuser(admin: AdminClient, userId: string): Promise<boolean | null> {
  const { data, error } = await admin
    .from("credentials")
    .select("is_superuser")
    .eq("user_id", userId)
    .maybeSingle<{ is_superuser: boolean }>();
  return error || !data ? null : data.is_superuser;
}

// Para quien lo pide en persona o por correo, incluidas las cuentas
// desactivadas, que no pueden entrar a pedirlo ellas mismas.
export async function registerDeletionRequestAction(
  userId: string,
): Promise<DeletionActionResult> {
  const auth = await requireStaffActionClient();
  if (!auth.ok) return auth;

  const admin = createSupabaseAdminClient();
  const targetIsSuperuser = await isTargetSuperuser(admin, userId);
  if (targetIsSuperuser === null) return { ok: false, error: "No se encontró la cuenta." };
  if (targetIsSuperuser) {
    return { ok: false, error: "No se puede borrar a un superusuario." };
  }

  const { error } = await admin
    .from("deletion_request")
    .insert({ user_id: userId, channel: "STAFF" });
  if (error) {
    return {
      ok: false,
      error:
        error.code === UNIQUE_VIOLATION
          ? "Esta cuenta ya tiene una solicitud pendiente."
          : error.message,
    };
  }

  revalidatePath(PERFIL_PATH);
  return { ok: true };
}

// Borrado definitivo, siempre lanzado a mano por un superuser.
//
// Los ficheros van antes que la base de datos a propósito: si algo falla a
// medias, las filas siguen ahí para localizarlos y se puede reintentar. Al
// revés quedarían fotos personales huérfanas.
export async function executeDeletionAction(
  requestId: number,
  typedUsername: string,
): Promise<DeletionActionResult> {
  const auth = await requireSuperuserActionClient();
  if (!auth.ok) return auth;

  const admin = createSupabaseAdminClient();

  const { data: request } = await admin
    .from("deletion_request")
    .select("user_id, completed_at")
    .eq("id", requestId)
    .maybeSingle<{ user_id: string | null; completed_at: string | null }>();
  if (!request?.user_id || request.completed_at) {
    return { ok: false, error: "La solicitud ya no está pendiente." };
  }
  const userId = request.user_id;

  const targetIsSuperuser = await isTargetSuperuser(admin, userId);
  if (targetIsSuperuser !== false) {
    return { ok: false, error: "No se puede borrar a un superusuario." };
  }

  const { data: profile } = await admin
    .from("profile")
    .select("username")
    .eq("id", userId)
    .maybeSingle<{ username: string }>();
  if (!profile || profile.username !== typedUsername.trim()) {
    return { ok: false, error: "El nombre de usuario no coincide." };
  }

  const { data: files, error: filesErr } = await admin.rpc("get_account_files", {
    p_user: userId,
    p_bucket: STORAGE_BUCKET,
  });
  if (filesErr || !files) {
    return { ok: false, error: "No se pudieron localizar los ficheros. No se ha borrado nada." };
  }
  const refs = files as { kind: "storage" | "bunny"; ref: string }[];
  const paths = refs.filter((f) => f.kind === "storage").map((f) => f.ref);
  const videos = refs.filter((f) => f.kind === "bunny").map((f) => f.ref);

  try {
    // Primero la configuración: si falta, no se ha tocado nada todavía.
    const bunny = videos.length > 0 ? getBunnyConfig() : null;

    for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
      const { error } = await admin.storage
        .from(STORAGE_BUCKET)
        .remove(paths.slice(i, i + REMOVE_BATCH));
      if (error) throw new Error(error.message);
    }
    if (bunny) {
      for (const guid of videos) await deleteVideo(bunny, guid);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `Falló el borrado de ficheros y la cuenta sigue existiendo. Vuelve a intentarlo. (${reason})`,
    };
  }

  const { error: releaseErr } = await admin.rpc("release_storage_ownership", { p_user: userId });
  if (releaseErr) {
    return {
      ok: false,
      error: `Ficheros borrados, pero la cuenta sigue existiendo. Vuelve a intentarlo. (${releaseErr.message})`,
    };
  }

  // Las cascadas borran el resto y el trigger cierra la solicitud.
  const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);
  if (deleteErr) {
    return {
      ok: false,
      error: `Ficheros borrados, pero la cuenta sigue existiendo. Vuelve a intentarlo. (${deleteErr.message})`,
    };
  }

  revalidatePath(PERFIL_PATH);
  return { ok: true };
}
