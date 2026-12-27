export interface RequestSummary {
  user_id: string;
  is_approved: boolean | null;
  request_date: string;
}

/** Usuario → fecha de su solicitud denegada. */
export type DeniedRequests = Record<string, string>;

// Espera las solicitudes de la más reciente a la más antigua. Solo cuenta la
// última de cada usuario: quien renovó tras una denegación no está denegado.
export function latestDeniedRequests(requests: RequestSummary[]): DeniedRequests {
  const seen = new Set<string>();
  const denied: DeniedRequests = {};
  for (const r of requests) {
    if (seen.has(r.user_id)) continue;
    seen.add(r.user_id);
    if (r.is_approved === false) denied[r.user_id] = r.request_date;
  }
  return denied;
}
