// SUT: alta, edición y borrado de cromos animados (staff) y las actions de
// subida de sus vídeos:
//   src/app/staff/cromos/crear/actions.ts   → createCromoAction
//   src/app/staff/cromos/[id]/actions.ts    → updateCromoAction
//   src/app/staff/cromos/actions.ts         → deleteCromoAction
//   src/app/staff/cromos/video-actions.ts   → prepare / discard
//
// Supabase stubbeado y la API de Bunny detrás de un fetch mockeado. Los GUID
// no pasan por las RPC create_cromo_full / update_cromo_full: se guardan con
// un único UPDATE aparte de las dos columnas. Al final, las etiquetas
// is_numberless y hide_til_registered, que sí van en las RPC.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createSupabaseStub, type StubResult } from "../fixtures/supabaseMock";

vi.mock("@/app/staff/lib/actionAuth", () => ({
  requireStaffActionClient: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireStaffActionClient } from "@/app/staff/lib/actionAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { signTusUpload } from "@/lib/bunny/signing";
import { createCromoAction } from "@/app/staff/cromos/crear/actions";
import { updateCromoAction } from "@/app/staff/cromos/[id]/actions";
import { deleteCromoAction } from "@/app/staff/cromos/actions";
import {
  discardCromoVideosAction,
  prepareCromoVideoUploadsAction,
} from "@/app/staff/cromos/video-actions";

const FRONT = "11111111-2222-4333-8444-555555555555";
const BACK = "66666666-7777-4888-9999-000000000000";
const OLD_FRONT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OLD_BACK = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";

const CROMOS_ENV = {
  BUNNY_CROMOS_LIBRARY_ID: "777",
  BUNNY_CROMOS_API_KEY: "cromos-api",
  BUNNY_CROMOS_CDN_HOSTNAME: "vz-cromos.b-cdn.net",
};

// ─── Bunny (fetch) ────────────────────────────────────────────────────────────

type FetchCall = { url: string; method: string };
let fetchCalls: FetchCall[];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/** Bunny con una biblioteca de vídeos en memoria: GET, DELETE y POST. */
function mockBunny(videos: Record<string, { status?: number; length?: number }> = {}) {
  fetchCalls = [];
  let created = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      fetchCalls.push({ url, method });
      const guid = url.split("/videos/")[1]?.split("?")[0];
      if (method === "POST") {
        created++;
        return json({ guid: created === 1 ? FRONT : BACK });
      }
      if (method === "DELETE") return json({});
      if (method === "GET" && guid) {
        const v = videos[guid];
        return v ? json({ guid, status: v.status ?? 4, length: v.length ?? 2 }) : json({}, 404);
      }
      return json({}, 500);
    }),
  );
}

const deletes = () =>
  fetchCalls.filter((c) => c.method === "DELETE").map((c) => c.url.split("/videos/")[1]);

// ─── Supabase ─────────────────────────────────────────────────────────────────

function mockStaff(config: Parameters<typeof createSupabaseStub>[0]) {
  const stub = createSupabaseStub(config);
  vi.mocked(requireStaffActionClient).mockResolvedValue({
    ok: true,
    supabase: stub.client as never,
  });
  vi.mocked(createSupabaseAdminClient).mockReturnValue(stub.client as never);
  return stub;
}

const cromoCalls = (stub: ReturnType<typeof createSupabaseStub>) =>
  stub.calls.from.filter((c) => c.table === "cromo");

const updates = (stub: ReturnType<typeof createSupabaseStub>) =>
  cromoCalls(stub)
    .filter((c) => c.chain[0] === "update")
    .map((c) => c.args[0][0]);

