// SUT: src/lib/bunny/env.ts + config.ts
// La configuración de Bunny se lee en tiempo de petición: importar config.ts
// sin variables no puede lanzar (pnpm build y CI no las tienen); llamar a
// getBunnyConfig() sí, con la lista de las que faltan.

import { describe, it, expect, afterEach, vi } from "vitest";
import { BunnyConfigError, parseBunnyEnv } from "@/lib/bunny/env";

const FULL_ENV = {
  BUNNY_STREAM_LIBRARY_ID: "12345",
  BUNNY_STREAM_API_KEY: "api",
  BUNNY_STREAM_READONLY_API_KEY: "ro",
  BUNNY_STREAM_TOKEN_KEY: "tok",
  NEXT_PUBLIC_BUNNY_CDN_HOSTNAME: "vz-abc.b-cdn.net",
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("parseBunnyEnv", () => {
  it("devuelve solo las claves pedidas", () => {
    expect(parseBunnyEnv(FULL_ENV, ["libraryId", "apiKey"])).toEqual({
      libraryId: "12345",
      apiKey: "api",
    });
  });

  it("lanza BunnyConfigError con todas las que faltan (vacías incluidas)", () => {
    try {
      parseBunnyEnv({ BUNNY_STREAM_API_KEY: "  " }, ["libraryId", "apiKey"]);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(BunnyConfigError);
      expect((err as BunnyConfigError).missing).toEqual([
        "BUNNY_STREAM_LIBRARY_ID",
        "BUNNY_STREAM_API_KEY",
      ]);
    }
  });
});

describe("getBunnyConfig", () => {
  it("importar el módulo sin variables no lanza; llamarlo sí", async () => {
    for (const key of Object.keys(FULL_ENV)) vi.stubEnv(key, "");
    const { getBunnyConfig } = await import("@/lib/bunny/config");
    expect(() => getBunnyConfig()).toThrow(BunnyConfigError);
  });

  it("con las cinco variables devuelve la configuración", async () => {
    for (const [key, value] of Object.entries(FULL_ENV)) vi.stubEnv(key, value);
    const { getBunnyConfig } = await import("@/lib/bunny/config");
    expect(getBunnyConfig()).toEqual({
      libraryId: "12345",
      apiKey: "api",
      readonlyApiKey: "ro",
      tokenKey: "tok",
      cdnHostname: "vz-abc.b-cdn.net",
    });
  });
});

// ─── Biblioteca de cromos animados ───────────────────────────────────────────
// Opcional: sin sus variables la app sigue funcionando con todo estático,
// así que tryGetBunnyCromosConfig() devuelve null en vez de lanzar.

const CROMOS_ENV = {
  BUNNY_CROMOS_LIBRARY_ID: "777",
  BUNNY_CROMOS_API_KEY: "cromos-api",
  BUNNY_CROMOS_CDN_HOSTNAME: "vz-cromos.b-cdn.net",
};

describe("configuración de la biblioteca de cromos", () => {
  it("parseBunnyCromosEnv lista todas las que faltan", async () => {
    const { parseBunnyCromosEnv } = await import("@/lib/bunny/env");
    try {
      parseBunnyCromosEnv({}, ["libraryId", "apiKey", "cdnHostname"]);
      expect.unreachable();
    } catch (err) {
      expect((err as BunnyConfigError).missing).toEqual(Object.keys(CROMOS_ENV));
    }
  });

  it("sin variables: tryGetBunnyCromosConfig() devuelve null sin lanzar", async () => {
    for (const key of Object.keys(CROMOS_ENV)) vi.stubEnv(key, "");
    const { tryGetBunnyCromosConfig, getBunnyCromosConfig } = await import("@/lib/bunny/config");
    expect(tryGetBunnyCromosConfig()).toBeNull();
    expect(() => getBunnyCromosConfig()).toThrow(BunnyConfigError);
  });

  it("con una sola que falte también es null (todo o nada)", async () => {
    for (const [key, value] of Object.entries(CROMOS_ENV)) vi.stubEnv(key, value);
    vi.stubEnv("BUNNY_CROMOS_CDN_HOSTNAME", " ");
    const { tryGetBunnyCromosConfig } = await import("@/lib/bunny/config");
    expect(tryGetBunnyCromosConfig()).toBeNull();
  });

  it("con las tres devuelve la configuración, independiente de la de los pins", async () => {
    for (const key of Object.keys(FULL_ENV)) vi.stubEnv(key, "");
    for (const [key, value] of Object.entries(CROMOS_ENV)) vi.stubEnv(key, value);
    const { tryGetBunnyCromosConfig } = await import("@/lib/bunny/config");
    expect(tryGetBunnyCromosConfig()).toEqual({
      libraryId: "777",
      apiKey: "cromos-api",
      cdnHostname: "vz-cromos.b-cdn.net",
    });
  });
});
