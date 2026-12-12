"use client";

import { useState } from "react";
import AdminTable from "../../components/AdminTable";
import { DeleteButton, EditLink, RowActions } from "../../components/RowActions";
import StaffSearchBar from "../../components/StaffSearchBar";
import { useConfirmDelete } from "@/components/ui/useConfirmDelete";
import { matchesSearch } from "@/lib/searchText";
import { deleteCromoAction } from "../actions";

interface CromoRow {
  id: number;
  name: string;
  number: number;
  variant: number;
  category: { name: string } | null;
}

export default function CromoAdminList({ cromos: initial }: { cromos: CromoRow[] }) {
  const [cromos, setCromos] = useState<CromoRow[]>(initial);
  const [query, setQuery] = useState("");

  const { openDelete, dialog } = useConfirmDelete<number>({
    itemLabel: "cromo",
    action: deleteCromoAction,
    onSuccess: (id) => setCromos((prev) => prev.filter((c) => c.id !== id)),
  });

  const visible = cromos.filter((c) => matchesSearch(query, [c.name]));

  return (
    <div className="flex flex-col gap-3">
      <StaffSearchBar
        value={query}
        onChange={setQuery}
        placeholder="Buscar cromo por nombre…"
      />
      <AdminTable<CromoRow>
        rows={visible}
        resetPageKey={query}
        getRowKey={(c) => c.id}
        columns={[
          { header: "Nombre", cell: (c) => c.name },
          { header: "Categoría", cell: (c) => c.category?.name ?? "—" },
          {
            header: "Nº",
            cell: (c) => c.number,
            align: "center",
            className: "tabular-nums",
          },
          {
            header: "Variante",
            cell: (c) => c.variant,
            align: "center",
            className: "tabular-nums",
          },
        ]}
        rowActions={(c) => (
          <RowActions>
            <EditLink href={`/staff/cromos/${c.id}`} label="Editar cromo" />
            <DeleteButton onClick={() => openDelete(c.id)} label="Eliminar cromo" />
          </RowActions>
        )}
        emptyMessage={
          query.trim() && cromos.length > 0
            ? "Ningún cromo coincide con la búsqueda."
            : "No hay cromos."
        }
      />
      {dialog}
    </div>
  );
}
