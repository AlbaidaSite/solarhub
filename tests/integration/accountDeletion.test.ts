// SUT: solicitud de borrado (usuario y staff), su ejecución y el re-registro.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/staff/lib/actionAuth", () => ({
  requireStaffActionClient: vi.fn(),
  requireSuperuserActionClient: vi.fn(),
}));
vi.mock("@/lib/supabase/actionAuth", () => ({ requireUserActionClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  createSupabaseStatelessClient: vi.fn(),
}));
vi.mock("@/lib/email/notifyStaff", () => ({ notifyStaffByEmail: vi.fn() }));
vi.mock("@/lib/bunny/config", () => ({ getBunnyConfig: vi.fn(() => ({ libraryId: "1", apiKey: "k" })) }));
vi.mock("@/lib/bunny/api", () => ({ deleteVideo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireStaffActionClient, requireSuperuserActionClient } from "@/app/staff/lib/actionAuth";
import { requireUserActionClient } from "@/lib/supabase/actionAuth";
import { createSupabaseAdminClient, createSupabaseStatelessClient } from "@/lib/supabase/server";
import { notifyStaffByEmail } from "@/lib/email/notifyStaff";
import { deleteVideo } from "@/lib/bunny/api";
import { cancelDeletionAction, requestDeletionAction } from "@/app/(app)/perfil/editar/deletionActions";
import { executeDeletionAction, registerDeletionRequestAction } from "@/app/staff/perfil/deletionActions";
import { reRegisterAction } from "@/app/(auth)/components/registerActions";

type Result = { data?: unknown; error?: { message: string; code?: string } | null };

// Cliente admin falso que apunta, en orden, cada operación con efectos.
function fakeAdmin(cfg: {
  tables?: Record<string, Result>;
  rpc?: Record<string, Result>;
  remove?: Result;
  deleteUser?: Result;
}) {
  const log: string[] = [];
  const filters: unknown[][] = [];
  const from = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "maybeSingle"]) {
      chain[m] = (...args: unknown[]) => {
        if (m === "eq" || m === "is") filters.push([table, m, ...args]);
        return chain;
      };
    }
    for (const m of ["insert", "update", "delete"]) {
      chain[m] = (arg?: unknown) => {
        log.push(`${m}:${table}:${JSON.stringify(arg ?? null)}`);
        return chain;
      };
    }
    chain.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve({ data: null, error: null, ...cfg.tables?.[table] }).then(ok);
    return chain;
  };
  const client = {
    from,
    rpc: async (name: string) => {
      log.push(`rpc:${name}`);
      return { data: null, error: null, ...cfg.rpc?.[name] };
    },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          log.push(`remove:${paths.join(",")}`);
          return { data: [], error: null, ...cfg.remove };
        },
      }),
    },
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          log.push(`deleteUser:${id}`);
          return { data: null, error: null, ...cfg.deleteUser };
        },
        updateUserById: async (id: string) => {
          log.push(`updateUser:${id}`);
          return { data: null, error: null };
        },
      },
    },
  };
  vi.mocked(createSupabaseAdminClient).mockReturnValue(client as never);
  return { log, filters };
}

const DENIED = { ok: false as const, error: "No autorizado." };

function asUser(isSuperuser = false) {
  vi.mocked(requireUserActionClient).mockResolvedValue({
    ok: true,
    userId: "u-1",
    supabase: { rpc: async () => ({ data: isSuperuser, error: null }) } as never,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireStaffActionClient).mockResolvedValue({ ok: true, supabase: {} as never });
  vi.mocked(requireSuperuserActionClient).mockResolvedValue({ ok: true, supabase: {} as never });
  vi.mocked(deleteVideo).mockResolvedValue(undefined);
});

describe("el usuario pide el borrado", () => {
  it("solo crea la solicitud de su cuenta y avisa sin datos personales", async () => {
    asUser();
    const { log } = fakeAdmin({});
    expect(await requestDeletionAction()).toEqual({ ok: true });
    expect(log).toEqual(['insert:deletion_request:{"user_id":"u-1","channel":"APP"}']);
    expect(notifyStaffByEmail).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notifyStaffByEmail).mock.calls[0].join(" ")).not.toContain("u-1");
  });

  it("si ya había una pendiente responde bien y no repite el aviso", async () => {
    asUser();
    fakeAdmin({ tables: { deletion_request: { error: { message: "dup", code: "23505" } } } });
    expect(await requestDeletionAction()).toEqual({ ok: true });
    expect(notifyStaffByEmail).not.toHaveBeenCalled();
  });

  it("un superusuario no puede pedirlo", async () => {
    asUser(true);
    const { log } = fakeAdmin({});
    expect((await requestDeletionAction()).ok).toBe(false);
    expect(log).toEqual([]);
  });

  it("cancelar borra solo su solicitud pendiente", async () => {
    asUser();
    const { log, filters } = fakeAdmin({});
    expect(await cancelDeletionAction()).toEqual({ ok: true });
    expect(log).toEqual(["delete:deletion_request:null"]);
    expect(filters).toEqual([
      ["deletion_request", "eq", "user_id", "u-1"],
      ["deletion_request", "is", "completed_at", null],
    ]);
  });
});

