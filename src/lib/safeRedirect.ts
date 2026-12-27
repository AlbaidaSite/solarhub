/**
 * Destino tras el login. Solo acepta rutas de la propia web: el parámetro
 * viene en la URL y un enlace manipulado podría llevar a otro sitio o
 * ejecutar código («javascript:…»).
 */
export function safeRedirect(target: string | null, origin: string): string {
  if (!target?.startsWith("/")) return "/";
  try {
    const url = new URL(target, origin);
    return url.origin === origin ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
