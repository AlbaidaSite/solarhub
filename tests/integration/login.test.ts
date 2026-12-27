// SUT: src/app/(auth)/components/loginActions.ts (RN-002: una cuenta
// desactivada no inicia sesión).

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: vi.fn(),
  createSupabaseServerClient: vi.fn(),
}));

import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { loginAction } from "@/app/(auth)/components/loginActions";

const rpc = vi.fn();
const signIn = vi.fn();
const signOut = vi.fn();
let active: boolean | null;

beforeEach(() => {
  vi.clearAllMocks();
  active = true;
  rpc.mockResolvedValue({ data: "ana@x.y", error: null });
  signIn.mockResolvedValue({ data: { user: { id: "u-1" } }, error: null });
  vi.mocked(createSupabaseAdminClient).mockReturnValue({ rpc } as never);
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({ data: active === null ? null : { is_active: active } }),
  };
  vi.mocked(createSupabaseServerClient).mockResolvedValue({
    auth: { signInWithPassword: signIn, signOut },
    from: () => query,
  } as never);
});

const INVALID = { ok: false, error: "Email o contraseña incorrectos" };

describe("loginAction", () => {
  it("con nombre de usuario resuelve el correo en el servidor y no lo devuelve", async () => {
    expect(await loginAction(" ana ", "pw")).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("email_for_username", { username_to_check: "ana" });
    expect(signIn).toHaveBeenCalledWith({ email: "ana@x.y", password: "pw" });
  });

  it("con correo no consulta nombres de usuario", async () => {
    expect(await loginAction("ana@x.y", "pw")).toEqual({ ok: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("da el mismo error si no existe el usuario o falla la contraseña", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await loginAction("nadie", "pw")).toEqual(INVALID);
    signIn.mockResolvedValueOnce({ data: { user: null }, error: { message: "bad" } });
    expect(await loginAction("ana", "mal")).toEqual(INVALID);
  });

  it.each([false, null])("cierra la sesión si is_active es %s", async (value) => {
    active = value;
    expect(await loginAction("ana", "pw")).toEqual(INVALID);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
