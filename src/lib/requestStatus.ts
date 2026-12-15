/** Estados cerrados de solicitudes: ocultos por defecto en listas (ver «Mostrar finalizadas»). */
export const FINAL_REQUEST_STATUSES = [
  'rechazada',
  'rechazado_rectorado',
  'rechazada_rectorado',
  'finalizada',
  'cancelada',
];

export const isActiveRequestStatus = (status: string) =>
  !FINAL_REQUEST_STATUSES.includes(status);
