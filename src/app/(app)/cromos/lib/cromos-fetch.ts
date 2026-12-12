import "server-only";

import { tryGetBunnyCromosConfig } from "@/lib/bunny/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStorageUrl, getThumbUrl } from "@/lib/supabase/storage";
import type { CromoDetail, CromoOwnershipState, OwnedUnique } from "@/types/cromo";
import { buildIdSlug, parseIdSlug, slugify } from "./slug";
import { sortCromosDefault } from "./sort";
import { buildCromoVideoUrls } from "./videoUrls";
import { isVisibleInAlbum } from "./visibility";

interface CromoQueryRow {
  id: number;
  name: string;
  number: number;
  variant: number;
  description: string | null;
  copies: number;
  how_to: string | null;
  how_to_extended: string | null;
  front_img: string;
  back_img: string;
  front_bunny_video_id: string | null;
  back_bunny_video_id: string | null;
  cromo_labels: {
    has_owners: boolean;
    hide_til_registered: boolean;
    for_loukou: boolean;
    is_numberless: boolean;
  } | null;
  rarity: { id: number; name: string; icon_path: string } | null;
  category: { id: number; name: string; icon_path: string; order_number: number } | null;
  cromo_artist: Array<{ artist: { id: number; name: string; url: string | null } | null }>;
}

const CROMO_SELECT = `id, name, number, variant, description, copies, how_to, how_to_extended, front_img, back_img,
  front_bunny_video_id, back_bunny_video_id,
  cromo_labels:labels_id(has_owners, hide_til_registered, for_loukou, is_numberless),
  rarity:rarity_id(id, name, icon_path),
  category:category_id(id, name, icon_path, order_number),
  cromo_artist(artist:artist_id(id, name, url))`;

// ─── Ownership state ─────────────────────────────────────────────────────────

function computeOwnershipState(
  currentlyOwned: OwnedUnique[],
  hasEverOwned: boolean,
): CromoOwnershipState {
  if (currentlyOwned.length > 0) return "owned";
  if (hasEverOwned) return "formerly_owned";
  return "never_owned";
}

// ─── Map row → CromoDetail ───────────────────────────────────────────────────

// Vídeos de un cromo animado. Un cromo bloqueado (nadie lo ha registrado
// todavía) no lleva URL de vídeo, sin excepción por rol: en modo dios el
// superusuario lo ve con su imagen real, pero quieto.
function videoUrlsFor(
  c: CromoQueryRow,
  isImageLocked: boolean,
  cdnHostname: string | null,
): Pick<CromoDetail, "front_video" | "front_video_album" | "back_video"> {
  if (isImageLocked || !cdnHostname || !c.front_bunny_video_id || !c.back_bunny_video_id) {
    return { front_video: null, front_video_album: null, back_video: null };
  }
  const urls = buildCromoVideoUrls(cdnHostname, c.front_bunny_video_id, c.back_bunny_video_id);
  return { front_video: urls.front, front_video_album: urls.frontAlbum, back_video: urls.back };
}

