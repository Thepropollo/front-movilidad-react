/**
 * Helpers puros para los filtros de `SearchableSelect` (estado, destino, ...).
 * Sin dependencia de React.
 */

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * Valores distintos y no vacíos de un campo de los datos, ordenados por
 * etiqueta. `toLabel` permite mostrar una etiqueta legible, por ejemplo
 * `(v) => labelOf(REQUEST_STATUS_LABEL, v)`.
 */
export function distinctFilterOptions<T>(
  items: readonly T[],
  pick: (item: T) => string | null | undefined,
  toLabel: (value: string) => string = (value) => value
): FilterOption[] {
  const values = new Set<string>();
  for (const item of items) {
    const value = pick(item);
    if (value) values.add(value);
  }
  return Array.from(values, (value) => ({ value, label: toLabel(value) })).sort(
    (a, b) => a.label.localeCompare(b.label, 'es')
  );
}