function cromoForm(extra: Record<string, string> = {}, withImages = true): FormData {
  const fd = new FormData();
  const fields: Record<string, string> = {
    name: "Alfa",
    description: "",
    number: "1",
    variant: "0",
    categoryId: "2",
    rarityId: "3",
    howTo: "",
    howToExtended: "",
    copies: "1",
    allowMultiple: "false",
    forLoukou: "false",
    artistIds: "[]",
    codes: "[123]",
    ...extra,
  };
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (withImages) {
    fd.append("frontImage", new File(["a"], "a.webp", { type: "image/webp" }));
    fd.append("backImage", new File(["b"], "b.webp", { type: "image/webp" }));
  }
  return fd;
}

const animated = { animated: "true", frontVideoId: FRONT, backVideoId: BACK };

beforeEach(() => {
  vi.clearAllMocks();
  for (const [k, v] of Object.entries(CROMOS_ENV)) vi.stubEnv(k, v);
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockBunny();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ─── Alta ─────────────────────────────────────────────────────────────────────

describe("createCromoAction · cromo animado", () => {
  const rpcOk: Record<string, StubResult> = {
    create_cromo_full: { data: { ok: true, cromo_id: 42 }, error: null },
  };

  it("RPC sin cambios + un único UPDATE con los dos GUID", async () => {
    mockBunny({ [FRONT]: {}, [BACK]: {} });
    const stub = mockStaff({ rpc: rpcOk });

    const result = await createCromoAction(cromoForm(animated));

    expect(result).toEqual({ ok: true, cromoId: 42 });
    const rpc = stub.calls.rpc.find((c) => c.name === "create_cromo_full")!;
    expect(Object.keys(rpc.args as object)).not.toContain("p_front_bunny_video_id");
    expect(updates(stub)).toEqual([
      { front_bunny_video_id: FRONT, back_bunny_video_id: BACK },
    ]);
    expect(deletes()).toEqual([]);
  });

  it("estático: ni Bunny ni UPDATE de vídeos", async () => {
    const stub = mockStaff({ rpc: rpcOk });
    const result = await createCromoAction(cromoForm());
    expect(result).toEqual({ ok: true, cromoId: 42 });
    expect(updates(stub)).toEqual([]);
    expect(fetchCalls).toHaveLength(0);
  });

  it("si falla solo el UPDATE: el cromo queda creado, aviso y fuera los vídeos", async () => {
    mockBunny({ [FRONT]: {}, [BACK]: {} });
    const stub = mockStaff({
      rpc: rpcOk,
      from: {
        cromo: {
          default: { data: [], error: null },
          queue: [{ data: null, error: { message: "duplicate key" } }],
        },
      },
    });

    const result = await createCromoAction(cromoForm(animated));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.cromoId).toBe(42);
      expect(result.warning).toContain("sin animación");
    }
    expect(updates(stub)).toHaveLength(1);
    expect(deletes().sort()).toEqual([FRONT, BACK].sort());
  });

  it("si falla la RPC: fuera los webp y los vídeos", async () => {
    mockBunny({ [FRONT]: {}, [BACK]: {} });
    const stub = mockStaff({
      rpc: { create_cromo_full: { data: { ok: false, error: "número repetido" }, error: null } },
      from: { cromo: { data: [], error: null } },
    });

    const result = await createCromoAction(cromoForm(animated));

    expect(result).toEqual({ ok: false, error: "número repetido" });
    expect(stub.calls.storageRemove).toHaveLength(1);
    expect(deletes().sort()).toEqual([FRONT, BACK].sort());
    expect(updates(stub)).toEqual([]);
  });

  it("rechaza GUID mal formados o repetidos sin tocar Storage ni la RPC", async () => {
    const stub = mockStaff({ rpc: rpcOk });
    const bad = await createCromoAction(
      cromoForm({ animated: "true", frontVideoId: "nope", backVideoId: BACK }),
    );
    const same = await createCromoAction(
      cromoForm({ animated: "true", frontVideoId: FRONT, backVideoId: FRONT }),
    );
    expect(bad.ok).toBe(false);
    expect(same.ok).toBe(false);
    expect(stub.calls.rpc.filter((c) => c.name === "create_cromo_full")).toHaveLength(0);
    expect(stub.calls.storageUpload).toHaveLength(0);
  });

  it("rechaza vídeos que no existen en la biblioteca de cromos", async () => {
    mockBunny({ [FRONT]: {} }); // el dorso no está
    const stub = mockStaff({ rpc: rpcOk, from: { cromo: { data: [], error: null } } });

    const result = await createCromoAction(cromoForm(animated));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("dorso no está en Bunny");
    expect(stub.calls.storageUpload).toHaveLength(0);
    expect(stub.calls.rpc.filter((c) => c.name === "create_cromo_full")).toHaveLength(0);
  });

  it("rechaza un vídeo que Bunny ya sabe que dura de más", async () => {
    mockBunny({ [FRONT]: { length: 40 }, [BACK]: {} });
    mockStaff({ rpc: rpcOk, from: { cromo: { data: [], error: null } } });
    const result = await createCromoAction(cromoForm(animated));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("frontal dura más de 15 s");
  });

  it("al descartar no borra un vídeo que otro cromo ya usa", async () => {
    mockBunny({ [FRONT]: {}, [BACK]: {} });
    mockStaff({
      rpc: { create_cromo_full: { data: { ok: false, error: "x" }, error: null } },
      from: {
        cromo: { data: [{ front_bunny_video_id: FRONT, back_bunny_video_id: null }], error: null },
      },
    });
    await createCromoAction(cromoForm(animated));
    expect(deletes()).toEqual([BACK]);
  });

  it("sin variables de cromos, «Animado» se rechaza", async () => {
    for (const k of Object.keys(CROMOS_ENV)) vi.stubEnv(k, "");
    const stub = mockStaff({ rpc: rpcOk });
    const result = await createCromoAction(cromoForm(animated));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("BUNNY_CROMOS_");
    expect(stub.calls.rpc).toHaveLength(0);
  });
});

