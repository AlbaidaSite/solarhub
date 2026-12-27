// Plazo para tramitar una solicitud de borrado de datos. Es un compromiso
// con el usuario, no un temporizador: nada se borra solo, lo ejecuta un
// superuser desde /staff/perfil.

export const DELETION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function deletionDeadline(requestedAt: string): Date {
  return new Date(new Date(requestedAt).getTime() + DELETION_DAYS * DAY_MS);
}

/** Días que quedan, redondeando hacia abajo. Negativo si ya ha vencido. */
export function deletionDaysLeft(requestedAt: string, now: Date): number {
  return Math.floor((deletionDeadline(requestedAt).getTime() - now.getTime()) / DAY_MS);
}

export function daysLeftLabel(days: number): string {
  if (days < 0) return "Vencida";
  if (days === 0) return "Vence en menos de un día";
  return days === 1 ? "Queda 1 día" : `Quedan ${days} días`;
}

// Zona fija: el servidor corre en UTC y no debe mostrar otro día.
export function formatDeletionDate(date: Date): string {
  return date.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  });
}
