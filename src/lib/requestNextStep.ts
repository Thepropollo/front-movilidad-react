/** Mensaje orientativo; la autorización de cada operación sigue en el servidor. */
export function requestNextStep(request: {
  status: string;
  route_sheet?: { trip_status?: string | null; driver_response?: string | null } | null;
}): string {
  if (['rechazada', 'rechazado', 'rechazada_gerencia', 'rechazado_gerencia'].includes(request.status)) return 'Solicitud rechazada: revise la observación del responsable.';
  if (request.status === 'cancelada') return 'Solicitud cancelada.';
  const sheet = request.route_sheet;
  if (sheet?.trip_status === 'finalizado' || request.status === 'finalizada') return 'Viaje finalizado. Consulte los documentos de cierre.';
  if (sheet?.trip_status === 'pendiente_feedback') return 'Llegada registrada. Secretaría debe revisar la liquidación y el cierre; los participantes aceptados pueden evaluar el viaje.';
  if (sheet?.trip_status === 'en_ruta') return 'Viaje en curso: al retorno, el personal autorizado de taller debe registrar la recepción de llegada.';
  if (sheet?.driver_response === 'rechazado') return 'Secretaría debe revisar el rechazo y reasignar los recursos.';
  if (sheet?.driver_response === 'aceptado') return 'El personal autorizado de taller debe realizar la inspección y registrar el acta de salida.';
  if (sheet) return 'El conductor debe aceptar o rechazar la asignación.';
  if (request.status === 'pendiente_secretaria') return 'Secretaría debe revisar y autorizar la solicitud.';
  if (request.status === 'pendiente_gerencia') return 'Gerencia Administrativa debe revisar la solicitud.';
  if (['autorizada_secretaria', 'aprobado_gerencia', 'aprobada', 'pendiente'].includes(request.status)) return 'Secretaría debe asignar un vehículo y un conductor.';
  return 'Consulte el historial para conocer el siguiente paso.';
}
