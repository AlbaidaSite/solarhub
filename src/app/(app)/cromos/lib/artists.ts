import type { CromoDetail } from "@/types/cromo";

export interface ArtistOption {
  id: number;
  name: string;
  cromoCount: number;
}

type ArtistSearchCromo = Pick<CromoDetail, "artists" | "superuserOnly">;

// La búsqueda por artista respeta las reglas de visibilidad del álbum
// (visibility.ts) para todos, también para el superusuario y en modo dios:
// ni los hide_til_registered sin registrar ni los for_loukou de quien no es
// loukou salen en el desplegable, cuentan para su orden o se ven al elegir
// un artista.
export function matchesArtist(cromo: ArtistSearchCromo, artistId: number): boolean {
  return !cromo.superuserOnly && cromo.artists.some((a) => a.id === artistId);
}

// Artistas del buscador «Buscar por artista»: primero los que más cromos
// tienen y, a igualdad, por nombre.
export function buildArtistOptions(
  cromos: ReadonlyArray<ArtistSearchCromo>,
): ArtistOption[] {
  const byId = new Map<number, ArtistOption>();
  for (const cromo of cromos) {
    if (cromo.superuserOnly) continue;
    for (const artist of cromo.artists) {
      const option = byId.get(artist.id);
      if (option) option.cromoCount += 1;
      else byId.set(artist.id, { id: artist.id, name: artist.name, cromoCount: 1 });
    }
  }
  return [...byId.values()].sort(
    (a, b) => b.cromoCount - a.cromoCount || a.name.localeCompare(b.name, "es"),
  );
}
