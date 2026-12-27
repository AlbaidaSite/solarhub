"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import AdminTable, { type ColumnDef } from "../../components/AdminTable";
import { RowActions } from "../../components/RowActions";
import { daysLeftLabel } from "@/lib/accountDeletion";
import { executeDeletionAction } from "../deletionActions";

/** Fila tal cual la devuelve get_pending_deletions_staff. */
export interface PendingDeletionRow {
  id: number;
  user_id: string;
  channel: "APP" | "STAFF";
  requested_at: string;
  username: string;
  name: string;
  email: string;
  is_superuser: boolean;
  cromo_count: number;
  pin_count: number;
  event_titles: string[];
}

// Fechas ya resueltas en el servidor: así no dependen del reloj ni de la
// zona horaria del navegador.
export interface DeletionRow extends PendingDeletionRow {
  deadline: string;
  daysLeft: number;
}

function daysLeftClass(days: number): string {
  if (days < 0) return "text-red-400 font-semibold";
  if (days <= 7) return "text-amber-300 font-semibold";
  return "text-white/70";
}

function ExecutePopup({ row, onClose }: { row: DeletionRow; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      const res = await executeDeletionAction(row.id, typed);
      if (res.ok) setDone(true);
      else setError(res.error);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={() => !isPending && !done && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Borrar datos"
        className="bg-zinc-900 border border-white/15 rounded-2xl p-6 max-w-md w-full mx-4 max-h-[90dvh] overflow-y-auto flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {done ? (
          <>
            <p className="text-white font-semibold text-center">Cuenta borrada</p>
            <p className="text-white/70 text-sm text-center leading-relaxed">
              Si quieres avisar a esta persona, hazlo ahora: su correo desaparecerá al cerrar.
            </p>
            <a
              href={`mailto:${row.email}?subject=${encodeURIComponent("SolarHub")}&body=${encodeURIComponent(
                "Hemos borrado tu cuenta de SolarHub y los datos asociados.",
              )}`}
              className="text-amber-300 hover:underline text-center break-all"
            >
              {row.email}
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </>
        ) : (
          <>
            <p className="text-white font-semibold text-center">
              Borrar los datos de @{row.username}
            </p>
            <p className="text-white/70 text-sm leading-relaxed">
              Se borrarán la cuenta, el perfil, sus intercambios, {row.cromo_count} cromos
              registrados y {row.pin_count} pines con sus fotos y vídeos. No se puede deshacer.
            </p>
            {row.event_titles.length > 0 && (
              <div className="text-sm text-amber-200/90 leading-relaxed">
                <p>
                  Estos eventos se conservarán sin autor. Si alguno identifica a la persona (por
                  ejemplo, su cumpleaños), bórralo antes desde Eventos:
                </p>
                <ul className="list-disc list-inside mt-1 max-h-32 overflow-y-auto">
                  {row.event_titles.map((title, i) => (
                    <li key={i}>{title}</li>
                  ))}
                </ul>
              </div>
            )}
            <label className="flex flex-col gap-2 text-sm text-white/70">
              Escribe «{row.username}» para confirmar
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={isPending}
                autoComplete="off"
                className="bg-transparent border border-white/30 rounded-lg p-2 text-white focus:outline-none focus:border-amber-300"
              />
            </label>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="flex-1 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isPending || typed.trim() !== row.username}
                className="flex-1 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isPending ? "Borrando…" : "Borrar datos"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function DeletionsAdminList({
  rows,
  isSuperuser,
}: {
  rows: DeletionRow[];
  isSuperuser: boolean;
}) {
  const [target, setTarget] = useState<DeletionRow | null>(null);

  const columns: ColumnDef<DeletionRow>[] = [
    { header: "Nombre", cell: (r) => r.name },
    {
      header: "Usuario",
      cell: (r) => <span className="text-white/70">@{r.username}</span>,
    },
    {
      header: "Correo",
      cell: (r) => <span className="text-white/70">{r.email}</span>,
    },
    {
      header: "Origen",
      cell: (r) => (
        <span className="text-white/70">{r.channel === "APP" ? "App" : "Staff"}</span>
      ),
    },
    {
      header: "Fecha límite",
      cell: (r) => (
        <span className={daysLeftClass(r.daysLeft)}>
          {r.deadline} · {daysLeftLabel(r.daysLeft)}
        </span>
      ),
    },
  ];

  return (
    <>
      <AdminTable<DeletionRow>
        rows={rows}
        getRowKey={(r) => r.id}
        columns={columns}
        rowClassName={() => "bg-black hover:bg-zinc-900"}
        rowActions={
          isSuperuser
            ? (row) => (
                <RowActions>
                  <button
                    type="button"
                    title={
                      row.is_superuser
                        ? "Es superusuario: retírale antes el rol en Supabase"
                        : "Borrar datos"
                    }
                    disabled={row.is_superuser}
                    onClick={() => setTarget(row)}
                    className="p-1.5 rounded-lg text-white/50 hover:text-red-400 hover:bg-red-400/10 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={16} strokeWidth={2} />
                  </button>
                </RowActions>
              )
            : undefined
        }
        emptyMessage="No hay solicitudes de borrado."
      />
      {target && <ExecutePopup row={target} onClose={() => setTarget(null)} />}
    </>
  );
}
