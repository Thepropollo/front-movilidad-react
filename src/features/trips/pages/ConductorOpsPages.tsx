import Button from '@/components/Button';
import { useFetch } from '@/lib/usePaged';
import type { SupplyPage } from '../../shared/api';
import Pagination from '@/components/Pagination';
import { stockStatus } from '../../workshop/stock';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  CalendarDays,
  CarFront,
  Droplet,
  Filter,
  Wrench,
  Package,
  AlertTriangle,
  ShieldAlert,
  Car,
  Flag,
  CircleDot,
  Send,
  CheckCircle2,
  Wallet,
  RefreshCw,
  UserRound,
  Clock,
} from 'lucide-react';
import { geocodePlace, isLikelyEcuadorCoordinate } from '@/lib/geo';
import { formatDateTimeReadable, formatTripMoment, institutionalToday } from '@/lib/datetime';
import RouteMapView, { type MapMarker } from '@/components/RouteMapView';
import {
  MOBILIZATION_TYPE_LABEL,
  REQUEST_STATUS_FILTER_OPTIONS,
  REQUEST_STATUS_LABEL,
  TRIP_STATUS_LABEL,
  COMPENSATION_STATUS_LABEL,
  labelOf,
  MAINTENANCE_TYPE_LABEL,
} from '@/lib/labels';
import {
  modulesApi,
  type DriverCompensationRecord,
  type DriverVehicleResponse,
  type MobilizationRequestSummary,
  type SupplyInventoryRecord,
  type WorkOrderRecord,
} from '../../shared/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';
import { distinctFilterOptions } from '@/lib/selectFilters';
import { isActiveRequestStatus } from '@/lib/requestStatus';
import Skeleton from '@/components/Skeleton';
import ConfirmModal from '@/components/ConfirmModal';

