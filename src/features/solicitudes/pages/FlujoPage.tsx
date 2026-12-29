import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { formatDateReadable, formatDateTimeReadable } from '@/lib/datetime';
import { MOBILIZATION_TYPE_LABEL, REQUEST_STATUS_LABEL, TRIP_STATUS_LABEL, DRIVER_RESPONSE_LABEL, INVITATION_STATUS_LABEL, labelOf } from '@/lib/labels';
import { modulesApi } from '../../shared/api';
import { useAuth } from '@/context/AuthContext';
import type { ProcessPhase } from '@/features/shared/ProcessPhaseLine';
import ProcessTimeline from '../../shared/components/ProcessTimeline';
import HeroMetricCard from '@/components/HeroMetricCard';
import SearchableSelect from '@/components/SearchableSelect';
import Pagination, { type PaginationMeta } from '@/components/Pagination';
import { requestNextStep } from '@/lib/requestNextStep';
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
  fund_declaration_accepted_at?: string | null;
  fund_declaration_amount?: number | string | null;
  fund_declaration_user?: { first_name: string; last_name: string } | null;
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
  management_approver?: {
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

const ACTION_LABEL: Record<string, string> = {
  SOLICITUD_CREADA: 'Solicitud creada',
  SECRETARIA_AUTORIZA: 'Autorizada por Secretaría',
  SECRETARIA_RECHAZA: 'Rechazada por Secretaría',
  SECRETARIA_CIERRA: 'Cerrada por Secretaría',
  GERENCIA_APRUEBA: 'Aprobada por Gerencia',
  GERENCIA_RECHAZA: 'Rechazada por Gerencia',
  CONDUCTOR_ACEPTA: 'Aceptada por conductor',
  CONDUCTOR_RECHAZA: 'Rechazada por conductor',
  ACEPTACION: 'Aceptación',
  REASIGNACION: 'Reasignación',
  ASIGNACION_RECURSOS: 'Asignación de recursos',
  DOCUMENTO_GENERADO: 'Documento generado',
  ROUTE_SHEET_CREATED: 'Hoja de ruta creada',
  HOJA_CERRADA_ADMINISTRATIVAMENTE: 'Hoja cerrada administrativamente',
};

type FlujoTab = 'solicitud' | 'asignacion' | 'historial';

const FLUJO_TABS: Array<{ key: FlujoTab; label: string }> = [
  { key: 'solicitud', label: 'Solicitud' },
  { key: 'asignacion', label: 'Asignación' },
  { key: 'historial', label: 'Historial' },
];

const STATUS_BADGE: Record<string, string> = {
  pendiente_secretaria: 'bg-amber-100 text-amber-900',
  pendiente_gerencia: 'bg-amber-100 text-amber-900',
  autorizada_secretaria: 'bg-blue-100 text-blue-800',
  aprobado_gerencia: 'bg-blue-100 text-blue-800',
  aprobada: 'bg-green-100 text-green-800',
  finalizada: 'bg-emerald-100 text-emerald-900',
  rechazada: 'bg-red-100 text-red-800',
};

export default function FlujoPage() {
  const { roleIds } = useAuth();
  const location = useLocation();
  const [solicitudes, setSolicitudes] = useState<
    Array<{ id: number; destination: string; status: string }>
  >([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [phases, setPhases] = useState<ProcessPhase[]>([]);
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [failure, setFailure] = useState<{ id: number; message: string } | null>(null);
  const [tab, setTab] = useState<FlujoTab>('solicitud');

  useEffect(() => {
    let current = true;
    modulesApi.listSolicitudes({ page: String(page), per_page: '20' })
      .then(({ data }) => {
        if (!current) return;
        setSolicitudes(data.data);
        setMeta(data);
        setListError(null);
      })
      .catch(() => { if (current) setListError('No se pudo cargar la lista. Intente nuevamente.'); })
      .finally(() => { if (current) setListLoading(false); });
    return () => { current = false; };
  }, [page, reload]);

  const idParam = searchParams.get('id');
  const queryId = Number(idParam);
  const invalidId = idParam !== null && (!/^\d+$/.test(idParam) || !Number.isSafeInteger(queryId) || queryId < 1);
  const activeId = invalidId ? '' : idParam !== null ? queryId : solicitudes[0]?.id || '';
  const error = invalidId ? 'El número de solicitud del enlace no es válido.' : failure?.id === activeId ? failure.message : null;
  const visibleDetail = detail?.id === activeId && !error ? detail : null;

  useEffect(() => {
    if (!activeId) return;
    let current = true;
    modulesApi.flujo(activeId)
      .then(({ data }) => {
        if (!current) return;
        setFailure(null);
        setTimeline(data.timeline || []);
        setPhases(data.phases || []);
        setDetail(data.request);
      })
      .catch((err) => {
        if (!current) return;
        const status = err.response?.status;
        setFailure({ id: activeId, message: status === 403
          ? 'No tiene permiso para consultar esta solicitud.'
          : status === 404 ? 'La solicitud indicada no existe.'
          : 'No se pudo cargar esta solicitud. Intente nuevamente.' });
      });
    return () => { current = false; };
  }, [activeId, reload]);

  const mapPath = location.pathname.startsWith('/app/facultad/')
    ? '/app/facultad/mapa'
    : roleIds.includes('secretaria')
      ? '/app/secretaria/mapa'
      : roleIds.includes('gerencia_administrativa')
        ? '/app/gerencia-administrativa/mapa'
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
    (t) => t.action === 'SECRETARIA_RECHAZA' || t.action === 'GERENCIA_RECHAZA'
  );

  const cleanReason = (reason?: string) =>
    reason ? reason.split(/\[RECHAZADO/i)[0].trim() : '—';

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <div className="page-header-group">
        <HeroMetricCard
        as="h1"
          badge="Trazabilidad"
          badgeVariant="indigo"
          title="Flujo Completo y Ciclo de Vida de Solicitudes"
          description="Registro de auditoría y trazabilidad paso a paso: autorización, asignación vehicular, ejecución en ruta y cierre de la comisión."
          metricValue={meta ? String(meta.total) : '—'}
          metricLabel="TOTAL DISPONIBLES"
        />
        <div className="page-select-row page-header-select">
          <label className="form-label" htmlFor="solicitud">
            Solicitud
          </label>
          <SearchableSelect
            id="solicitud"
            className="page-select"
            value={activeId}
            placeholder="Seleccione…"
            disabled={listLoading}
            onChange={(next) => {
              if (next === '') return;
              setSearchParams({ id: String(next) });
              setFailure(null);
              setTab('solicitud');
            }}
            options={(activeId && !solicitudes.some((s) => s.id === activeId) ? [{ id: Number(activeId), destination: visibleDetail?.destination ?? 'Solicitud del enlace', status: visibleDetail?.status ?? '' }, ...solicitudes] : solicitudes).map((s) => ({
              value: s.id,
              label: `#${s.id} · ${s.destination} · ${labelOf(REQUEST_STATUS_LABEL, s.status)}`,
            }))}
          />
        </div>
      </div>
      <Pagination meta={meta} loading={listLoading} onPageChange={(next) => { setListLoading(true); setPage(next); }} />
      {listLoading && <p role="status">Cargando lista de solicitudes…</p>}
      {!listLoading && !listError && solicitudes.length === 0 && <p role="status">No hay solicitudes disponibles para su perfil.</p>}
      {(error || listError) && <div className="alert alert-danger" role="alert">{error || listError}
        <button type="button" className="btn btn-secondary" onClick={() => { setListLoading(true); setFailure(null); setReload((n) => n + 1); }}>Reintentar</button>
      </div>}

      {!!activeId && detail?.id !== Number(activeId) && !error && (
        <Skeleton className="module-panel" label="Cargando trazabilidad…" rows={8} />
      )}

      {visibleDetail && detail && (
        <>
          {detail.status === 'rechazada' && rejectEvent && (
            <div
              className="alert alert-danger"
              style={{ display: 'block' }}
              role="alert"
            >
              <strong>Solicitud rechazada.</strong>
              {rejectEvent.observation ? ` ${rejectEvent.observation}` : ''}
            </div>
          )}

          <div className="flujo-layout">
            <aside className="module-panel flujo-timeline-panel">
              <div className="flow-head">
                <h3>Línea del proceso</h3>
                {phases.length > 0 && (
                  <span className="flow-progress">
                    {phases.filter((p) => p.state === 'done').length} de{' '}
                    {phases.length} fases
                  </span>
                )}
              </div>
              {phases.length > 0 ? (
                <ProcessTimeline phases={phases} />
              ) : (
                <p className="ops-muted">Sin fases registradas.</p>
              )}
            </aside>

            <div className="flujo-main">
              <div className="module-panel flujo-summary">
                <div className="flujo-summary-main">
                  <p className="module-kicker">Estado actual</p>
                  <div className="flujo-summary-title">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-bold ${
                        STATUS_BADGE[detail.status] ?? 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {labelOf(REQUEST_STATUS_LABEL, detail.status)}
                    </span>
                    <strong>
                      {detail.origin} → {detail.destination}
                    </strong>
                  </div>
                  <dl className="trace-meta-grid">
                    <div><dt>Solicitante</dt><dd>{[detail.requester?.first_name, detail.requester?.last_name].filter(Boolean).join(' ') || 'Sin datos del solicitante'}</dd></div>
                    <div><dt>Conductor asignado</dt><dd>{[detail.route_sheet?.driver?.user?.first_name, detail.route_sheet?.driver?.user?.last_name].filter(Boolean).join(' ') || 'Sin conductor asignado'}</dd></div>
                    <div><dt>Vehículo asignado</dt><dd>{detail.route_sheet?.vehicle?.plate || 'Sin vehículo asignado'}</dd></div>
                    <div><dt>Próximo paso</dt><dd>{requestNextStep(detail)}</dd></div>
                  </dl>
                  <dl className="flujo-summary-meta">
                    <div>
                      <dt>Número</dt>
                      <dd>#{detail.id}</dd>
                    </div>
                    <div>
                      <dt>Tipo</dt>
                      <dd>{labelOf(MOBILIZATION_TYPE_LABEL, detail.mobilization_type)}</dd>
                    </div>
                    <div>
                      <dt>Costo proyectado</dt>
                      <dd>{projectedCost}</dd>
                    </div>
                    <div>
                      <dt>Constancia de fondos</dt>
                      <dd>
                        {detail.fund_declaration_accepted_at
                          ? `Certificada por ${
                              detail.fund_declaration_user
                                ? `${detail.fund_declaration_user.first_name} ${detail.fund_declaration_user.last_name}`
                                : 'el docente'
                            } el ${formatDateTimeReadable(detail.fund_declaration_accepted_at.replace(' ', 'T'))} por USD ${Number(
                              detail.fund_declaration_amount ?? 0,
                            ).toFixed(2)}`
                          : 'Sin declaración de fondos registrada'}
                      </dd>
                    </div>
                  </dl>
                </div>
                {detail.route_sheet?.id && (
                  <Link className="btn btn-primary" to={mapPath}>
                    Ver en mapa
                  </Link>
                )}
                <dl className="flujo-summary-stats">
                  <div>
                    <dt>Tipo movilización</dt>
                    <dd>{labelOf(MOBILIZATION_TYPE_LABEL, detail.mobilization_type)}</dd>
                  </div>
                  <div>
                    <dt>Días estimados</dt>
                    <dd>{detail.estimated_days ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Participantes</dt>
                    <dd>{participantsSummary.total}</dd>
                  </div>
                  <div>
                    <dt>Confirmados</dt>
                    <dd>{participantsSummary.aceptados}</dd>
                  </div>
                </dl>
              </div>

              <section className="module-panel flujo-tabs-panel">
                <div role="tablist" aria-label="Detalle de la trazabilidad" className="flujo-tablist">
                  {FLUJO_TABS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      id={`flujo-tab-${t.key}`}
                      aria-controls={`flujo-panel-${t.key}`}
                      aria-selected={tab === t.key}
                      tabIndex={tab === t.key ? 0 : -1}
                      onKeyDown={(event) => {
                        const index = FLUJO_TABS.findIndex((item) => item.key === t.key);
                        const next = event.key === 'ArrowRight' ? (index + 1) % FLUJO_TABS.length : event.key === 'ArrowLeft' ? (index + FLUJO_TABS.length - 1) % FLUJO_TABS.length : event.key === 'Home' ? 0 : event.key === 'End' ? FLUJO_TABS.length - 1 : null;
                        if (next === null) return;
                        event.preventDefault();
                        setTab(FLUJO_TABS[next].key);
                        document.getElementById(`flujo-tab-${FLUJO_TABS[next].key}`)?.focus();
                      }}
                      className="flujo-tab"
                      onClick={() => setTab(t.key)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div
                  role="tabpanel"
                  id="flujo-panel-solicitud"
                  aria-labelledby="flujo-tab-solicitud"
                  hidden={tab !== 'solicitud'}
                >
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
                      <dt>Gerencia Administrativa</dt>
                      <dd>
                        {detail.management_approver
                          ? `${detail.management_approver.first_name} ${detail.management_approver.last_name}`
                          : detail.mobilization_type === 'interna' ? 'No aplica a movilizaciones internas' : 'Pendiente'}
                      </dd>
                    </div>
                  </dl>
                  <p className="ops-muted" style={{ marginTop: 10 }}>
                    Motivo: {cleanReason(detail.travel_reason)}
                  </p>
                </div>

                <div
                  role="tabpanel"
                  id="flujo-panel-asignacion"
                  aria-labelledby="flujo-tab-asignacion"
                  hidden={tab !== 'asignacion'}
                >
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
                </div>

                <div
                  role="tabpanel"
                  id="flujo-panel-historial"
                  aria-labelledby="flujo-tab-historial"
                  hidden={tab !== 'historial'}
                >
                  {timeline.length > 0 ? (
                    <ul className="phase-bitacora">
                      {timeline.map((ev) => (
                        <li key={ev.id}>
                          <strong>{ACTION_LABEL[ev.action] ?? ev.action.replace(/_/g, ' ')}</strong>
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
                  ) : (
                    <p className="ops-muted">Sin eventos registrados.</p>
                  )}
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