describe("el staff registra una solicitud recibida fuera de la app", () => {
  it("la crea con origen STAFF", async () => {
    const { log } = fakeAdmin({ tables: { credentials: { data: { is_superuser: false } } } });
    expect(await registerDeletionRequestAction("u-2")).toEqual({ ok: true });
    expect(log).toEqual(['insert:deletion_request:{"user_id":"u-2","channel":"STAFF"}']);
  });

  it("rechaza a quien no es staff y a los superusuarios", async () => {
    const { log } = fakeAdmin({ tables: { credentials: { data: { is_superuser: true } } } });
    expect((await registerDeletionRequestAction("u-2")).ok).toBe(false);
    vi.mocked(requireStaffActionClient).mockResolvedValue(DENIED);
    expect(await registerDeletionRequestAction("u-2")).toEqual(DENIED);
    expect(log).toEqual([]);
  });
});

describe("ejecutar el borrado", () => {
  const base = {
    tables: {
      deletion_request: { data: { user_id: "u-2", completed_at: null } },
      credentials: { data: { is_superuser: false } },
      profile: { data: { username: "ana" } },
    },
    rpc: {
      get_account_files: {
        data: [
          { kind: "storage", ref: "profiles/u-2/a.webp" },
          { kind: "bunny", ref: "guid-1" },
        ],
      },
    },
  };

  it("borra ficheros y vídeos antes que la cuenta", async () => {
    const { log } = fakeAdmin(base);
    vi.mocked(deleteVideo).mockImplementation(async (_cfg, guid) => {
      log.push(`video:${guid}`);
    });
    expect(await executeDeletionAction(1, " ana ")).toEqual({ ok: true });
    expect(log).toEqual([
      "rpc:get_account_files",
      "remove:profiles/u-2/a.webp",
      "video:guid-1",
      "rpc:release_storage_ownership",
      "deleteUser:u-2",
    ]);
  });

  it.each([
    ["Storage falla", { ...base, remove: { error: { message: "boom" } } }],
    ["no se pueden listar los ficheros", { ...base, rpc: { get_account_files: { error: { message: "x" } } } }],
    ["no se libera la propiedad", { ...base, rpc: { ...base.rpc, release_storage_ownership: { error: { message: "x" } } } }],
  ])("si %s, no borra la cuenta", async (_name, cfg) => {
    const { log } = fakeAdmin(cfg);
    expect((await executeDeletionAction(1, "ana")).ok).toBe(false);
    expect(log.some((l) => l.startsWith("deleteUser"))).toBe(false);
  });

  it("si Bunny falla, no borra la cuenta", async () => {
    const { log } = fakeAdmin(base);
    vi.mocked(deleteVideo).mockRejectedValue(new Error("Bunny no responde"));
    expect((await executeDeletionAction(1, "ana")).ok).toBe(false);
    expect(log.some((l) => l.startsWith("deleteUser"))).toBe(false);
  });

  it.each([
    ["el nombre no coincide", base.tables, "otro"],
    ["es superusuario", { ...base.tables, credentials: { data: { is_superuser: true } } }, "ana"],
    ["no se pueden leer sus credenciales", { ...base.tables, credentials: { error: { message: "x" } } }, "ana"],
    ["ya no está pendiente", { ...base.tables, deletion_request: { data: null } }, "ana"],
  ])("no toca nada si %s", async (_name, tables, typed) => {
    const { log } = fakeAdmin({ ...base, tables });
    expect((await executeDeletionAction(1, typed)).ok).toBe(false);
    expect(log).toEqual([]);
  });

  it("solo un superusuario puede ejecutarlo", async () => {
    vi.mocked(requireSuperuserActionClient).mockResolvedValue(DENIED);
    expect(await executeDeletionAction(1, "ana")).toEqual(DENIED);
    expect(createSupabaseAdminClient).not.toHaveBeenCalled();
  });
});

describe("renovar la solicitud de una cuenta desactivada", () => {
  function signIn(ok: boolean) {
    const signInWithPassword = vi.fn(async () =>
      ok
        ? { data: { user: { id: "u-3" } }, error: null }
        : { data: { user: null }, error: { message: "bad" } },
    );
    vi.mocked(createSupabaseStatelessClient).mockReturnValue({
      auth: { signInWithPassword, signOut: vi.fn() },
    } as never);
    return signInWithPassword;
  }

  it("sin la contraseña actual no cambia nada", async () => {
    signIn(false);
    const { log } = fakeAdmin({ rpc: { get_email_registration_status: { data: "can_reregister" } } });
    expect((await reRegisterAction("a@b.c", "mala", "nueva", "ana", null)).ok).toBe(false);
    expect(log).toEqual(["rpc:get_email_registration_status"]);
  });

  it.each(["active", "pending", "not_found"])("rechaza una cuenta en estado %s", async (status) => {
    const signInWithPassword = signIn(true);
    const { log } = fakeAdmin({ rpc: { get_email_registration_status: { data: status } } });
    expect((await reRegisterAction("a@b.c", "x", "nueva", "ana", null)).ok).toBe(false);
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(log).toEqual(["rpc:get_email_registration_status"]);
  });

  it("con la contraseña actual renueva la solicitud", async () => {
    signIn(true);
    const { log } = fakeAdmin({
      rpc: {
        get_email_registration_status: { data: "can_reregister" },
        username_exists: { data: false },
      },
    });
    expect(await reRegisterAction("a@b.c", "buena", "nueva", "ana", null)).toEqual({ ok: true });
    expect(log).toContain("updateUser:u-3");
    expect(log.at(-1)).toContain("insert:request");
  });
});
