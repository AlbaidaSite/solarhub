// SUT: src/app/(app)/cromos/lib/cromos-fetch.ts → fetchAllCromos
//
// `unique_ownership` no lleva ORDER BY, así que las copias llegaban en el
// orden en que Postgres las devuelve (grosso modo, el de registro) y los
// botones de la sección "Copias" del CromoModal salían desordenados. El
// contrato es: siempre ascendente por copy_number.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createSupabaseStub } from "../fixtures/supabaseMock";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
}));

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchAllCromos } from "@/app/(app)/cromos/lib/cromos-fetch";

const cromoRow = {
  id: 1,
  name: "Alfa",
  number: 1,
  variant: 0,
  description: null,
  copies: 5,
  how_to: null,
  how_to_extended: null,
  front_img: "cromos/alfa.webp",
  back_img: "cromos/alfa-back.webp",
  front_bunny_video_id: null as string | null,
  back_bunny_video_id: null as string | null,
  cromo_labels: {
    has_owners: true,
    hide_til_registered: false,
    for_loukou: false,
    is_numberless: false,
  },
  rarity: null,
  category: null,
  cromo_artist: [],
};

function ownedRow(uniqueId: number, copyNumber: number) {
  return { unique_cromo: { id: uniqueId, copy_number: copyNumber, cromo_id: 1 } };
}

// Orden de llamadas de fetchAlbumContext: cromo, trade_unique,
// unique_ownership (historial), y después unique_ownership (copias actuales).
function stubAlbum(opts: {
  owned: unknown[];
  inTrade?: Array<{ unique_id: number }>;
}) {
  const stub = createSupabaseStub({
    authUserId: "u-A",
    rpc: {
      is_loukou: { data: false, error: null },
      is_superuser: { data: false, error: null },
    },
    from: {
      cromo: { data: [cromoRow], error: null },
      trade_unique: { data: opts.inTrade ?? [], error: null },
      unique_ownership: {
        default: { data: [], error: null },
        queue: [
          { data: [{ date_acquired: "2026-01-01", unique_cromo: { cromo_id: 1 } }], error: null },
          { data: opts.owned, error: null },
        ],
      },
    },
  });
  vi.mocked(createSupabaseServerClient).mockResolvedValue(stub.client as never);
  return stub;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("fetchAllCromos · orden de las copias del usuario", () => {
  it("devuelve userOwnedUniques ascendente por copyNumber, no por orden de registro", async () => {
    // Llegan en orden de registro: la #7 se registró antes que la #2.
    stubAlbum({ owned: [ownedRow(70, 7), ownedRow(20, 2), ownedRow(110, 11), ownedRow(30, 3)] });

    const { cromos } = await fetchAllCromos();
    expect(cromos[0].userOwnedUniques.map((u) => u.copyNumber)).toEqual([2, 3, 7, 11]);
  });

  it("el orden numérico no rompe el marcado de copias en intercambio", async () => {
    stubAlbum({
      owned: [ownedRow(70, 7), ownedRow(20, 2)],
      inTrade: [{ unique_id: 70 }],
    });

    const { cromos } = await fetchAllCromos();
    expect(cromos[0].userOwnedUniques).toEqual([
      { uniqueId: 20, copyNumber: 2, inTrade: false },
      { uniqueId: 70, copyNumber: 7, inTrade: true },
    ]);
  });
});

// ─── Cromos animados: URLs de vídeo ───────────────────────────────────────────
// Un cromo animado lleva tres URLs (anverso, anverso ligero y dorso) solo si
// no está bloqueado, tiene los dos GUID y hay biblioteca de cromos. Sin
// excepción por rol: el superusuario tampoco recibe vídeo de un bloqueado.

const FRONT_GUID = "11111111-2222-4333-8444-555555555555";
const BACK_GUID = "66666666-7777-4888-9999-000000000000";
const CROMOS_ENV = {
  BUNNY_CROMOS_LIBRARY_ID: "777",
  BUNNY_CROMOS_API_KEY: "cromos-api",
  BUNNY_CROMOS_CDN_HOSTNAME: "vz-cromos.b-cdn.net",
};

function stubSingle(row: typeof cromoRow & Record<string, unknown>, superuser = false) {
  const stub = createSupabaseStub({
    authUserId: "u-A",
    rpc: {
      is_loukou: { data: false, error: null },
      is_superuser: { data: superuser, error: null },
    },
    from: {
      cromo: { data: [row], error: null },
      trade_unique: { data: [], error: null },
      unique_ownership: { data: [], error: null },
    },
  });
  vi.mocked(createSupabaseServerClient).mockResolvedValue(stub.client as never);
  return stub;
}

const animatedRow = {
  ...cromoRow,
  front_bunny_video_id: FRONT_GUID,
  back_bunny_video_id: BACK_GUID,
};

describe("fetchAllCromos · vídeos de los cromos animados", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("pide las dos columnas de vídeo en la misma consulta", async () => {
    const stub = stubSingle(animatedRow);
    await fetchAllCromos();
    const select = stub.calls.from.find((c) => c.table === "cromo")!;
    const columns = String(select.args[select.chain.indexOf("select")][0]);
    expect(columns).toContain("front_bunny_video_id");
    expect(columns).toContain("back_bunny_video_id");
  });

  it("animado y no bloqueado: las tres URLs", async () => {
    for (const [k, v] of Object.entries(CROMOS_ENV)) vi.stubEnv(k, v);
    stubSingle(animatedRow);
    const { cromos } = await fetchAllCromos();
    expect(cromos[0]).toMatchObject({
      front_video: `https://vz-cromos.b-cdn.net/${FRONT_GUID}/original`,
      front_video_album: `https://vz-cromos.b-cdn.net/${FRONT_GUID}/play_480p.mp4`,
      back_video: `https://vz-cromos.b-cdn.net/${BACK_GUID}/original`,
    });
  });

  it("bloqueado: sin URLs, también para el superusuario", async () => {
    for (const [k, v] of Object.entries(CROMOS_ENV)) vi.stubEnv(k, v);
    stubSingle(
      {
        ...animatedRow,
        cromo_labels: { ...cromoRow.cromo_labels, has_owners: false },
      },
      true,
    );
    const { cromos, isSuperuser } = await fetchAllCromos();
    expect(isSuperuser).toBe(true);
    expect(cromos[0]).toMatchObject({
      isImageLocked: true,
      front_video: null,
      front_video_album: null,
      back_video: null,
    });
  });

  it("sin variables de la biblioteca de cromos: sin URLs", async () => {
    for (const k of Object.keys(CROMOS_ENV)) vi.stubEnv(k, "");
    stubSingle(animatedRow);
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].front_video).toBeNull();
    expect(cromos[0].back_video).toBeNull();
  });

  it("cromo estático: sin URLs", async () => {
    for (const [k, v] of Object.entries(CROMOS_ENV)) vi.stubEnv(k, v);
    stubSingle({ ...cromoRow, front_bunny_video_id: null, back_bunny_video_id: null });
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].front_video_album).toBeNull();
  });
});

