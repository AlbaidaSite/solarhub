import type { Metadata } from "next";
import { requireStaff } from "../lib/auth";
import StaffPageShell from "../components/StaffPageShell";
import { PendingRequestsTable, type PendingRow } from "./components/RequestsAdminList";
import DeletionsAdminList, { type PendingDeletionRow } from "./components/DeletionsAdminList";
import { latestDeniedRequests, type RequestSummary } from "./lib/deniedRequests";
import PendingBadge from "@/components/ui/PendingBadge";
import { deletionDaysLeft, deletionDeadline, formatDeletionDate } from "@/lib/accountDeletion";
import UsersAdminList, { type UserRow } from "./components/UsersAdminList";

export const metadata: Metadata = { title: "Staff · Perfil | SolarHub" };

export default async function StaffPerfilPage() {
  const supabase = await requireStaff();

  const [
    { data: pending },
    { data: users },
    { data: isSuperuser },
    { data: deletions, error: deletionsError },
    { data: requests, error: requestsError },
  ] = await Promise.all([
    supabase.rpc("get_pending_requests_staff"),
    supabase.rpc("get_all_users_staff"),
    supabase.rpc("is_superuser"),
    supabase.rpc("get_pending_deletions_staff"),
    // La más reciente primero: solo cuenta la última de cada usuario.
    supabase
      .from("request")
      .select("user_id, is_approved, request_date")
      .order("id", { ascending: false })
      .returns<RequestSummary[]>(),
  ]);
  if (requestsError) console.error("Error loading requests:", requestsError.message);
  const deniedRequests = latestDeniedRequests(requests ?? []);

  const now = new Date();
  const deletionRows = ((deletions ?? []) as PendingDeletionRow[]).map((r) => ({
    ...r,
    deadline: formatDeletionDate(deletionDeadline(r.requested_at)),
    daysLeft: deletionDaysLeft(r.requested_at, now),
  }));
  const userRows = (users ?? []) as UserRow[];

  return (
    <StaffPageShell title="Perfil">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-white/80 flex items-center gap-2">
          Solicitudes de borrado de datos
          <PendingBadge count={deletionRows.length} label="pendientes" />
        </h2>
        {deletionsError ? (
          <p role="alert" className="text-red-400 text-sm">
            No se pudieron cargar las solicitudes de borrado: {deletionsError.message}
          </p>
        ) : (
          <DeletionsAdminList rows={deletionRows} isSuperuser={Boolean(isSuperuser)} />
        )}
      </section>

      <hr className="border-white/10" />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-white/80">Solicitudes pendientes</h2>
        <PendingRequestsTable rows={(pending ?? []) as PendingRow[]} />
      </section>

      <hr className="border-white/10" />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-white/80">Usuarios</h2>
        {/* La lista guarda sus filas en estado: la key la rehace al borrar una cuenta. */}
        <UsersAdminList
          key={userRows.length}
          rows={userRows}
          deniedRequests={deniedRequests}
          isSuperuser={Boolean(isSuperuser)}
        />
      </section>
    </StaffPageShell>
  );
}
