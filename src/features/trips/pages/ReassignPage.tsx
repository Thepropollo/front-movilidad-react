import { useFetch } from '@/lib/usePaged';
import Pagination from '@/components/Pagination';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Truck,
  UserCheck,
  Clock,
} from 'lucide-react';
import { DRIVER_RESPONSE_LABEL, labelOf } from '@/lib/labels';
import { formatDateReadable } from '@/lib/datetime';
import { modulesApi } from '../../shared/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';
import Skeleton from '@/components/Skeleton';

interface TripRecord {
  id: number;
  driver_response: string;
  driver_reject_reason?: string;
  request?: {
    id?: number;
    destination?: string;
    origin?: string;
    departure_date?: string;
    return_date?: string;
    occupant_count?: number;
    requester?: {
      first_name?: string;
      last_name?: string;
      faculty_institution?: string;
    };
  };
  driver?: {
    id?: number;
    user?: {
      first_name?: string;
      last_name?: string;
    };
  };
  vehicle?: {
    id?: number;
    plate?: string;
    brand?: string;
    model?: string;
    seats?: number | null;
  };
}

interface DriverRecord {
  id: number;
  name?: string;
  first_name?: string;
  last_name?: string;
  is_selectable?: boolean;
  status_details?: string;
}

interface VehicleRecord {
  id: number;
  plate: string;
  brand: string;
  model: string;
  seats?: number | null;
  is_selectable?: boolean;
}

