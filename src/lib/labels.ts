export const FUEL_TYPE_LABEL: Record<string, string> = {
  diesel: 'Diésel',
  extra: 'Extra',
  super: 'Súper',
};

export const TRIP_STATUS_LABEL: Record<string, string> = {
  programado: 'Programado',
  en_ruta: 'En ruta',
  pendiente_feedback: 'Pendiente de evaluación',
  finalizado: 'Finalizado',
};

export const DRIVER_RESPONSE_LABEL: Record<string, string> = {
  pendiente: 'Pendiente',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
};

export const INVITATION_STATUS_LABEL: Record<string, string> = {
  invitado: 'Pendiente',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
};

export const MOBILIZATION_TYPE_LABEL: Record<string, string> = {
  interna: 'Interna',
  externa: 'Externa',
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  emitida: 'Emitida',
  despachada: 'Despachada',
};

export const CONTRACT_TYPE_LABEL: Record<string, string> = {
  contrato: 'Contrato',
  nombramiento: 'Nombramiento',
};

export const REQUEST_STATUS_LABEL: Record<string, string> = {
  pendiente_estudiantes: 'Pendiente de estudiantes',
  pendiente: 'Pendiente',
  pendiente_secretaria: 'Pendiente de Secretaría',
  pendiente_gerencia: 'Pendiente de Gerencia Administrativa',
  autorizada_secretaria: 'Autorizada por Secretaría',
  aprobado_gerencia: 'Aprobado por Gerencia Administrativa',
  aprobada: 'Aprobada',
  en_ruta: 'En ruta',
  finalizada: 'Finalizada',
  rechazada: 'Rechazada',
  rechazado: 'Rechazado',
  rechazada_gerencia: 'Rechazada por Gerencia Administrativa',
  rechazado_gerencia: 'Rechazado por Gerencia Administrativa',
  cancelada: 'Cancelada',
};

/** Opciones canónicas de estado para filtros (sin duplicados legado por género). */
export const REQUEST_STATUS_FILTER_OPTIONS: Array<[string, string]> = [
  ['pendiente_secretaria', REQUEST_STATUS_LABEL.pendiente_secretaria],
  ['autorizada_secretaria', REQUEST_STATUS_LABEL.autorizada_secretaria],
  ['pendiente_gerencia', REQUEST_STATUS_LABEL.pendiente_gerencia],
  ['aprobado_gerencia', REQUEST_STATUS_LABEL.aprobado_gerencia],
  ['aprobada', REQUEST_STATUS_LABEL.aprobada],
  ['finalizada', REQUEST_STATUS_LABEL.finalizada],
  ['rechazada', REQUEST_STATUS_LABEL.rechazada],
];

export const COMPENSATION_STATUS_LABEL: Record<string, string> = {
  pendiente_comprobante: 'Pendiente de confirmación',
  confirmado_conductor: 'Confirmado',
  en_disputa: 'En disputa',
  verificado_movilidad: 'Verificado por Movilidad',
  pagado: 'Pagado',
};

export const ISSUE_STATUS_LABEL: Record<string, string> = {
  pendiente: 'Pendiente',
  en_revision: 'En revisión',
  solventado: 'Solventado',
};

export const MAINTENANCE_TYPE_LABEL: Record<string, string> = {
  preventivo: 'Preventivo',
  correctivo: 'Correctivo',
  cambio_aceite: 'Cambio de aceite',
};

/** Devuelve la etiqueta legible de un valor, o el valor original si no existe. */
export function labelOf(
  map: Record<string, string>,
  value?: string | null
): string {
  if (value === null || value === undefined || value === '') return '—';
  return map[value] ?? value;
}

/** Estado de la constancia de fondos (regla 7): claves de FUND_DECLARATION_STATUS_LABEL. */
export const FUND_DECLARATION_DECLARED = 'cargada';
export const FUND_DECLARATION_PENDING = 'pendiente';

export const FUND_DECLARATION_STATUS_LABEL: Record<string, string> = {
  [FUND_DECLARATION_DECLARED]: 'Constancia cargada',
  [FUND_DECLARATION_PENDING]: 'Pendiente de constancia',
};

export const FUND_DECLARATION_MISSING_MESSAGE =
  'Falta la declaración de fondos del docente';
