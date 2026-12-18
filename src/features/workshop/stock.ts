/** Mismo criterio en Materiales, Lubricantes y el cierre de órdenes. */
export function stockStatus(stock: number): 'ok' | 'bajo' | 'agotado' {
  if (stock <= 0) return 'agotado';
  if (stock < 5) return 'bajo';
  return 'ok';
}

export function formatDateTime(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}
