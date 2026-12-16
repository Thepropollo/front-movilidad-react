import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatDateReadable, formatDateTimeReadable } from '@/lib/datetime';
import { MOBILIZATION_TYPE_LABEL, REQUEST_STATUS_LABEL, TRIP_STATUS_LABEL, DRIVER_RESPONSE_LABEL, INVITATION_STATUS_LABEL, labelOf } from '@/lib/labels';
import { modulesApi } from '../api';
import { useAuth } from '@/context/AuthContext';
import ProcessPhaseLine, {
  type ProcessPhase,
} from '@/features/shared/ProcessPhaseLine';
import HeroMetricCard from '@/components/HeroMetricCard';
import { Compass, Users, Clock, DollarSign } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { distinctFilterOptions } from '@/lib/selectFilters';
import Skeleton from '@/components/Skeleton';

type TimelineItem = {
  id: number;
  action: string;
  from_status: string | null;
  to_status: string;
  observation?: string;
  created_at?: string;
  user?: { first_name: string; last_name: string };
};

type RequestDetail = {
  id: number;
  status: string;
  mobilization_type: string;
  origin: string;
  destination: string;
  travel_reason?: string;
  departure_date?: string;
  return_date?: string;
  estimated_days?: number;
  projected_cost?: number | string;
  created_at?: string;
  confirmation_deadline?: string | null;
  requester?: {
    first_name: string;
    last_name: string;
    faculty_institution?: string;
  };
  secretaria_approver?: {
    first_name: string;
    last_name: string;
  } | null;
  rectorate_approver?: {
    first_name: string;
    last_name: string;
  } | null;
  route_sheet?: {
    id: number;
    trip_status?: string;
    driver_response?: string;
    driver?: {
      user?: {
        first_name: string;
        last_name: string;
      } | null;
    } | null;
    vehicle?: {
      plate?: string;
      brand?: string;
      model?: string;
    } | null;
  } | null;
  passengers?: Array<{
    id: number;
    invitation_status: string;
    user?: {
      first_name: string;
      last_name: string;
    };
  }>;
};

const STATUS_BADGE: Record<string, string> = {
  pendiente_secretaria: 'bg-amber-100 text-amber-900',
  pendiente_rectorado: 'bg-amber-100 text-amber-900',
  autorizada_secretaria: 'bg-blue-100 text-blue-800',
  aprobado_rectorado: 'bg-blue-100 text-blue-800',
  aprobada: 'bg-green-100 text-green-800',
  rechazada: 'bg-red-100 text-red-800',
};