// ─── Etiqueta is_numberless ───────────────────────────────────────────────────
// El número no se muestra, pero sigue llegando a CromoDetail porque el álbum
// ordena por él en el cliente.

describe("fetchAllCromos · is_numberless", () => {
  it("pide la etiqueta y la pasa a CromoDetail sin quitar el número", async () => {
    const stub = stubSingle({
      ...cromoRow,
      number: 27,
      cromo_labels: { ...cromoRow.cromo_labels, is_numberless: true },
    });
    const { cromos } = await fetchAllCromos();

    const select = stub.calls.from.find((c) => c.table === "cromo")!;
    expect(String(select.args[select.chain.indexOf("select")][0])).toContain("is_numberless");
    expect(cromos[0]).toMatchObject({ number: 27, is_numberless: true });
  });

  it("cromo normal: is_numberless false", async () => {
    stubSingle(cromoRow);
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].is_numberless).toBe(false);
  });
});

// ─── superuserOnly: cromos que solo se ven por ser superusuario ───────────────
// Las reglas de visibilidad (RN-012/RN-013) dejan ver todo al superusuario.
// La búsqueda por artista no, así que cada cromo lleva marcado si el usuario
// lo ve solo gracias a ese rol.

function stubVisibility(opts: {
  labels: Partial<typeof cromoRow.cromo_labels>;
  superuser: boolean;
  loukou?: boolean;
  everOwned?: boolean;
}) {
  const history = opts.everOwned
    ? [{ date_acquired: "2026-01-01", unique_cromo: { cromo_id: 1 } }]
    : [];
  const stub = createSupabaseStub({
    authUserId: "u-A",
    rpc: {
      is_loukou: { data: opts.loukou ?? false, error: null },
      is_superuser: { data: opts.superuser, error: null },
    },
    from: {
      cromo: {
        data: [{ ...cromoRow, cromo_labels: { ...cromoRow.cromo_labels, ...opts.labels } }],
        error: null,
      },
      trade_unique: { data: [], error: null },
      unique_ownership: {
        default: { data: [], error: null },
        queue: [
          { data: history, error: null },
          { data: [], error: null },
        ],
      },
    },
  });
  vi.mocked(createSupabaseServerClient).mockResolvedValue(stub.client as never);
}

describe("fetchAllCromos · superuserOnly", () => {
  it("superusuario y hide_til_registered sin registrar: lo recibe marcado", async () => {
    stubVisibility({ labels: { hide_til_registered: true }, superuser: true });
    const { cromos } = await fetchAllCromos();
    expect(cromos).toHaveLength(1);
    expect(cromos[0].superuserOnly).toBe(true);
  });

  it("superusuario y hide_til_registered ya registrado: no está marcado", async () => {
    stubVisibility({ labels: { hide_til_registered: true }, superuser: true, everOwned: true });
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].superuserOnly).toBe(false);
  });

  it("superusuario sin ser loukou y cromo for_loukou: lo recibe marcado", async () => {
    stubVisibility({ labels: { for_loukou: true }, superuser: true });
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].superuserOnly).toBe(true);
  });

  it("superusuario loukou y cromo for_loukou: no está marcado", async () => {
    stubVisibility({ labels: { for_loukou: true }, superuser: true, loukou: true });
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].superuserOnly).toBe(false);
  });

  it("usuario normal: los ocultos ni le llegan y el resto no está marcado", async () => {
    stubVisibility({ labels: { hide_til_registered: true }, superuser: false });
    expect((await fetchAllCromos()).cromos).toHaveLength(0);

    stubVisibility({ labels: {}, superuser: false });
    const { cromos } = await fetchAllCromos();
    expect(cromos[0].superuserOnly).toBe(false);
  });
});
