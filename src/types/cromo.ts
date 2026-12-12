export interface CromoLabels {
  has_owners: boolean;
  hide_til_registered: boolean;
  for_loukou: boolean;
}

export interface Cromo {
  id: number;
  name: string;
  number: number;
  variant: number;
  front_img: string;
}

export interface CromoRow extends Cromo {
  cromo_labels: CromoLabels | null;
}

export interface Category {
  id: number;
  name: string;
  icon_path: string;       // URL resuelta
  order_number: number;
}

export interface Rarity {
  id: number;
  name: string;
  icon_path: string;       // URL resuelta
}

export type SortBy =
  | 'number'        // Categoría(Asc) > Número(Asc)
  | 'rarity_asc'    // Rareza(Asc) > Categoría(Asc) > Número(Asc)
  | 'rarity_desc'   // Rareza(Desc) > Categoría(Asc) > Número(Asc)
  | 'name_asc'      // Nombre(Asc)
  | 'name_desc';    // Nombre(Desc)

export interface OwnedUnique {
  uniqueId: number;
  copyNumber: number;
  // true si la copia ya está comprometida en un intercambio abierto
  // (trade con is_mutual_agreement = false) del usuario.
  inTrade: boolean;
}

// 'owned'          → user currently has at least one copy
// 'formerly_owned'  → user had it at some point but no longer does
// 'never_owned'     → user has never had this cromo (but it is visible to them)
export type CromoOwnershipState = 'owned' | 'formerly_owned' | 'never_owned';

export interface CromoDetail {
  id: number;
  name: string;
  // Siempre presente: ordena el álbum aunque el cromo no lo muestre.
  number: number;
  // cromo_labels.is_numberless: true → la UI de usuario no muestra `number`.
  is_numberless: boolean;
  variant: number;
  description: string | null;
  copies: number;
  how_to: string | null;
  how_to_extended: string | null;
  front_img: string;       // URL resuelta (full)
  front_thumb: string;     // URL resuelta (thumbnail ~400px)
  back_img: string;        // URL resuelta (full)
  // Vídeos de un cromo animado (CDN de Bunny). null si el cromo es estático,
  // está bloqueado (has_owners = false, sin excepción por rol) o el entorno
  // no tiene la biblioteca de cromos configurada.
  front_video: string | null;        // anverso, detalle (original)
  front_video_album: string | null;  // anverso, hover del álbum (versión ligera)
  back_video: string | null;         // dorso, detalle (original)
  ownershipState: CromoOwnershipState;
  // true cuando has_owners=false: muestra locked.webp en lugar de la imagen real
  isImageLocked: boolean;
  // true si el usuario solo ve este cromo por ser superusuario: un
  // hide_til_registered que no ha registrado o un for_loukou sin ser loukou.
  // La búsqueda por artista lo deja fuera. Para los demás usuarios siempre es
  // false: a ellos esos cromos ni les llegan.
  superuserOnly: boolean;
  // Fecha de la primera vez que el usuario obtuvo este cromo (null si nunca lo ha tenido)
  firstAcquiredAt: string | null;
  // Uniques que el usuario logueado posee actualmente de este cromo.
  // Vacío si no posee ninguno o si la llamada no tiene contexto de usuario.
  userOwnedUniques: OwnedUnique[];
  rarity: { id: number; name: string; icon_path: string } | null;
  category: { id: number; name: string; icon_path: string; order_number: number } | null;
  artists: Array<{ id: number; name: string; url: string | null }>;
}

export interface User {
  id: number;
  name: string;
}