export function ConductorPaymentsPage() {
  const paymentBusyRef = useRef(false);
  const [obs, setObs] = useState<Record<number, string>>({});
  const [disputing, setDisputing] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<DriverCompensationRecord | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const fetchPayments = useCallback(() => modulesApi.myCompensations({ page }), [page]);
  const { data: result, loading, failed, reload: load } = useFetch(fetchPayments);
  const rows = result?.data ?? [];
  const summary = result?.summary ?? { total_payout: 0, pendientes: 0, aceptados: 0, disputa: 0 };

  const act = async (id: number, action: 'confirm' | 'dispute') => {
    if (paymentBusyRef.current) return;
    if (action === 'dispute' && !obs[id]?.trim()) { setError('Indique el motivo de la disputa.'); return; }
    paymentBusyRef.current = true;
    setBusy(id);
    setMsg(null);
    setError(null);
    try {
      const { data } = await modulesApi.confirmCompensation(id, {
        action,
        observation: obs[id],
      });
      setMsg(data.message);
      load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'No se pudo registrar la respuesta.');
    } finally {
      paymentBusyRef.current = false;
      setBusy(null);
    }
  };

  const money = (v: unknown) => `$${Number(v ?? 0).toFixed(2)}`;

  const statusBadge = (s: string) =>
    ({
      pendiente_comprobante: 'pay-status st-pending',
      confirmado_conductor: 'pay-status st-done',
      en_disputa: 'pay-status st-dispute',
      verificado_movilidad: 'pay-status st-verified',
    }[s] ?? 'pay-status st-pending');

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Mis Pagos"
        badgeVariant="emerald"
        title="Liquidación de Haberes y Viáticos"
        description="Confirme o dispute los montos de sus comisiones de viaje. Revise el detalle liquidado por movilización, alimentación y alojamiento institucional."
        metricValue={failed ? '—' : `$${summary.total_payout.toFixed(2)}`}
        metricLabel="TOTAL LIQUIDADO"
        actionLabel="Actualizar"
        onAction={load}
        actionLoading={loading || busy !== null}
      />

      {/* Modern Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Por Confirmar"
          value={summary.pendientes}
          hint="Requiere su revisión"
          icon={<Clock size={16} />}
          tone={summary.pendientes > 0 ? 'warn' : 'neutral'}
        />
        <StatCard
          label="Aceptados"
          value={summary.aceptados}
          hint="Conformidad otorgada"
          icon={<CheckCircle2 size={16} />}
          tone="ok"
        />
        <StatCard
          label="En Disputa"
          value={summary.disputa}
          hint="En revisión por transporte"
          icon={<AlertTriangle size={16} />}
          tone={summary.disputa > 0 ? 'danger' : 'neutral'}
        />
      </div>

      {msg && <div className="alert alert-info" role="status">{msg}</div>}
      {(error || failed) && (
        <div className="alert alert-danger" role="alert">{error ?? 'No se pudieron cargar los pagos.'}</div>
      )}

      <ConfirmModal
        isOpen={pendingConfirm !== null}
        title="Confirmar monto liquidado"
        message={`¿Confirma que recibió el monto liquidado de ${money(pendingConfirm?.total_payout)}? Esta acción queda registrada.`}
        confirmLabel="Confirmar monto"
        isLoading={busy !== null}
        onConfirm={() => {
          const target = pendingConfirm;
          setPendingConfirm(null);
          if (target) void act(target.id, 'confirm');
        }}
        onCancel={() => setPendingConfirm(null)}
      />

      {loading ? (
        <div className="module-panel pay-empty">
          <span>Cargando pagos…</span>
        </div>
      ) : failed ? null : rows.length === 0 ? (
        <div className="module-panel pay-empty">
          <Wallet size={44} />
          <p>Sin pagos registrados.</p>
          <span>
            Cuando Secretaría liquide sus comisiones aparecerán aquí.
          </span>
        </div>
      ) : (
        <div className="pay-list">
          {rows.map((r) => {
            const pending = r.payment_status === 'pendiente_comprobante';
            const isDisputing = Boolean(disputing[r.id]);
            return (
              <div className="pay-card" key={r.id}>
                <div className="pay-head">
                  <div className="pay-head-info">
                    <p className="pay-dest">
                      {r.route_sheet?.request?.destination ?? 'Comisión de viaje'}
                    </p>
                    <span className="ops-muted">
                      Viaje #{r.route_sheet_id} ·{' '}
                      {formatDateTimeReadable(
                        r.route_sheet?.request?.departure_date
                      )}
                    </span>
                  </div>
                  <span className="pay-total">{money(r.total_payout)}</span>
                </div>

                <div className="pay-breakdown">
                  <div>
                    <span>Viáticos</span>
                    <strong>{money(r.allowances_amount)}</strong>
                  </div>
                  <div>
                    <span>H. extras 50%</span>
                    <strong>{money(r.overtime_50_amount)}</strong>
                  </div>
                  <div>
                    <span>H. extras 100%</span>
                    <strong>{money(r.overtime_100_amount)}</strong>
                  </div>
                </div>

                {r.payment_receipt_url && !r.payment_receipt_url.startsWith('DISPUTA:') && <p className="my-3 break-words text-sm">Comprobante registrado: {r.payment_receipt_url}</p>}
                {(r.dispute_observation || r.payment_receipt_url?.startsWith('DISPUTA:')) && <p className="my-3 text-sm" role="status">Su observación: {r.dispute_observation || r.payment_receipt_url?.slice('DISPUTA:'.length)}. Secretaría debe revisar el comprobante antes de continuar.</p>}
                <div className="pay-foot">
                  <span className={statusBadge(r.payment_status)}>
                    {labelOf(COMPENSATION_STATUS_LABEL, r.payment_status)}
                  </span>

                  {pending && (
                    <div className="pay-actions">
                      {isDisputing ? (
                        <div className="pay-dispute">
                          <label htmlFor={`dispute-${r.id}`}>Motivo de la disputa (obligatorio, máximo 500 caracteres)</label>
                          <input id={`dispute-${r.id}`} maxLength={500} disabled={busy !== null}
                            className="form-input"
                            placeholder="Motivo de la disputa"
                            value={obs[r.id] || ''}
                            onChange={(e) =>
                              setObs((s) => ({ ...s, [r.id]: e.target.value }))
                            }
                          />
                          <button
                            className="btn btn-danger"
                            disabled={busy !== null || !obs[r.id]?.trim()}
                            onClick={() => void act(r.id, 'dispute')}
                          >
                            Enviar disputa
                          </button>
                          <button
                            className="btn btn-secondary"
                            onClick={() =>
                              setDisputing((s) => ({ ...s, [r.id]: false }))
                            }
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            className="btn btn-danger"
                            onClick={() =>
                              setDisputing((s) => ({ ...s, [r.id]: true }))
                            }
                          >
                            Disputar
                          </button>
                          <button
                            className="btn btn-primary"
                            disabled={busy !== null}
                            onClick={() => setPendingConfirm(r)}
                          >
                            {busy === r.id ? 'Confirmando…' : 'Confirmar'}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {r.payment_status === 'confirmado_conductor' && (
                    <span className="pay-done">
                      <CheckCircle2 size={15} /> Confirmado por usted
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {result && <Pagination meta={result} loading={loading} onPageChange={setPage} />}
    </section>
  );
}

const NOVELTY_TYPES: Array<{
  value: string;
  label: string;
  icon: typeof Wrench;
}> = [
  { value: 'averia', label: 'Avería mecánica', icon: Wrench },
  { value: 'accidente', label: 'Accidente', icon: AlertTriangle },
  { value: 'robo', label: 'Robo', icon: ShieldAlert },
  { value: 'pinchazo', label: 'Pinchazo / llanta', icon: CircleDot },
  { value: 'otro', label: 'Otra novedad', icon: Flag },
];

export function ConductorNoveltyPage() {
  const [vehicleId, setVehicleId] = useState('');
  const [issueType, setIssueType] = useState('averia');
  const [city, setCity] = useState('');
  const [breakdownDate, setBreakdownDate] = useState(() =>
    institutionalToday()
  );
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingVehicle, setLoadingVehicle] = useState(true);
  const [vehicleLoadFailed, setVehicleLoadFailed] = useState(false);
  const [mine, setMine] = useState<DriverVehicleResponse | null>(null);

  const loadVehicle = useCallback(() => modulesApi.myVehicle()
    .then((r) => {
      setMine(r.data);
      setVehicleId(r.data?.vehicle?.id ? String(r.data.vehicle.id) : '');
    })
    .catch(() => setVehicleLoadFailed(true))
    .finally(() => setLoadingVehicle(false)), []);
  useEffect(() => { void loadVehicle(); }, [loadVehicle]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || loadingVehicle || vehicleLoadFailed || !vehicleId) return;
    setSubmitting(true);
    setMsg(null);
    setError(null);
    try {
      const { data } = await modulesApi.createNovelty({
        vehicle_id: Number(vehicleId),
        route_sheet_id: mine?.route_sheet_id,
        description,
        city,
        issue_type: issueType,
        breakdown_date: breakdownDate,
      });
      setMsg(data.message);
      setDescription('');
      setCity('');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setError(e2.response?.data?.message || 'No se pudo registrar la novedad.');
    } finally {
      setSubmitting(false);
    }
  };

  const v = mine?.vehicle;

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Mi Vehículo"
        badgeVariant="amber"
        title="Reportar Novedad o Incidencia Operativa"
        description="Reporte averías mecánicas, siniestros o anomalías de su unidad vehicular para atención inmediata de mantenimiento y taller."
        metricValue={loadingVehicle || vehicleLoadFailed ? '—' : v ? `${v.current_mileage} km` : 'SIN UNIDAD'}
        metricLabel="KILOMETRAJE ACTUAL"
      />

      {msg && <div className="alert alert-info" role="status">{msg}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="novelty-layout">
        <aside className="module-panel">
          {loadingVehicle ? (
            <p role="status">Consultando vehículo asignado…</p>
          ) : vehicleLoadFailed ? (
            <div role="alert">
              <p>No se pudo consultar su vehículo. Vuelva a intentar antes de reportar.</p>
              <Button type="button" onClick={() => { setLoadingVehicle(true); setVehicleLoadFailed(false); void loadVehicle(); }}>Reintentar consulta</Button>
            </div>
          ) : v ? (
            <div className="vehicle-summary">
              <p className="vehicle-summary-label">Vehículo asignado</p>
              <p className="vehicle-summary-plate">{v.plate}</p>
              <p className="vehicle-summary-model">
                {v.brand} {v.model} · {v.year}
              </p>
              <div className="vehicle-summary-stats">
                <div>
                  <span>Próx. mantenimiento</span>
                  <strong>{v.next_oil_change_mileage} km</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="pay-empty">
              <Car size={40} />
              <p>Sin vehículo asignado.</p>
              <span>
                No podrá reportar novedades hasta que se le asigne una unidad.
              </span>
            </div>
          )}
        </aside>

        <form className="module-panel" onSubmit={(e) => void submit(e)}>
          <label className="form-label">Tipo de novedad</label>
          <div className="novelty-types">
            {NOVELTY_TYPES.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  type="button"
                  key={t.value}
                  aria-pressed={issueType === t.value}
                  className={`novelty-type ${issueType === t.value ? 'is-active' : ''}`}
                  onClick={() => setIssueType(t.value)}
                >
                  <Icon size={18} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="filters-row" style={{ marginTop: 14 }}>
            <label>
              Ciudad
              <input
                className="form-input"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ej: Manta"
              />
            </label>
            <label>
              Fecha
              <input
                className="form-input"
                type="date"
                max={institutionalToday()}
                required
                value={breakdownDate}
                onChange={(e) => setBreakdownDate(e.target.value)}
              />
            </label>
          </div>

          <label htmlFor="novelty-description" className="form-label" style={{ marginTop: 14 }}>
            Descripción (obligatoria)
          </label>
          <textarea
            id="novelty-description"
            className="form-input"
            rows={4}
            maxLength={1000}
            placeholder="Describa el problema con el mayor detalle posible…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />

          <button
            className="btn btn-primary"
            type="submit"
            disabled={submitting || loadingVehicle || vehicleLoadFailed || !vehicleId}
            style={{ width: '100%', marginTop: 16 }}
          >
            {submitting ? (
              'Enviando…'
            ) : (
              <>
                <Send size={16} /> Reportar novedad
              </>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}

export function ConductorVehiclePage() {
  const [data, setData] = useState<DriverVehicleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void modulesApi
      .myVehicle()
      .then((r) => { setData(r.data); setFailed(false); })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);
  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Mi Vehículo"
        badgeVariant="indigo"
        title="Estado del Vehículo Asignado"
        description="Inspección del estado técnico, kilometraje acumulado y distancia restante para el próximo mantenimiento preventivo de la unidad."
        metricValue={data?.vehicle ? `${data.km_to_maintenance ?? 0} km` : '—'}
        metricLabel="KM PARA MANTENIMIENTO"
      />
      <div className="module-panel">
        {!data?.vehicle ? (
          <p role={failed ? 'alert' : undefined}>
            {loading ? 'Cargando asignación…' : failed ? 'No se pudo consultar su vehículo. Recargue la página.' : data?.message || 'Sin asignación activa.'}
          </p>
        ) : (
          <>
            <p>
              <strong>{data.vehicle.plate}</strong> · {data.vehicle.brand}{' '}
              {data.vehicle.model}
            </p>
            <p>Km actual: {data.vehicle.current_mileage} km</p>
            <p>Próximo mantenimiento: {data.vehicle.next_oil_change_mileage} km</p>
            <p>Km restantes: {data.km_to_maintenance} km</p>
            {data.maintenance_due && (
              <p className="alert alert-danger">
                Mantenimiento vencido por kilometraje.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}


export function MechanicHistoryPage() {
  const [rows, setRows] = useState<WorkOrderRecord[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('todos');
  const [status, setStatus] = useState('abierta');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void modulesApi
      .workOrders()
      .then((r) => { setRows(r.data || []); setFailed(false); })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  const filtered = rows.filter((r) => {
    const plate = (r.vehicle?.plate || '').toLowerCase();
    const details = (r.work_details || '').toLowerCase();
    const matchQ =
      !q || plate.includes(q.toLowerCase()) || details.includes(q.toLowerCase());
    const matchType = type === 'todos' || r.maintenance_type === type;
    const closed = Boolean(r.exit_date);
    const matchStatus =
      status === 'todos' || (status === 'abierta' ? !closed : closed);
    return matchQ && matchType && matchStatus;
  });

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Mantenimiento"
        badgeVariant="indigo"
        title="Historial Mecánico y Órdenes de Trabajo"
        description="Registro de intervenciones técnicas, mantenimientos preventivos y órdenes de trabajo ejecutadas en la flota institucional."
        metricValue={String(rows.length)}
        metricLabel="ÓRDENES REGISTRADAS"
      />

      {/* Modern Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Órdenes Abiertas"
          value={rows.filter((r) => !r.exit_date).length}
          hint="En proceso en taller"
          icon={<Wrench size={16} />}
          tone={rows.some((r) => !r.exit_date) ? 'info' : 'neutral'}
        />
        <StatCard
          label="Preventivos"
          value={rows.filter((r) => r.maintenance_type === 'preventivo').length}
          icon={<CheckCircle2 size={16} />}
          tone="neutral"
        />
        <StatCard
          label="Finalizadas"
          value={rows.filter((r) => Boolean(r.exit_date)).length}
          hint="Con egreso registrado"
          icon={<CheckCircle2 size={16} />}
          tone="ok"
        />
      </div>

      <div className="module-panel">
        <div className="filters-row">
          <label>
            Buscar (placa / trabajo)
            <input
              className="form-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ej: MBA-1234, aceite…"
            />
          </label>
          <label>
            Tipo de mantenimiento
            <select
              className="form-select"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="todos">Todos</option>
              {Object.entries(MAINTENANCE_TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select
              className="form-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="todos">Todos</option>
              <option value="abierta">Abiertas</option>
              <option value="cerrada">Cerradas</option>
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <p className="ops-muted" style={{ textAlign: 'center', padding: 24 }}>
            {loading ? 'Cargando órdenes…' : failed ? 'No se pudieron cargar las órdenes de trabajo.' : 'No hay órdenes de trabajo con esos filtros.'}
          </p>
        ) : (
          <div className="table-scroll">
          <table className="ops-table">
            <thead>
              <tr>
                <th>OT</th>
                <th>Vehículo</th>
                <th>Tipo</th>
                <th>Trabajo</th>
                <th>Ingreso</th>
                <th>Salida</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td>
                    {r.vehicle?.plate}
                    <span className="ops-muted" style={{ display: 'block' }}>
                      {r.vehicle?.brand} {r.vehicle?.model}
                    </span>
                  </td>
                  <td>{MAINTENANCE_TYPE_LABEL[r.maintenance_type] ?? r.maintenance_type}</td>
                  <td>
                    {r.work_details}
                    {r.work_performed && (
                      <span className="ops-muted" style={{ display: 'block' }}>
                        Realizado: {r.work_performed}
                      </span>
                    )}
                  </td>
                  <td>{formatDateTimeReadable(r.entry_date)}</td>
                  <td>
                    {r.exit_date ? (
                      formatDateTimeReadable(r.exit_date)
                    ) : (
                      <span className="hist-pill hist-open">Abierta</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </section>
  );
}

const CATEGORY_META: Record<
  string,
  { label: string; icon: typeof Droplet }
> = {
  aceite: { label: 'Aceites y lubricantes', icon: Droplet },
  filtro: { label: 'Filtros', icon: Filter },
  freno: { label: 'Frenos y fluidos', icon: Wrench },
  otro: { label: 'Otros insumos', icon: Package },
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  ok: { label: 'En stock', cls: 'ok' },
  bajo: { label: 'Stock bajo', cls: 'bajo' },
  agotado: { label: 'Agotado', cls: 'agotado' },
};

function supplyName(r: SupplyInventoryRecord): string {
  return r.supply_name;
}

function supplyStock(r: SupplyInventoryRecord): number {
  return r.current_stock;
}

function supplyCategory(n: string): string {
  const x = n.toLowerCase();
  if (x.includes('aceite') || x.includes('lubricante') || x.includes('motor'))
    return 'aceite';
  if (x.includes('filtro')) return 'filtro';
  if (
    x.includes('freno') ||
    x.includes('pastilla') ||
    x.includes('líquido') ||
    x.includes('liquido')
  )
    return 'freno';
  return 'otro';
}

export function LubricantsPage() {
  const [result, setResult] = useState<SupplyPage | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ q: '', category: 'todos', status: 'todos', page: 1 });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const change =(next: Partial<typeof query>) => setQuery((current) => ({ ...current, page: 1, ...next }));

  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim();
      setQuery((current) => (current.q === q ? current : { ...current, q, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let ignore = false;
    void modulesApi
      .supplies({
        q: query.q || undefined,
        category: query.category === 'todos' ? undefined : query.category,
        stock: query.status === 'todos' ? undefined : query.status,
        page: query.page,
        per_page: 12,
      })
      .then((r) => {
        if (!ignore) { setResult(r.data); setFailed(false); }
      })
      .catch(() => { if (!ignore) setFailed(true); })
      .finally(() => setLoading(false));
    return () => {
      ignore = true;
    };
  }, [query]);

  const rows = result?.data ?? [];
  const total = result?.summary.total ?? 0;
  const lowCount = result?.summary.bajos ?? 0;
  const outCount = result?.summary.agotados ?? 0;

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Mantenimiento"
        badgeVariant="amber"
        title="Inventario y Provisión de Lubricantes"
        description="Inventario de aceites, filtros y fluidos disponibles para órdenes de trabajo preventivas y correctivas de la flota institucional."
        metricValue={String(total - outCount)}
        metricLabel="INSUMOS EN STOCK"
      />

      {/* Modern Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Insumos Totales"
          value={total}
          hint="En inventario"
          icon={<Package size={16} />}
          tone="neutral"
        />
        <StatCard
          label="Stock Bajo"
          value={lowCount}
          hint="Reponer pronto"
          icon={<AlertTriangle size={16} />}
          tone={lowCount > 0 ? 'warn' : 'neutral'}
        />
        <StatCard
          label="Agotados"
          value={outCount}
          hint="Sin existencias"
          icon={<AlertTriangle size={16} />}
          tone={outCount > 0 ? 'danger' : 'neutral'}
        />
      </div>

      <div className="module-panel">
        <div className="filters-row">
          <label style={{ flex: '1 1 200px' }}>
            Buscar
            <input
              className="form-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ej: aceite, filtro…"
            />
          </label>
          <label>
            Categoría
            <select
              className="form-select"
              value={query.category}
              onChange={(e) => change({ category: e.target.value })}
            >
              <option value="todos">Todas</option>
              {Object.entries(CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Disponibilidad
            <select
              className="form-select"
              value={query.status}
              onChange={(e) => change({ status: e.target.value })}
            >
              <option value="todos">Todas</option>
              <option value="ok">En stock</option>
              <option value="bajo">Stock bajo</option>
              <option value="agotado">Agotado</option>
            </select>
          </label>
        </div>

        {rows.length === 0 ? (
          <p className="ops-muted" style={{ textAlign: 'center', padding: 24 }}>
            {loading ? 'Cargando insumos…' : failed ? 'No se pudieron cargar los insumos.' : 'No se encontraron insumos con esos filtros.'}
          </p>
        ) : (
          <div className="supply-grid">
            {rows.map((r) => {
              const n = supplyName(r);
              const cat = supplyCategory(n);
              const meta = CATEGORY_META[cat];
              const st = stockStatus(supplyStock(r));
              const stMeta = STATUS_META[st];
              const Icon = meta.icon;
              return (
                <div className="supply-card" key={r.id}>
                  <div className={`supply-icon cat-${cat}`}>
                    <Icon size={22} />
                  </div>
                  <div className="supply-info">
                    <p className="supply-name">{n}</p>
                    <span className="supply-unit">{r.measurement_unit}</span>
                  </div>
                  <div className="supply-stock">
                    <span className="supply-stock-value">{supplyStock(r)}</span>
                    <span className={`supply-badge st-${st}`}>{stMeta.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <Pagination meta={result} onPageChange={(page) => setQuery((current) => ({ ...current, page }))} />
      </div>
    </section>
  );
}

export function DocumentsHistoryPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [rows, setRows] = useState<MobilizationRequestSummary[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('activas');
  const [type, setType] = useState('todos');
  const [destination, setDestination] = useState('todos');
  const destinationOptions = useMemo(
    () => distinctFilterOptions(rows, (r) => r.destination),
    [rows]
  );

  useEffect(() => {
    let current = true;
    modulesApi.allSolicitudes().then(r => { if (current) setRows(r.data.data); })
      .catch(() => { if (current) setLoadError(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [reloadKey]);

  const filtered = rows.filter((r) => {
    const dest = (r.destination || '').toLowerCase();
    const origin = (r.origin || '').toLowerCase();
    const matchQ =
      !q || dest.includes(q.toLowerCase()) || origin.includes(q.toLowerCase());
    const matchStatus =
      status === 'todos' ||
      (status === 'activas' ? isActiveRequestStatus(r.status) : r.status === status);
    const matchType = type === 'todos' || r.mobilization_type === type;
    const matchDestination = destination === 'todos' || r.destination === destination;
    return matchQ && matchStatus && matchType && matchDestination;
  });

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        badge="Documentos"
        badgeVariant="indigo"
        title="Historial de Documentos y Viajes"
        description="Trazabilidad documental, estados de solicitudes y verificación de soportes en el flujo institucional."
        metricValue={String(filtered.length)}
        metricLabel="Resultados del filtro"
      />
      {loading && <p role="status">Cargando historial…</p>}
      {loadError && <div className="alert alert-danger" role="alert">No se pudo cargar el historial. <Button type="button" fullWidth={false} onClick={() => { setLoading(true); setLoadError(false); setReloadKey(key => key + 1); }}>Reintentar</Button></div>}
      <div className="module-panel" hidden={loading || loadError}>
        <div className="filters-row">
          <label style={{ flex: '1 1 200px' }}>
            Buscar (origen / destino)
            <input
              className="form-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ej: Quito, Manta…"
            />
          </label>
          <label>
            Estado
            <select
              className="form-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="todos">Todos</option>
              <option value="activas">Activas (sin finalizadas)</option>
              {REQUEST_STATUS_FILTER_OPTIONS.map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo de movilización
            <select
              className="form-select"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="todos">Todos</option>
              {Object.entries(MOBILIZATION_TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Destino
            <select
              className="form-select"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            >
              <option value="todos">Todos</option>
              {destinationOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <p className="ops-muted" style={{ textAlign: 'center', padding: 24 }}>
            No hay solicitudes con esos filtros.
          </p>
        ) : (
          <div className="table-scroll">
          <table className="ops-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Destino</th>
                <th>Tipo</th>
                <th>Estado</th>
                <th>Salida</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td>{r.destination}</td>
                  <td>{labelOf(MOBILIZATION_TYPE_LABEL, r.mobilization_type)}</td>
                  <td>{labelOf(REQUEST_STATUS_LABEL, r.status)}</td>
                  <td>{formatTripMoment(r.departure_date, r.departure_time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </section>
  );
}

type TrackingTrip = {
  id: number;
  origin: string;
  destination: string;
  trip_status: string;
  driver: string;
  vehicle: string;
  stops_count: number;
  has_geo: boolean;
};

type TrackingStop = {
  id: number;
  sequence: number;
  location: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  odometer_km?: number | null;
  arrival_time?: string | null;
};

type TrackingDetail = {
  route_sheet_id: number;
  trip_status: string;
  driver_response: string;
  origin: string;
  destination: string;
  destination_address?: string | null;
  destination_latitude?: number | string | null;
  destination_longitude?: number | string | null;
  departure_date?: string | null;
  departure_time?: string | null;
  return_time?: string | null;
  return_date?: string | null;
  vehicle?: { plate: string; brand: string; model: string } | null;
  driver?: { first_name: string; last_name: string } | null;
  stops: TrackingStop[];
};

const toMapPoint = (value: number | string | null | undefined) => {
  const point = Number(value);
  return Number.isFinite(point) ? point : null;
};

export function TripDetailPage() {
  const [trips, setTrips] = useState<TrackingTrip[]>([]);
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState('');
  const [destinationFilter, setDestinationFilter] = useState('');
  const statusOptions = useMemo(
    () =>
      distinctFilterOptions(trips, (t) => t.trip_status, (v) =>
        labelOf(TRIP_STATUS_LABEL, v)
      ),
    [trips]
  );
  const destinationOptions = useMemo(
    () => distinctFilterOptions(trips, (t) => t.destination),
    [trips]
  );
  const [detail, setDetail] = useState<TrackingDetail | null>(null);
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTrips = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await modulesApi.routeMaps();
      const payload = Array.isArray(data) ? data : data?.data ?? [];
      setTrips(payload);
      setSelectedId((current) => current || payload[0]?.id || '');
    } catch {
      setError('No se pudieron cargar los viajes para seguimiento.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: number) => {
    setLoadingDetail(true);
    setError(null);
    setDetail(null);
    setMarkers([]);
    try {
      const { data } = await modulesApi.routeMap(id);
      const nextMarkers: MapMarker[] = [];
      const safeGeocode = async (query: string) => {
        try {
          return await geocodePlace(query);
        } catch {
          return null;
        }
      };
      const origin = await safeGeocode(data.origin);
      if (origin) {
        nextMarkers.push({ ...origin, kind: 'origin', label: `Origen: ${data.origin}` });
      }

      const stops = ((data.stops ?? []) as TrackingStop[])
        .slice()
        .sort((a, b) => a.sequence - b.sequence);
      for (const stop of stops) {
        const lat = toMapPoint(stop.latitude);
        const lng = toMapPoint(stop.longitude);
        if (
          lat !== null &&
          lng !== null &&
          isLikelyEcuadorCoordinate(lat, lng)
        ) {
          nextMarkers.push({
            lat,
            lng,
            kind: 'stop',
            sequence: stop.sequence,
            label: stop.location || `Parada ${stop.sequence}`,
          });
        }
      }

      const destinationLat = toMapPoint(data.destination_latitude);
      const destinationLng = toMapPoint(data.destination_longitude);
      if (
        destinationLat !== null &&
        destinationLng !== null &&
        isLikelyEcuadorCoordinate(destinationLat, destinationLng)
      ) {
        nextMarkers.push({
          lat: destinationLat,
          lng: destinationLng,
          kind: 'destination',
          label: `Destino: ${data.destination_address || data.destination}`,
        });
      } else {
        const destination = await safeGeocode(data.destination);
        if (destination) {
          nextMarkers.push({
            ...destination,
            kind: 'destination',
            label: `Destino: ${data.destination}`,
          });
        }
      }

      setDetail(data);
      setMarkers(nextMarkers);
    } catch {
      setError('No se pudo cargar el detalle de este viaje.');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadTrips();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const timer = setTimeout(() => {
      void loadDetail(Number(selectedId));
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedId]);

  return (
    <section className="module-page tracking-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <div className="page-header-group">
        <HeroMetricCard
          badge="Seguimiento Operativo"
          badgeVariant="indigo"
          title="Seguimiento del Viaje y Hoja de Ruta"
          description="Consulte el estado, la ruta, las paradas registradas y los recursos asignados a cada comisión institucional."
          metricValue={selectedId ? `#${selectedId}` : String(trips.length)}
          metricLabel={selectedId ? 'VIAJE EN CONSULTA' : 'VIAJES ASIGNADOS'}
        />
        {!loading && trips.length > 0 && (
          <div className="page-select-row page-header-select page-header-select--row">
            <div>
              <label className="form-label" htmlFor="tracking-trip">
                Seleccione un viaje
              </label>
              <SearchableSelect
                id="tracking-trip"
                value={selectedId}
                placeholder="Seleccione un viaje…"
                onChange={setSelectedId}
                filters={[
                  { key: 'estado', label: 'Estado', options: statusOptions, value: statusFilter, onChange: setStatusFilter },
                  { key: 'destino', label: 'Destino', options: destinationOptions, value: destinationFilter, onChange: setDestinationFilter },
                ]}
                options={trips.map((trip) => ({
                  value: trip.id,
                  label: `#${trip.id} · ${trip.origin} → ${trip.destination}`,
                  filterValues: {
                    estado: trip.trip_status,
                    destino: trip.destination,
                  },
                }))}
              />
            </div>
            <button
              type="button"
              className="btn btn-outline tracking-refresh"
              onClick={() => void loadTrips()}
              disabled={loading || loadingDetail}
              aria-label="Actualizar viajes"
            >
              <RefreshCw size={16} className={loading ? 'spin' : ''} aria-hidden />
              Actualizar
            </button>
          </div>
        )}
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {loading ? (
        <Skeleton className="module-panel" label="Cargando viajes disponibles…" />
      ) : trips.length === 0 ? (
        <div className="module-panel module-state" role="status">
          <strong>No hay viajes disponibles para seguimiento</strong>
          <p>Cuando exista una hoja de ruta asignada aparecerá aquí.</p>
          <button type="button" className="btn btn-outline tracking-retry" onClick={() => void loadTrips()}>
            <RefreshCw size={16} aria-hidden />
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="tracking-layout">
            <div className="module-panel tracking-map-panel">
              <div className="tracking-map-heading">
                <div>
                  <p className="module-kicker">Ruta geográfica</p>
                  <h2>{detail?.origin || 'Origen'} → {detail?.destination || 'Destino'}</h2>
                </div>
                {detail && (
                  <span className={`tracking-status status-${detail.trip_status}`}>
                    {labelOf(TRIP_STATUS_LABEL, detail.trip_status)}
                  </span>
                )}
              </div>
              <div className="tracking-map-wrap">
                <RouteMapView markers={markers} height={460} />
                {loadingDetail && (
                  <div className="map-loading" role="status">
                    <span className="spinner" style={{ width: 28, height: 28 }} />
                    <span>Construyendo el recorrido…</span>
                  </div>
                )}
                {!loadingDetail && detail && markers.length === 0 && (
                  <p className="map-empty">Este viaje todavía no tiene coordenadas ubicables.</p>
                )}
              </div>
            </div>

            <aside className="tracking-summary module-panel">
              {detail ? (
                <>
                  <div className="tracking-summary-head">
                    <div>
                      <p className="module-kicker">Hoja de ruta #{detail.route_sheet_id}</p>
                      <h2>Resumen del viaje</h2>
                    </div>
                    <MapPin size={22} aria-hidden />
                  </div>
                  <div className="tracking-detail-grid">
                    <div>
                      <CalendarDays size={16} aria-hidden />
                      <span>Fechas</span>
                      <strong>{formatTripMoment(detail.departure_date, detail.departure_time)} – {formatTripMoment(detail.return_date, detail.return_time)}</strong>
                    </div>
                    <div>
                      <UserRound size={16} aria-hidden />
                      <span>Conductor</span>
                      <strong>{detail.driver ? `${detail.driver.first_name} ${detail.driver.last_name}` : 'Pendiente'}</strong>
                    </div>
                    <div>
                      <CarFront size={16} aria-hidden />
                      <span>Vehículo</span>
                      <strong>{detail.vehicle ? `${detail.vehicle.plate} · ${detail.vehicle.brand} ${detail.vehicle.model}` : 'Pendiente'}</strong>
                    </div>
                    <div>
                      <MapPin size={16} aria-hidden />
                      <span>Paradas registradas</span>
                      <strong>{detail.stops?.length ?? 0}</strong>
                    </div>
                  </div>

                  <div className="tracking-itinerary">
                    <h3>Itinerario</h3>
                    <ol>
                      <li>
                        <span className="tracking-dot origin" />
                        <div><strong>Origen</strong><span>{detail.origin}</span></div>
                      </li>
                      {(detail.stops ?? []).map((stop) => (
                        <li key={stop.id}>
                          <span className="tracking-dot stop" />
                          <div>
                            <strong>Parada {stop.sequence}</strong>
                            <span>{stop.location || 'Ubicación sin descripción'}</span>
                            {stop.arrival_time && <small>{formatDateTimeReadable(stop.arrival_time)}</small>}
                          </div>
                        </li>
                      ))}
                      <li>
                        <span className="tracking-dot destination" />
                        <div><strong>Destino final</strong><span>{detail.destination_address || detail.destination}</span></div>
                      </li>
                    </ol>
                  </div>
                </>
              ) : (
                <div className="module-state" role={error ? 'alert' : 'status'}>
                  <p>{error ?? 'Seleccione un viaje para ver sus detalles.'}</p>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
