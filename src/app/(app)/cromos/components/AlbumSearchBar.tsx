"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { Brush, Search } from "lucide-react";
import AuroraField from "@/components/ui/AuroraField";
import { matchesSearch } from "@/lib/searchText";
import type { ArtistOption } from "../lib/artists";

export type SearchMode = "name" | "artist";

export interface AlbumSearchBarProps {
  mode: SearchMode;
  onModeToggle: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  artists: ArtistOption[];
  selectedArtistId: number | null;
  onArtistSelect: (artist: ArtistOption) => void;
}

// Barra de búsqueda del álbum, con dos modos que alterna el botón de la
// derecha:
//   · «Buscar»: el texto filtra los cromos por nombre (lo hace AlbumGrid).
//   · «Buscar por artista»: el texto filtra un desplegable de artistas; al
//     elegir uno, AlbumGrid enseña todos sus cromos.
// AlbumFilters la pinta dos veces (escritorio y panel móvil). Si el
// desplegable está abierto es estado de cada copia; lo demás vive en AlbumGrid.
export default function AlbumSearchBar({
  mode,
  onModeToggle,
  query,
  onQueryChange,
  artists,
  selectedArtistId,
  onArtistSelect,
}: AlbumSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const isArtistMode = mode === "artist";
  const label = isArtistMode ? "Buscar por artista" : "Buscar";
  const toggleLabel = isArtistMode ? "Buscar por nombre" : "Buscar por artista";

  // Con un artista elegido, el texto es su nombre: al reabrir el desplegable
  // se ven todos los artistas, no solo ese.
  const filterText = selectedArtistId !== null ? "" : query;
  const options = useMemo(
    () => artists.filter((a) => matchesSearch(filterText, [a.name])),
    [artists, filterText],
  );
  const showList = isArtistMode && isOpen;
  const optionId = (i: number) => `${listboxId}-${i}`;

  const openList = () => {
    setIsOpen(true);
    setActiveIndex(-1);
  };
  const closeList = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const selectArtist = (artist: ArtistOption) => {
    onArtistSelect(artist);
    closeList();
  };

  // El foco va antes que el estado: enfocar dispara onFocus con el modo
  // anterior, y así manda lo que se fija después.
  const handleToggle = () => {
    inputRef.current?.focus();
    onModeToggle();
    if (isArtistMode) closeList();
    else openList();
  };

  const moveActive = (delta: 1 | -1) => {
    const count = options.length;
    if (count === 0) return;
    const next =
      !showList || activeIndex < 0
        ? delta > 0 ? 0 : count - 1
        : (activeIndex + delta + count) % count;
    setIsOpen(true);
    setActiveIndex(next);
    const el = listRef.current?.children[next] as HTMLElement | undefined;
    el?.scrollIntoView?.({ block: "nearest" });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isArtistMode) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" && showList) {
      // Intro elige el artista resaltado o, si se ha escrito algo, el primero.
      const index = activeIndex >= 0 ? activeIndex : filterText.trim() ? 0 : -1;
      if (options[index]) {
        e.preventDefault();
        selectArtist(options[index]);
      }
    } else if (e.key === "Escape" && showList) {
      // Sin esto, Escape en un input de búsqueda además borra el texto.
      e.preventDefault();
      closeList();
    }
  };

  // Se cierra al salir el foco de la barra (botón y desplegable incluidos).
  const handleBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) closeList();
  };

  const toggleButton = (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={handleToggle}
      aria-label={toggleLabel}
      title={toggleLabel}
      className="shrink-0 text-zinc-400 hover:text-amber-300 transition-colors duration-200 cursor-pointer"
    >
      {isArtistMode ? <Search size={16} strokeWidth={2.5} /> : <Brush size={16} strokeWidth={2.5} />}
    </button>
  );

  return (
    <div className="relative" onBlur={handleBlur}>
      <AuroraField
        ref={inputRef}
        size="sm"
        type="search"
        value={query}
        onChange={(e) => {
          onQueryChange(e.target.value);
          if (isArtistMode) openList();
        }}
        onFocus={() => {
          if (isArtistMode) openList();
        }}
        onClick={() => {
          if (isArtistMode && !isOpen) openList();
        }}
        onKeyDown={handleKeyDown}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        icon={isArtistMode ? <Brush size={16} strokeWidth={2.5} /> : <Search size={16} strokeWidth={2.5} />}
        iconPosition="left"
        trailing={toggleButton}
        // «Buscar por artista» no cabe a 14px en la barra de escritorio: baja a
        // 12px y, con el campo vacío, se quita el hueco que reserva el navegador
        // para la X de borrar (vuelve al escribir).
        className={
          isArtistMode
            ? "placeholder:text-xs [&:placeholder-shown::-webkit-search-cancel-button]:hidden"
            : ""
        }
        {...(isArtistMode && {
          role: "combobox",
          "aria-autocomplete": "list" as const,
          "aria-expanded": showList,
          "aria-controls": listboxId,
          "aria-activedescendant":
            showList && activeIndex >= 0 ? optionId(activeIndex) : undefined,
        })}
      />

      {showList && (
        <div className="absolute z-30 left-0 right-0 top-full mt-2 rounded-lg bg-zinc-900 border border-white/15 shadow-lg">
          {options.length === 0 ? (
            <p className="px-3 py-2 text-sm text-white/40">Sin resultados</p>
          ) : (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label="Artistas"
              className="max-h-64 overflow-y-auto py-1 scrollbar-clean"
            >
              {options.map((artist, i) => {
                const isSelected = artist.id === selectedArtistId;
                return (
                  <li
                    key={artist.id}
                    id={optionId(i)}
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => selectArtist(artist)}
                    className={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                      i === activeIndex ? "bg-white/10" : ""
                    } ${isSelected ? "text-amber-200" : "text-white/80"}`}
                  >
                    {artist.name}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
