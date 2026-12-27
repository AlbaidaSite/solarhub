import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deletionDeadline, formatDeletionDate } from "@/lib/accountDeletion";
import EditProfileView from "./components/EditProfileView";

export const metadata: Metadata = {
  title: "SolarHub - Editar perfil",
};

export default async function EditarPerfilPage() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: deletion }, { data: isSuperuser }] = await Promise.all([
    supabase.from("profile").select("username").eq("id", user.id).single(),
    supabase
      .from("deletion_request")
      .select("requested_at")
      .eq("user_id", user.id)
      .is("completed_at", null)
      .maybeSingle<{ requested_at: string }>(),
    supabase.rpc("is_superuser"),
  ]);

  return (
    <EditProfileView
      currentEmail={user.email ?? ""}
      currentUsername={profile?.username ?? ""}
      pendingDeletion={
        deletion && {
          requestedOn: formatDeletionDate(new Date(deletion.requested_at)),
          deadline: formatDeletionDate(deletionDeadline(deletion.requested_at)),
        }
      }
      isSuperuser={Boolean(isSuperuser)}
    />
  );
}
