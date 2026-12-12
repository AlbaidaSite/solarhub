// Lectura y validación de las variables de Bunny. Puro (recibe el objeto
// env): lo usan config.ts (servidor, con server-only) y los scripts de
// scripts/bunny/, que no pueden importar server-only.

export const BUNNY_ENV = {
  libraryId: "BUNNY_STREAM_LIBRARY_ID",
  apiKey: "BUNNY_STREAM_API_KEY",
  readonlyApiKey: "BUNNY_STREAM_READONLY_API_KEY",
  tokenKey: "BUNNY_STREAM_TOKEN_KEY",
  cdnHostname: "NEXT_PUBLIC_BUNNY_CDN_HOSTNAME",
} as const;

export type BunnyEnvKey = keyof typeof BUNNY_ENV;

// Biblioteca aparte para los vídeos de los cromos animados. Sin estas
// variables la app funciona igual, con todos los cromos estáticos.
export const BUNNY_CROMOS_ENV = {
  libraryId: "BUNNY_CROMOS_LIBRARY_ID",
  apiKey: "BUNNY_CROMOS_API_KEY",
  cdnHostname: "BUNNY_CROMOS_CDN_HOSTNAME",
} as const;

export type BunnyCromosEnvKey = keyof typeof BUNNY_CROMOS_ENV;

export class BunnyConfigError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) {
    super(`Faltan variables de entorno de Bunny: ${missing.join(", ")}`);
    this.name = "BunnyConfigError";
    this.missing = missing;
  }
}

function readEnvMap<M extends Record<string, string>, K extends keyof M>(
  env: Record<string, string | undefined>,
  map: M,
  keys: readonly K[],
): Record<K, string> {
  const missing: string[] = [];
  const result = {} as Record<K, string>;
  for (const key of keys) {
    const value = env[map[key]]?.trim();
    if (!value) missing.push(map[key]);
    else result[key] = value;
  }
  if (missing.length > 0) throw new BunnyConfigError(missing);
  return result;
}

/** Devuelve las claves pedidas; lanza BunnyConfigError con todas las que falten. */
export function parseBunnyEnv<K extends BunnyEnvKey>(
  env: Record<string, string | undefined>,
  keys: readonly K[],
): Record<K, string> {
  return readEnvMap(env, BUNNY_ENV, keys);
}

/** Igual que parseBunnyEnv, para la biblioteca de cromos. */
export function parseBunnyCromosEnv<K extends BunnyCromosEnvKey>(
  env: Record<string, string | undefined>,
  keys: readonly K[],
): Record<K, string> {
  return readEnvMap(env, BUNNY_CROMOS_ENV, keys);
}