// ─── Edición ──────────────────────────────────────────────────────────────────

describe("updateCromoAction · vídeos", () => {
  const rpcOk: Record<string, StubResult> = {
    update_cromo_full: { data: { ok: true }, error: null },
  };
  const current = (front: string | null, back: string | null): StubResult => ({
    data: { front_bunny_video_id: front, back_bunny_video_id: back },
    error: null,
  });
  const editForm = (extra: Record<string, string>) =>
    cromoForm({ currentFrontPath: "cromos/a.webp", currentBackPath: "cromos/b.webp", ...extra }, false);

  it("reemplazar solo el anverso: UPDATE de las dos columnas y se borra solo el sustituido", async () => {
    mockBunny({ [FRONT]: {} });
    const stub = mockStaff({
      rpc: rpcOk,
      from: {
        cromo: { default: { data: [], error: null }, queue: [current(OLD_FRONT, OLD_BACK)] },
      },
    });

    const result = await updateCromoAction(
      7,
      3,
      editForm({ animated: "true", frontVideoId: FRONT, backVideoId: OLD_BACK }),
    );

    expect(result).toEqual({ ok: true });
    expect(updates(stub)).toEqual([
      { front_bunny_video_id: FRONT, back_bunny_video_id: OLD_BACK },
    ]);
    // Solo se comprueba en Bunny el vídeo nuevo.
    expect(fetchCalls.filter((c) => c.method === "GET").map((c) => c.url)).toEqual([
      expect.stringContaining(FRONT),
    ]);
    expect(deletes()).toEqual([OLD_FRONT]);
  });

  it("sin cambios de vídeo: ni UPDATE ni Bunny", async () => {
    const stub = mockStaff({
      rpc: rpcOk,
      from: { cromo: { default: current(OLD_FRONT, OLD_BACK) } },
    });
    const result = await updateCromoAction(
      7,
      3,
      editForm({ animated: "true", frontVideoId: OLD_FRONT, backVideoId: OLD_BACK }),
    );
    expect(result).toEqual({ ok: true });
    expect(updates(stub)).toEqual([]);
    expect(fetchCalls).toHaveLength(0);
  });

  it("pasar a «Estático»: columnas a null y se borran los dos vídeos", async () => {
    const stub = mockStaff({
      rpc: rpcOk,
      from: {
        cromo: { default: { data: [], error: null }, queue: [current(OLD_FRONT, OLD_BACK)] },
      },
    });

    const result = await updateCromoAction(7, 3, editForm({ animated: "false" }));

    expect(result).toEqual({ ok: true });
    expect(updates(stub)).toEqual([{ front_bunny_video_id: null, back_bunny_video_id: null }]);
    expect(deletes().sort()).toEqual([OLD_FRONT, OLD_BACK].sort());
  });

  it("si falla el UPDATE de vídeos: se borran los recién subidos, no los guardados", async () => {
    mockBunny({ [FRONT]: {}, [BACK]: {} });
    mockStaff({
      rpc: rpcOk,
      from: {
        cromo: {
          default: { data: [], error: null },
          queue: [current(OLD_FRONT, OLD_BACK), { data: null, error: { message: "boom" } }],
        },
      },
    });

    const result = await updateCromoAction(7, 3, editForm(animated));

    expect(result.ok).toBe(false);
    expect(deletes().sort()).toEqual([FRONT, BACK].sort());
  });

  it("si falla la RPC: se borran los recién subidos y no se toca el cromo", async () => {
    mockBunny({ [FRONT]: {}, [BACK]: {} });
    const stub = mockStaff({
      rpc: { update_cromo_full: { data: { ok: false, error: "x" }, error: null } },
      from: {
        cromo: { default: { data: [], error: null }, queue: [current(null, null)] },
      },
    });

    const result = await updateCromoAction(7, 3, editForm(animated));

    expect(result).toEqual({ ok: false, error: "x" });
    expect(updates(stub)).toEqual([]);
    expect(deletes().sort()).toEqual([FRONT, BACK].sort());
  });
});