function mapToDetail(
  c: CromoQueryRow,
  ownedUniques: OwnedUnique[],
  everOwnedEntry: { firstAcquiredAt: string } | undefined,
  cdnHostname: string | null,
  isUserLoukou: boolean,
): CromoDetail {
  const labels = c.cromo_labels!;
  const hasEverOwned = everOwnedEntry !== undefined;
  // isImageLocked=true cuando has_owners=false: los componentes mostrarán
  // locked.webp en lugar de las URLs reales, que se almacenan igual para
  // que el modo dios (superusuario) pueda recuperarlas. Los vídeos no.
  const isImageLocked = !labels.has_owners;

  return {
    id: c.id,
    name: c.name,
    number: c.number,
    is_numberless: labels.is_numberless,
    variant: c.variant,
    description: c.description,
    copies: c.copies,
    how_to: c.how_to,
    how_to_extended: c.how_to_extended,
    ownershipState: computeOwnershipState(ownedUniques, hasEverOwned),
    isImageLocked,
    // Las mismas reglas del álbum, pero sin la excepción de superusuario.
    superuserOnly: !isVisibleInAlbum(labels, hasEverOwned, isUserLoukou, false),
    firstAcquiredAt: everOwnedEntry?.firstAcquiredAt ?? null,
    userOwnedUniques: ownedUniques,
    front_img: getStorageUrl(c.front_img),
    front_thumb: getThumbUrl(c.front_img),
    back_img: getStorageUrl(c.back_img),
    ...videoUrlsFor(c, isImageLocked, cdnHostname),
    rarity: c.rarity
      ? { id: c.rarity.id, name: c.rarity.name, icon_path: getStorageUrl(c.rarity.icon_path) }
      : null,
    category: c.category
      ? {
          id: c.category.id,
          name: c.category.name,
          icon_path: getStorageUrl(c.category.icon_path),
          order_number: c.category.order_number,
        }
      : null,
    artists: c.cromo_artist
      .map((ca) => ca.artist)
      .filter((a): a is { id: number; name: string; url: string | null } => a !== null),
  };
}

// ─── DB queries ───────────────────────────────────────────────────────────────

async function fetchRawCromoRows(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<CromoQueryRow[]> {
  const { data, error } = await supabase
    .from("cromo")
    .select(CROMO_SELECT)
    .order("number", { ascending: true })
    .order("variant", { ascending: true })
    .returns<CromoQueryRow[]>();

  if (error) throw new Error(`Error cargando cromos: ${error.message}`);
  return data ?? [];
}

// Retorna Map<cromo_id, OwnedUnique[]> — copias que el usuario posee ACTUALMENTE.
// `inTradeIds` marca las copias ya comprometidas en un intercambio abierto.
async function fetchUserOwnedUniquesMap(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  inTradeIds: Set<number>,
): Promise<Map<number, OwnedUnique[]>> {
  type Row = { unique_cromo: { id: number; copy_number: number; cromo_id: number } | null };
  const { data } = await supabase
    .from("unique_ownership")
    .select("unique_cromo!inner(id, copy_number, cromo_id)")
    .eq("user_id", userId)
    .eq("is_current_owner", true)
    .returns<Row[]>();

  const map = new Map<number, OwnedUnique[]>();
  for (const row of data ?? []) {
    const uc = row.unique_cromo;
    if (!uc) continue;
    const list = map.get(uc.cromo_id) ?? [];
    list.push({
      uniqueId: uc.id,
      copyNumber: uc.copy_number,
      inTrade: inTradeIds.has(uc.id),
    });
    map.set(uc.cromo_id, list);
  }
  // unique_ownership no garantiza orden: sin esto los botones de "Copias"
  // salían en orden de registro. El usuario los espera numéricos.
  for (const list of map.values()) list.sort((a, b) => a.copyNumber - b.copyNumber);
  return map;
}

// Retorna el set de unique_ids del usuario que ya están dentro de algún
// trade_offer cuyo trade siga abierto (is_mutual_agreement = false).
async function fetchUserInTradeUniqueIds(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
): Promise<Set<number>> {
  const { data } = await supabase
    .from("trade_unique")
    .select("unique_id, trade_offer!inner(user_id, trade:trade_id!inner(is_mutual_agreement))")
    .eq("trade_offer.user_id", userId)
    .eq("trade_offer.trade.is_mutual_agreement", false)
    .returns<Array<{ unique_id: number }>>();

  const set = new Set<number>();
  for (const row of data ?? []) set.add(row.unique_id);
  return set;
}

// Retorna Map<cromo_id, { firstAcquiredAt }> — historial completo del usuario,
// con la fecha de adquisición más antigua por cromo (unique_ownership.date_acquired).
async function fetchUserEverOwnedMap(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
): Promise<Map<number, { firstAcquiredAt: string }>> {
  type Row = { date_acquired: string | null; unique_cromo: { cromo_id: number } | null };
  const { data } = await supabase
    .from("unique_ownership")
    .select("date_acquired, unique_cromo!inner(cromo_id)")
    .eq("user_id", userId)
    .order("date_acquired", { ascending: true })
    .returns<Row[]>();

  const map = new Map<number, { firstAcquiredAt: string }>();
  for (const row of data ?? []) {
    const cromoId = row.unique_cromo?.cromo_id;
    if (cromoId != null && !map.has(cromoId) && row.date_acquired) {
      map.set(cromoId, { firstAcquiredAt: row.date_acquired });
    }
  }
  return map;
}

// ─── Shared fetch helper ──────────────────────────────────────────────────────

async function fetchAlbumContext() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user?.id;

  const [rows, inTradeIds, everOwnedMap, loukou, superuser] = await Promise.all([
    fetchRawCromoRows(supabase),
    userId
      ? fetchUserInTradeUniqueIds(supabase, userId)
      : Promise.resolve(new Set<number>()),
    userId
      ? fetchUserEverOwnedMap(supabase, userId)
      : Promise.resolve(new Map<number, { firstAcquiredAt: string }>()),
    userId
      ? supabase.rpc("is_loukou").then((r) => Boolean(r.data))
      : Promise.resolve(false),
    userId
      ? supabase.rpc("is_superuser").then((r) => Boolean(r.data))
      : Promise.resolve(false),
  ]);

  const ownedMap = userId
    ? await fetchUserOwnedUniquesMap(supabase, userId, inTradeIds)
    : new Map<number, OwnedUnique[]>();

  // Sin biblioteca de cromos configurada, todos los cromos se ven estáticos.
  const cdnHostname = tryGetBunnyCromosConfig()?.cdnHostname ?? null;

  return { rows, ownedMap, everOwnedMap, loukou, superuser, cdnHostname };
}

