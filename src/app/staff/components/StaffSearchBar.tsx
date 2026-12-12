"use client";

import { useRef } from "react";
import { Search, X } from "lucide-react";

interface StaffSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

// Barra de búsqueda de los listados de staff. Controlada: el filtrado lo
// hace el componente padre (ver matchesSearch en @/lib/searchText).
// Escape o la X vacían la búsqueda.
export default function StaffSearchBar({
  value,
  onChange,
  placeholder,
}: StaffSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const clear = () => {
    onChange("");
    inputRef.current?.focus();
  };

  return (
    <div
      role="search"
      className="flex items-center gap-2 w-full sm:max-w-sm rounded-xl bg-white/5 border border-white/15 px-3 py-2 focus-within:border-amber-300 transition-colors"
    >
      <Search size={16} className="text-white/50 shrink-0" aria-hidden />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) clear();
        }}
        placeholder={placeholder}
        aria-label="Buscar"
        autoComplete="off"
        spellCheck={false}
        className="flex-1 min-w-0 bg-transparent outline-none text-sm text-white placeholder-white/40"
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label="Limpiar búsqueda"
          title="Limpiar búsqueda"
          className="p-0.5 rounded-full text-white/50 hover:text-amber-300 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