// ─── Borrado ──────────────────────────────────────────────────────────────────

describe("deleteCromoAction · vídeos", () => {
  it("borra la fila y después sus dos vídeos", async () => {
    const stub = mockStaff({
      from: {
        cromo: {
          default: { data: null, error: null },
          queue: [{ data: { front_bunny_video_id: OLD_FRONT, back_bunny_video_id: OLD_BACK }, error: null }],
        },
      },
    });

    const result = await deleteCromoAction(7);

    expect(result).toEqual({ ok: true });
    expect(cromoCalls(stub).map((c) => c.chain[0])).toEqual(["select", "delete"]);
    expect(deletes().sort()).toEqual([OLD_FRONT, OLD_BACK].sort());
  });

  it("si Bunny falla, el borrado del cromo sigue siendo un éxito", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 500)));
    mockStaff({
      from: {
        cromo: {
          default: { data: null, error: null },
          queue: [{ data: { front_bunny_video_id: OLD_FRONT, back_bunny_video_id: OLD_BACK }, error: null }],
        },
      },
    });
    expect(await deleteCromoAction(7)).toEqual({ ok: true });
  });

  it("cromo estático: no llama a Bunny", async () => {
    mockStaff({ from: { cromo: { data: null, error: null } } });
    expect(await deleteCromoAction(7)).toEqual({ ok: true });
    expect(fetchCalls).toHaveLength(0);
  });
});

// ─── Subida ───────────────────────────────────────────────────────────────────

