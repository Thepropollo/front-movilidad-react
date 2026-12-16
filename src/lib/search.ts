/**
 * Normaliza texto para comparaciones de búsqueda: sin tildes y en minúsculas.
 * Helper puro (sin dependencia de React).
 */
export function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/**
 * Cada palabra de `query` (sin tildes, sin mayúsculas) debe aparecer en alguno
 * de los campos. Query vacía o solo espacios → true.
 */
export function matchesSearchTerms(query: string, fields: unknown[]): boolean {
  const terms = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = fields.map(normalizeSearchText).join(' ');
  return terms.every((term) => haystack.includes(term));
}