export default function ReassignPage() {
  const [page, setPage] = useState(1);
  const fetchTrips = useCallback(
    () => modulesApi.myTrips<TripRecord>({ page, por_reasignar: 1 }),
    [page]
  );
  const { data: result, loading: tripsLoading, failed, reload: loadTrips } = useFetch(fetchTrips);
  const trips = result?.data ?? [];
  const [drivers, setDrivers] = useState<DriverRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [form, setForm] = useState<
    Record<number, { driver_id: string; vehicle_id: string }>
  >({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    Promise.all([modulesApi.drivers(), modulesApi.vehicles()])
      .then(([d, v]) => {
        if (!ignore) {
          setDrivers((d.data || []) as DriverRecord[]);
          setVehicles((v.data || []) as VehicleRecord[]);
        }
      })
      .catch(() => {
        if (!ignore) setError('No se pudo cargar reasignaciones.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  const submit = async (id: number) => {
    setMsg(null);
    setError(null);
    setSavingId(id);
    try {
      const f = form[id];
      const { data } = await modulesApi.reassign(id, {
        driver_id: Number(f?.driver_id),
        vehicle_id: f?.vehicle_id ? Number(f.vehicle_id) : undefined,
      });
      setMsg(data.message);
      setForm((s) => {
        const next = { ...s };
        delete next[id];
        return next;
      });
      setPage(1);
      loadTrips();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'Error al reasignar.');
    } finally {
      setSavingId(null);
    }
  };

  const rechazadosCount = result?.summary.rechazados ?? 0;
  const pendientesCount = result?.summary.pendientes ?? 0;
  const porReasignar = rechazadosCount + pendientesCount;
  const availableDriversCount = drivers.filter((d) => d.is_selectable).length;
  const availableVehiclesCount = vehicles.filter((v) => v.is_selectable).length;

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        as="h1"
        title="Reasignación Operativa de Choferes y Flota"
        description="Gestión inmediata de comisiones con rechazo o pendientes de confirmación. Reasigne un chofer disponible o reemplace la unidad vehicular para asegurar el cumplimiento oportuno de la agenda."
        metricValue={String(porReasignar)}
        metricLabel="COMISIONES POR REASIGNAR"
        metricHint={porReasignar > 0 ? `${pendientesCount} pendientes` : undefined}
        actionLabel="Actualizar"
        onAction={loadTrips}
        actionLoading={loading || tripsLoading}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          label="Rechazos Confirmados"
          value={rechazadosCount}
          tone={rechazadosCount > 0 ? 'danger' : 'neutral'}
          icon={<Clock size={18} />}
        />
        <StatCard
          label="Choferes Habilitados"
          value={availableDriversCount}
          tone="ok"
          icon={<UserCheck size={18} />}
          hint={`${drivers.length} choferes en nómina`}
        />
        <StatCard
          label="Vehículos Listos"
          value={availableVehiclesCount}
          tone="info"
          icon={<Truck size={18} />}
          hint={`${vehicles.length} vehículos en inventario`}
        />
      </div>


      {msg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2" role="alert">
          <AlertTriangle size={16} className="text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {failed && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm" role="alert">
          No se pudieron cargar los viajes. Use «Actualizar».
        </div>
      )}
      {loading || (tripsLoading && !result) ? (
        <Skeleton className="module-panel" label="Cargando viajes por reasignar…" />
      ) : trips.length === 0 ? (
        <div className="module-panel flex flex-col items-center justify-center py-16 text-center">
          <CheckCircle2 size={40} className="text-emerald-500 mb-2" />
          <p className="text-base font-semibold text-slate-900">
            No hay viajes por reasignar.
          </p>
          <p className="ops-muted text-sm mt-1">
            Todos los conductores han aceptado sus asignaciones o no existen alertas activas.
          </p>
        </div>
      ) : (
        trips.map((t) => {
          const current = form[t.id] || { driver_id: '', vehicle_id: '' };
          const canSubmit = Boolean(current.driver_id);
          const isRejected = t.driver_response === 'rechazado';
          // Capacidad del vehículo que quedaría (reemplazo o el actual); seats null = no bloquea
          const capVehicle = vehicles.find((v) => String(v.id) === current.vehicle_id) ?? t.vehicle;
          const seats = capVehicle?.seats ?? null;
          const people = t.request?.occupant_count ?? 0;
          const overCapacity = seats !== null && people > seats;
          return (
            <div key={t.id} className="module-panel shadow-sm border border-slate-200 rounded-xl p-5 mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900 m-0">
                  #{t.id} · {t.request?.destination || 'Sin destino'}
                </h2>
                <span
                  className={`px-3 py-1 text-xs font-bold rounded-full ${
                    isRejected
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                  }`}
                >
                  {labelOf(DRIVER_RESPONSE_LABEL, t.driver_response)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                <div>
                  <span className="ops-muted text-xs block">Ruta</span>
                  <p className="text-sm font-semibold text-slate-800 m-0 mt-0.5">
                    {t.request?.origin || '—'} → {t.request?.destination || '—'}
                  </p>
                </div>
                <div>
                  <span className="ops-muted text-xs block">Fechas</span>
                  <p className="text-sm font-semibold text-slate-800 m-0 mt-0.5">
                    {formatDateReadable(t.request?.departure_date)}
                    {t.request?.return_date ? ` → ${formatDateReadable(t.request.return_date)}` : ''}
                  </p>
                </div>
                <div>
                  <span className="ops-muted text-xs block">Conductor actual</span>
                  <p className="text-sm font-semibold text-slate-800 m-0 mt-0.5">
                    {[t.driver?.user?.first_name, t.driver?.user?.last_name].filter(Boolean).join(' ') || '—'}
                  </p>
                </div>
                <div>
                  <span className="ops-muted text-xs block">Vehículo actual</span>
                  <p className="text-sm font-semibold text-slate-800 m-0 mt-0.5">
                    {t.vehicle?.plate || '—'}
                  </p>
                </div>
                {t.request?.requester && (
                  <div className="col-span-2 sm:col-span-3">
                    <span className="ops-muted text-xs block">Solicitante institucional</span>
                    <p className="text-xs font-semibold text-slate-700 m-0 mt-0.5">
                      {t.request.requester.first_name} {t.request.requester.last_name}
                      {t.request.requester.faculty_institution ? ` · ${t.request.requester.faculty_institution}` : ''}
                      {t.request.occupant_count ? ` · ${t.request.occupant_count} pasajero(s)` : ''}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 mb-4 text-sm">
                <span className="font-semibold text-slate-700">Personas: {people}</span>
                <span className="text-slate-400">·</span>
                <span className="font-semibold text-slate-700">
                  Capacidad del vehículo: {seats === null ? 'no registrada' : seats}
                </span>
              </div>
              {overCapacity && (
                <div role="alert" className="p-3 mb-4 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm font-semibold">
                  El vehículo tiene {seats} asientos y la solicitud requiere {people} personas. Seleccione otro vehículo.
                </div>
              )}

              {t.driver_reject_reason && (
                <div className="p-3 bg-rose-50/70 border border-rose-200/60 rounded-lg text-xs text-rose-800 mb-4">
                  <strong>Motivo del rechazo:</strong> {t.driver_reject_reason}
                </div>
              )}

              <div className="flex flex-wrap items-end gap-3 pt-2">
                <label className="flex-1 min-w-[220px]">
                  <span className="text-xs font-semibold text-slate-700 block mb-1">
                    Nuevo conductor *
                  </span>
                  <SearchableSelect
                    className="w-full"
                    value={current.driver_id}
                    placeholder="Seleccione conductor…"
                    clearable
                    onChange={(next) =>
                      setForm((s) => ({
                        ...s,
                        [t.id]: { ...current, driver_id: next },
                      }))
                    }
                    options={drivers.map((d) => {
                      const rejectedThisSheet = isRejected && d.id === t.driver?.id;
                      const selectable = Boolean(d.is_selectable) && !rejectedThisSheet;
                      const suffix = rejectedThisSheet
                        ? ' — Rechazó esta asignación'
                        : d.is_selectable
                          ? ''
                          : ` — ${d.status_details ?? 'No disponible'}`;
                      return {
                        value: String(d.id),
                        label: `${d.name || `${d.first_name ?? ''} ${d.last_name ?? ''}`.trim()}${suffix}`,
                        disabled: !selectable,
                      };
                    })}
                  />
                </label>
                <label className="flex-1 min-w-[220px]">
                  <span className="text-xs font-semibold text-slate-700 block mb-1">
                    Nuevo vehículo (opcional)
                  </span>
                  <SearchableSelect
                    className="w-full"
                    value={current.vehicle_id}
                    placeholder="Mantener actual"
                    clearable
                    onChange={(next) =>
                      setForm((s) => ({
                        ...s,
                        [t.id]: { ...current, vehicle_id: next },
                      }))
                    }
                    options={vehicles.map((v) => ({
                      value: String(v.id),
                      label: `${v.plate} — ${v.brand} ${v.model} · ${v.seats == null ? 'no registrada' : `${v.seats} asientos`}${v.is_selectable ? '' : ' (no disponible)'}`,
                      disabled: !v.is_selectable,
                    }))}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-primary h-[42px] px-6 text-xs uppercase tracking-wider"
                  disabled={!canSubmit || overCapacity || savingId === t.id}
                  onClick={() => void submit(t.id)}
                >
                  {savingId === t.id ? 'Reasignando…' : 'Reasignar'}
                </button>
              </div>
            </div>
          );
        })
      )}
      {result && <Pagination meta={result} loading={tripsLoading} onPageChange={setPage} />}
    </section>
  );
}
