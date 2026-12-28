/** Estados cerrados de solicitudes: ocultos por defecto en listas (ver «Mostrar finalizadas»). */
export const FINAL_REQUEST_STATUSES = [
  'rechazada',
  'rechazado_gerencia',
  'rechazada_gerencia',
  'finalizada',
  'cancelada',
];

export const isActiveRequestStatus = (status: string) =>
  !FINAL_REQUEST_STATUSES.includes(status);

/** Aprobadas que todavía no han cerrado el trámite. */
export const isApprovedActiveRequestStatus = (status: string) =>
  ['autorizada_secretaria', 'aprobado_gerencia', 'aprobada', 'en_ruta', 'aprobada_secretaria', 'asignada'].includes(status);