describe("prepareCromoVideoUploadsAction", () => {
  it("sin staff: ni Bunny", async () => {
    vi.mocked(requireStaffActionClient).mockResolvedValue({ ok: false, error: "No autorizado." });
    expect((await prepareCromoVideoUploadsAction(["front", "back"])).ok).toBe(false);
    expect(fetchCalls).toHaveLength(0);
  });

  it("crea un vídeo por cara en la biblioteca de cromos y firma su subida TUS", async () => {
    mockStaff({});
    const result = await prepareCromoVideoUploadsAction(["front", "back"]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.uploads.map((u) => [u.side, u.videoId])).toEqual([
      ["front", FRONT],
      ["back", BACK],
    ]);
    for (const u of result.uploads) {
      expect(u.libraryId).toBe("777");
      expect(u.title).toMatch(new RegExp(`^cromo-${u.side}-\\d+$`));
      expect(u.signature).toBe(
        signTusUpload({ libraryId: "777", apiKey: "cromos-api", expires: u.expires, videoId: u.videoId }),
      );
    }
    expect(fetchCalls.every((c) => c.url.includes("/library/777/"))).toBe(true);
  });

  it("rechaza caras repetidas o desconocidas", async () => {
    mockStaff({});
    expect((await prepareCromoVideoUploadsAction(["front", "front"])).ok).toBe(false);
    expect((await prepareCromoVideoUploadsAction(["side" as never])).ok).toBe(false);
    expect(fetchCalls).toHaveLength(0);
  });
});

describe("discardCromoVideosAction", () => {
  it("solo acepta GUID y borra los que ningún cromo usa", async () => {
    mockStaff({
      from: {
        cromo: { data: [{ front_bunny_video_id: OLD_FRONT, back_bunny_video_id: OLD_BACK }], error: null },
      },
    });
    expect((await discardCromoVideosAction(["../x"])).ok).toBe(false);
    expect(await discardCromoVideosAction([FRONT, OLD_FRONT])).toEqual({ ok: true });
    expect(deletes()).toEqual([FRONT]);
  });
});

// ─── Etiquetas is_numberless y hide_til_registered ────────────────────────────
// Van en las dos RPC (p_is_numberless, p_hide_til_registered); sin el campo
// en el formulario, false.

describe("etiquetas en create/update_cromo_full", () => {
  const rpcArgs = (stub: ReturnType<typeof createSupabaseStub>, name: string) =>
    stub.calls.rpc.find((c) => c.name === name)!.args as Record<string, unknown>;

  it("alta: pasa p_is_numberless y p_hide_til_registered del formulario", async () => {
    const stub = mockStaff({
      rpc: { create_cromo_full: { data: { ok: true, cromo_id: 42 }, error: null } },
    });
    await createCromoAction(cromoForm({ isNumberless: "true", hideTilRegistered: "true" }));
    expect(rpcArgs(stub, "create_cromo_full")).toMatchObject({
      p_is_numberless: true,
      p_hide_til_registered: true,
    });
  });

  it("alta sin los campos: los dos a false", async () => {
    const stub = mockStaff({
      rpc: { create_cromo_full: { data: { ok: true, cromo_id: 42 }, error: null } },
    });
    await createCromoAction(cromoForm());
    expect(rpcArgs(stub, "create_cromo_full")).toMatchObject({
      p_is_numberless: false,
      p_hide_til_registered: false,
    });
  });

  it("edición: pasa las dos etiquetas y mantiene p_number", async () => {
    const stub = mockStaff({
      rpc: { update_cromo_full: { data: { ok: true }, error: null } },
      from: { cromo: { default: { data: { front_bunny_video_id: null, back_bunny_video_id: null }, error: null } } },
    });
    const result = await updateCromoAction(
      7,
      3,
      cromoForm(
        {
          isNumberless: "true",
          hideTilRegistered: "true",
          number: "27",
          currentFrontPath: "cromos/a.webp",
          currentBackPath: "cromos/b.webp",
        },
        false,
      ),
    );
    expect(result).toEqual({ ok: true });
    expect(rpcArgs(stub, "update_cromo_full")).toMatchObject({
      p_is_numberless: true,
      p_hide_til_registered: true,
      p_number: 27,
    });
  });
});