export default function FlujoPage() {
  const { roleIds } = useAuth();
  const location = useLocation();
  const [solicitudes, setSolicitudes] = useState<
    Array<{ id: number; destination: string; status: string }>
  >([]);
  const [selected, setSelected] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState('');
  const [destinationFilter, setDestinationFilter] = useState('');
  const statusOptions = useMemo(
    () =>
      distinctFilterOptions(solicitudes, (s) => s.status, (v) =>
        labelOf(REQUEST_STATUS_LABEL, v)
      ),
    [solicitudes]
  );
  const destinationOptions = useMemo(
    () => distinctFilterOptions(solicitudes, (s) => s.destination),
    [solicitudes]
  );
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [phases, setPhases] = useState<ProcessPhase[]>([]);
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void modulesApi
      .listSolicitudes()
      .then((res) => setSolicitudes(res.data.data))
      .catch(() => setError('No se pudieron cargar solicitudes.'));
  }, []);

  const queryId = Number(new URLSearchParams(location.search).get('id') || '');
  const defaultId = solicitudes.some((solicitud) => solicitud.id === queryId)
    ? queryId
    : solicitudes[0]?.id;
  const activeId = selected || defaultId || '';

  useEffect(() => {
    if (!activeId) return;
    let current = true;
    void modulesApi
      .flujo(activeId)
      .then(({ data }) => {
        if (!current) return;
        setError(null);
        setTimeline(data.timeline || []);
        setPhases(data.phases || []);
        setDetail(data.request);
      })
      .catch(() => {
        if (current) setError('No se pudo cargar la trazabilidad.');
      });
    return () => {
      current = false;
    };
  }, [activeId]);

  const mapPath = location.pathname.startsWith('/app/facultad/')
    ? '/app/facultad/mapa'
    : roleIds.includes('secretaria')
      ? '/app/secretaria/mapa'
      : roleIds.includes('vicerrector')
        ? '/app/vicerrector/mapa'
        : roleIds.includes('docente')
          ? '/app/docente/mapa'
          : roleIds.includes('estudiante')
            ? '/app/estudiante/mapa'
            : roleIds.includes('conductor')
              ? '/app/conductor/mapa'
              : '/app/secretaria/mapa';

  const participantsSummary = useMemo(() => {
    const rows = detail?.passengers ?? [];
    return {
      total: rows.length,
      aceptados: rows.filter((p) => p.invitation_status === 'aceptado').length,
      rechazados: rows.filter((p) => p.invitation_status === 'rechazado').length,
      pendientes: rows.filter((p) => p.invitation_status === 'invitado').length,
    };
  }, [detail?.passengers]);

  const projectedCost =
    detail?.projected_cost == null
      ? '—'
      : new Intl.NumberFormat('es-EC', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 2,
        }).format(Number(detail.projected_cost));

  const rejectEvent = timeline.find(
    (t) => t.action === 'SECRETARIA_RECHAZA' || t.action === 'VICERRECTOR_RECHAZA'
  );

  const cleanReason = (reason?: string) =>
    reason ? reason.split(/\[RECHAZADO/i)[0].trim() : '—';

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Trazabilidad"
        badgeVariant="indigo"
        title="Flujo Completo y Ciclo de Vida de Solicitudes"
        description="Registro de auditoría y trazabilidad paso a paso: autorización, asignación vehicular, ejecución en ruta y cierre de la comisión."
        metricValue={detail ? `#${detail.id}` : `${solicitudes.length}`}
        metricLabel={detail ? 'SOLICITUD ACTIVA' : 'TOTAL DISPONIBLES'}
      />
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="module-panel" style={{ marginBottom: 16 }}>
        <label className="form-label" htmlFor="solicitud">
          Solicitud
        </label>
        <SearchableSelect
          id="solicitud"
          value={activeId}
          placeholder="Seleccione…"
          clearable
          filters={[
            { key: 'estado', label: 'Estado', options: statusOptions, value: statusFilter, onChange: setStatusFilter },
            { key: 'destino', label: 'Destino', options: destinationOptions, value: destinationFilter, onChange: setDestinationFilter },
          ]}
          onChange={(next) => {
            setSelected(next);
            setError(null);
          }}
          options={solicitudes.map((s) => ({
            value: s.id,
            label: `#${s.id} · ${s.destination} · ${labelOf(REQUEST_STATUS_LABEL, s.status)}`,
            filterValues: { estado: s.status, destino: s.destination },
          }))}
        />
      </div>

      {!!activeId && detail?.id !== Number(activeId) && !error && (
        <Skeleton className="module-panel" label="Cargando trazabilidad…" rows={8} />
      )}

      {detail && (
        <>
          <div className="trace-head">
            <div>
              <p className="module-kicker">Estado actual</p>
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-bold ${
                  STATUS_BADGE[detail.status] ?? 'bg-gray-100 text-gray-700'
                }`}
              >
                {labelOf(REQUEST_STATUS_LABEL, detail.status)}
              </span>
              <p style={{ marginTop: 6 }}>
                {detail.origin} → {detail.destination}
              </p>
            </div>
            {detail.route_sheet?.id && (
              <Link className="btn btn-primary" to={mapPath}>
                Ver en mapa
              </Link>
            )}
          </div>

          {detail.status === 'rechazada' && rejectEvent && (
            <div
              className="alert alert-danger"
              style={{ marginBottom: 16, display: 'block' }}
              role="alert"
            >
              <strong>Solicitud rechazada.</strong>
              {rejectEvent.observation ? ` ${rejectEvent.observation}` : ''}
            </div>
          )}

          {/* Hero Banner Card for Selected Request */}
          <div className="mb-5">
            <HeroMetricCard
              headline={`${detail.origin} → ${detail.destination}`}
              author={`Solicitud #${detail.id} · ${labelOf(REQUEST_STATUS_LABEL, detail.status)}`}
              tag={{
                icon: <Compass size={13} />,
                label: labelOf(MOBILIZATION_TYPE_LABEL, detail.mobilization_type),
              }}
              metricValue={projectedCost}
              metricLabel="Costo Proyectado"
              gradientClass="from-slate-900 via-slate-900 to-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <div className="group p-4 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Tipo Movilización
                </span>
                <Compass size={15} className="text-slate-500" />
              </div>
              <strong className="font-bold text-base text-slate-900 leading-snug">
                {labelOf(MOBILIZATION_TYPE_LABEL, detail.mobilization_type)}
              </strong>
            </div>

            <div className="group p-4 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Días Estimados
                </span>
                <Clock size={15} className="text-slate-500" />
              </div>
              <strong className="font-bold text-2xl text-slate-900 leading-none">
                {detail.estimated_days ?? '—'}
              </strong>
            </div>

            <div className="group p-4 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Participantes
                </span>
                <Users size={15} className="text-slate-500" />
              </div>
              <strong className="font-bold text-2xl text-slate-900 leading-none">
                {participantsSummary.total}
              </strong>
            </div>

            <div className="group p-4 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">
                  Confirmados
                </span>
                <DollarSign size={15} className="text-emerald-500" />
              </div>
              <strong className="font-bold text-2xl text-emerald-600 leading-none">
                {participantsSummary.aceptados + participantsSummary.rechazados}
              </strong>
            </div>
          </div>

          {phases.length > 0 && (
            <div className="module-panel flow-panel">
              <div className="flow-head">
                <h3>Línea del proceso</h3>
                <span className="flow-progress">
                  {phases.filter((p) => p.state === 'done').length} de{' '}
                  {phases.length} fases
                </span>
              </div>
              <ProcessPhaseLine phases={phases} />
              {timeline.length > 0 && (
                <ul className="phase-bitacora">
                  {timeline.map((ev) => (
                    <li key={ev.id}>
                      <strong>{ev.action.replace(/_/g, ' ')}</strong>
                      <span>
                        {ev.user
                          ? `${ev.user.first_name} ${ev.user.last_name}`
                          : 'Sistema'}
                        {ev.created_at
                          ? ` · ${formatDateTimeReadable(ev.created_at)}`
                          : ''}
                      </span>
                      {ev.observation && <em>{ev.observation}</em>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="trace-grid">
            <section className="module-panel">
              <h3>Datos de la solicitud</h3>
              <dl className="trace-meta-grid">
                <div>
                  <dt>Solicitante</dt>
                  <dd>
                    {detail.requester
                      ? `${detail.requester.first_name} ${detail.requester.last_name}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Facultad</dt>
                  <dd>{detail.requester?.faculty_institution || '—'}</dd>
                </div>
                <div>
                  <dt>Salida</dt>
                  <dd>{formatDateReadable(detail.departure_date)}</dd>
                </div>
                <div>
                  <dt>Retorno</dt>
                  <dd>{formatDateReadable(detail.return_date)}</dd>
                </div>
                <div>
                  <dt>Creada</dt>
                  <dd>{formatDateTimeReadable(detail.created_at)}</dd>
                </div>
                <div>
                  <dt>Límite confirmación</dt>
                  <dd>{formatDateTimeReadable(detail.confirmation_deadline)}</dd>
                </div>
                <div>
                  <dt>Secretaría</dt>
                  <dd>
                    {detail.secretaria_approver
                      ? `${detail.secretaria_approver.first_name} ${detail.secretaria_approver.last_name}`
                      : 'Pendiente'}
                  </dd>
                </div>
                <div>
                  <dt>Vicerrectorado</dt>
                  <dd>
                    {detail.rectorate_approver
                      ? `${detail.rectorate_approver.first_name} ${detail.rectorate_approver.last_name}`
                      : 'Pendiente'}
                  </dd>
                </div>
              </dl>
              <p className="ops-muted" style={{ marginTop: 10 }}>
                Motivo: {cleanReason(detail.travel_reason)}
              </p>
            </section>

            <section className="module-panel">
              <h3>Asignación operativa</h3>
              <dl className="trace-meta-grid">
                <div>
                  <dt>Hoja de ruta</dt>
                  <dd>{detail.route_sheet?.id ? `#${detail.route_sheet.id}` : '—'}</dd>
                </div>
                <div>
                  <dt>Estado de viaje</dt>
                  <dd>{labelOf(TRIP_STATUS_LABEL, detail.route_sheet?.trip_status)}</dd>
                </div>
                <div>
                  <dt>Respuesta conductor</dt>
                  <dd>{labelOf(DRIVER_RESPONSE_LABEL, detail.route_sheet?.driver_response)}</dd>
                </div>
                <div>
                  <dt>Conductor</dt>
                  <dd>
                    {detail.route_sheet?.driver?.user
                      ? `${detail.route_sheet.driver.user.first_name} ${detail.route_sheet.driver.user.last_name}`
                      : 'No asignado'}
                  </dd>
                </div>
                <div>
                  <dt>Vehículo</dt>
                  <dd>
                    {detail.route_sheet?.vehicle?.plate
                      ? `${detail.route_sheet.vehicle.plate} · ${detail.route_sheet.vehicle.brand ?? ''} ${detail.route_sheet.vehicle.model ?? ''}`.trim()
                      : 'No asignado'}
                  </dd>
                </div>
              </dl>

              <div className="trace-participants">
                <p className="module-kicker">Participantes</p>
                <ul>
                  {(detail.passengers || []).slice(0, 6).map((p) => (
                    <li key={p.id}>
                      <span>
                        {p.user
                          ? `${p.user.first_name} ${p.user.last_name}`
                          : `Usuario #${p.id}`}
                      </span>
                      <small>{labelOf(INVITATION_STATUS_LABEL, p.invitation_status)}</small>
                    </li>
                  ))}
                  {(detail.passengers || []).length === 0 && (
                    <li>
                      <span className="ops-muted">Sin participantes registrados.</span>
                    </li>
                  )}
                </ul>
              </div>
            </section>
          </div>
        </>
      )}
    </section>
  );
}
