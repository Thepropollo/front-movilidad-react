import { Link } from 'react-router-dom';
import { formatTripMoment } from '@/lib/datetime';
import { DRIVER_RESPONSE_LABEL, TRIP_STATUS_LABEL, labelOf } from '@/lib/labels';

export interface ResourceAssignment {
  route_sheet_id: number;
  request_id: number;
  trip_status: string;
  driver_response: string | null;
  driver_name: string | null;
  vehicle_plate: string | null;
  origin: string | null;
  destination: string | null;
  departure_date: string | null;
  departure_time: string | null;
  return_date: string | null;
  return_time: string | null;
}

export default function ResourceAssignments({ assignments, resource, unavailable }: {
  assignments: ResourceAssignment[]; resource: 'vehicle' | 'driver'; unavailable: boolean;
}) {
  if (!assignments.length) return unavailable ? <p className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-600">
    No hay una hoja de ruta sin cerrar relacionada con este recurso. Revise su estado registrado.
  </p> : null;

  return <div className="mt-3 border-t border-slate-200 pt-3">
    <h4 className="text-xs font-bold text-slate-800 mb-2">Asignaciones sin cerrar ({assignments.length})</h4>
    <ul className="space-y-3">
      {assignments.map((assignment, index) => <li key={assignment.route_sheet_id} className="rounded-md bg-white border border-slate-200 p-3 text-xs text-slate-700">
        <details open={index === 0}>
        <summary className="cursor-pointer font-semibold text-slate-900">
          Solicitud #{assignment.request_id} · Hoja de ruta #{assignment.route_sheet_id}
          <span className="block mt-1 font-normal">{resource === 'vehicle' ? assignment.driver_name || 'Sin conductor registrado' : assignment.vehicle_plate || 'Sin vehículo registrado'} · {assignment.origin || 'Sin origen'} → {assignment.destination || 'Sin destino'}</span>
        </summary>
        <dl className="mt-2 space-y-1.5">
          <div><dt className="inline font-semibold">{resource === 'vehicle' ? 'Conductor: ' : 'Vehículo: '}</dt><dd className="inline">{resource === 'vehicle' ? assignment.driver_name || 'Sin conductor registrado' : assignment.vehicle_plate || 'Sin vehículo registrado'}</dd></div>
          <div><dt className="inline font-semibold">Ruta: </dt><dd className="inline">{assignment.origin || 'Sin origen'} → {assignment.destination || 'Sin destino'}</dd></div>
          <div><dt className="inline font-semibold">Salida prevista: </dt><dd className="inline">{formatTripMoment(assignment.departure_date, assignment.departure_time)}</dd></div>
          <div><dt className="inline font-semibold">Retorno previsto: </dt><dd className="inline">{formatTripMoment(assignment.return_date, assignment.return_time)}</dd></div>
          <div><dt className="inline font-semibold">Estado del viaje: </dt><dd className="inline">{labelOf(TRIP_STATUS_LABEL, assignment.trip_status)}</dd></div>
          <div><dt className="inline font-semibold">Respuesta del conductor: </dt><dd className="inline">{assignment.driver_response ? labelOf(DRIVER_RESPONSE_LABEL, assignment.driver_response) : 'Sin respuesta registrada'}</dd></div>
        </dl>
        {assignment.driver_response === 'rechazado' && <p className="mt-2 text-amber-800">El conductor rechazó esta asignación. Secretaría debe revisarla para reasignar.</p>}
        <Link className="mt-2 inline-block font-semibold text-sky-800 underline underline-offset-2" to={`/app/secretaria/flujo?id=${assignment.request_id}`}>
          Ver solicitud #{assignment.request_id}
        </Link>
        </details>
      </li>)}
    </ul>
  </div>;
}
