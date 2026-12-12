// Búsqueda de texto para listados filtrados en cliente.

// Quita tildes y diéresis y pasa a minúsculas, para que «garcia» encuentre
// «García». Ojo: también convierte la «ñ» en «n».
export function normalizeSearchText(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// true si la consulta aparece dentro de alguno de los campos. Una consulta
// vacía (o solo espacios) coincide con todo; los campos nulos se ignoran.
export function matchesSearch(
  query: string,
  fields: ReadonlyArray<string | null | undefined>,
): boolean {
  const needle = normalizeSearchText(query.trim());
  if (!needle) return true;
  return fields.some(
    (field) => field != null && normalizeSearchText(field).includes(needle),
  );
}
