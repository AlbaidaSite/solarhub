"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { requireUserActionClient } from "@/lib/supabase/actionAuth";
import { notifyStaffByEmail } from "@/lib/email/notifyStaff";
import { DELETION_DAYS } from "@/lib/accountDeletion";

export type DeletionRequestResult = { ok: true } | { ok: false; error: string };

const EDIT_PATH = "/perfil/editar";
const UNIQUE_VIOLATION = "23505";

// Solo registra la solicitud y avisa al staff: no borra ni desactiva nada.
// El id sale siempre de la sesión, nunca del cliente.
export async function requestDeletionAction(): Promise<DeletionRequestResult> {
  const auth = await requireUserActionClient();
  if (!auth.ok) return auth;

  const { data: isSuperuser } = await auth.supabase.rpc("is_superuser");
  if (isSuperuser) {
    return { ok: false, error: "Antes hay que retirarte el rol de superusuario desde Supabase." };
  }

  const { error } = await createSupabaseAdminClient()
    .from("deletion_request")
    .insert({ user_id: auth.userId, channel: "APP" });
  // Ya había una pendiente (doble clic, otra pestaña): se da por buena.
  if (error && error.code !== UNIQUE_VIOLATION) {
    console.error("Error creating deletion request:", error.message);
    return { ok: false, error: "No se pudo enviar la solicitud. Inténtalo de nuevo." };
  }

  if (!error) {
    await notifyStaffByEmail(
      "SolarHub: nueva solicitud de borrado de datos",
      `Un usuario ha pedido que se borren sus datos. Hay ${DELETION_DAYS} días para tramitarlo. ` +
        "Los detalles están en el panel de staff, sección Perfil.",
    );
  }

  revalidatePath(EDIT_PATH);
  return { ok: true };
}

export async function cancelDeletionAction(): Promise<DeletionRequestResult> {
  const auth = await requireUserActionClient();
  if (!auth.ok) return auth;

  const { error } = await createSupabaseAdminClient()
    .from("deletion_request")
    .delete()
    .eq("user_id", auth.userId)
    .is("completed_at", null);
  if (error) {
    console.error("Error cancelling deletion request:", error.message);
    return { ok: false, error: "No se pudo cancelar la solicitud. Inténtalo de nuevo." };
  }

  revalidatePath(EDIT_PATH);
  return { ok: true };
}
