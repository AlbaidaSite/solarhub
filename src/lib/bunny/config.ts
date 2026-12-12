import "server-only";
import {
  BUNNY_CROMOS_ENV,
  BUNNY_ENV,
  BunnyConfigError,
  parseBunnyCromosEnv,
  parseBunnyEnv,
} from "./env";

export { BunnyConfigError };

export interface BunnyConfig {
  libraryId: string;
  apiKey: string;
  readonlyApiKey: string;
  tokenKey: string;
  cdnHostname: string;
}

const ALL_KEYS = Object.keys(BUNNY_ENV) as Array<keyof typeof BUNNY_ENV>;

// Se lee en cada petición, nunca al importar: `pnpm build` y los tests
// tienen que pasar sin las variables de Bunny definidas.
export function getBunnyConfig(): BunnyConfig {
  return parseBunnyEnv(process.env, ALL_KEYS);
}

// ─── Biblioteca de cromos animados ───────────────────────────────────────────

export interface BunnyCromosConfig {
  libraryId: string;
  apiKey: string;
  cdnHostname: string;
}

const CROMOS_KEYS = Object.keys(BUNNY_CROMOS_ENV) as Array<keyof typeof BUNNY_CROMOS_ENV>;

export function getBunnyCromosConfig(): BunnyCromosConfig {
  return parseBunnyCromosEnv(process.env, CROMOS_KEYS);
}

/**
 * null si falta alguna variable: es el estado normal de un entorno sin
 * cromos animados (todo se ve estático y el formulario no deja elegir
 * «Animado»), así que no se registra como error.
 */
export function tryGetBunnyCromosConfig(): BunnyCromosConfig | null {
  try {
    return getBunnyCromosConfig();
  } catch (err) {
    if (err instanceof BunnyConfigError) return null;
    throw err;
  }
}