// ─── API pública ──────────────────────────────────────────────────────────────

export async function fetchAllCromos(): Promise<{ cromos: CromoDetail[]; isSuperuser: boolean }> {
  const { rows, ownedMap, everOwnedMap, loukou, superuser, cdnHostname } =
    await fetchAlbumContext();

  const cromos = rows
    .filter((c) => {
      if (!c.cromo_labels) return false;
      return isVisibleInAlbum(c.cromo_labels, everOwnedMap.has(c.id), loukou, superuser);
    })
    .map((c) =>
      mapToDetail(c, ownedMap.get(c.id) ?? [], everOwnedMap.get(c.id), cdnHostname, loukou),
    );

  return { cromos, isSuperuser: superuser };
}

export interface CromoNavigation {
  cromo: CromoDetail;
  prev: { idSlug: string } | null;
  next: { idSlug: string } | null;
}

export async function fetchCromoWithNeighbors(
  idSlug: string,
): Promise<CromoNavigation | null> {
  const parsed = parseIdSlug(idSlug);
  if (!parsed) return null;

  const { rows, ownedMap, everOwnedMap, loukou, superuser, cdnHostname } =
    await fetchAlbumContext();

  const albumList = sortCromosDefault(
    rows
      .filter((c) => {
        if (!c.cromo_labels) return false;
        return isVisibleInAlbum(c.cromo_labels, everOwnedMap.has(c.id), loukou, superuser);
      })
      .map((c) =>
        mapToDetail(c, ownedMap.get(c.id) ?? [], everOwnedMap.get(c.id), cdnHostname, loukou),
      ),
  );

  const albumIdx = albumList.findIndex((c) => c.id === parsed.id);
  if (albumIdx < 0) return null;

  const cromo = albumList[albumIdx];
  if (slugify(cromo.name) !== parsed.slug) return null;

  return {
    cromo,
    prev:
      albumIdx > 0
        ? { idSlug: buildIdSlug(albumList[albumIdx - 1].id, albumList[albumIdx - 1].name) }
        : null,
    next:
      albumIdx < albumList.length - 1
        ? { idSlug: buildIdSlug(albumList[albumIdx + 1].id, albumList[albumIdx + 1].name) }
        : null,
  };
}
