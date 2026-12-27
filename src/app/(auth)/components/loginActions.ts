"use server";

import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export type LoginResult = { ok: true } | { ok: false; error: string };

// El mismo mensaje para todo: no revela si la cuenta existe o está inactiva.
const INVALID: LoginResult = { ok: false, error: "Email o contraseña incorrectos" };

// El login va en el servidor para que el correo asociado a un nombre de
// usuario nunca llegue al navegador.
export async function loginAction(identifier: string, password: string): Promise<LoginResult> {
  if (typeof identifier !== "string" || typeof password !== "string") return INVALID;

  let email = identifier.trim();
  if (!email || !password) return INVALID;

  // Si no parece un email, es un username: resolvemos su correo.
  if (!email.includes("@")) {
    const { data, error } = await createSupabaseAdminClient().rpc("email_for_username", {
      username_to_check: email,
    });
    if (error) console.error("Error resolving username:", error.message);
    if (error || !data) return INVALID;
    email = data as string;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: signInError,
  } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError || !user) return INVALID;

  // Una cuenta desactivada o sin aprobar no llega a tener sesión.
  const { data: creds } = await supabase
    .from("credentials")
    .select("is_active")
    .eq("user_id", user.id)
    .maybeSingle<{ is_active: boolean }>();
  if (!creds?.is_active) {
    await supabase.auth.signOut();
    return INVALID;
  }

  return { ok: true };
}
