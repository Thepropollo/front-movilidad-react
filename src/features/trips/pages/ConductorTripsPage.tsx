import { useFetch } from '@/lib/usePaged';
import Pagination from '@/components/Pagination';
import { useCallback, useRef, useState } from 'react';
import {
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  Navigation,
  AlertCircle,
  User,
  Users,
} from 'lucide-react';
import { formatTripMoment } from '@/lib/datetime';
import ConfirmModal from '@/components/ConfirmModal';
import { DRIVER_RESPONSE_LABEL, TRIP_STATUS_LABEL, labelOf } from '@/lib/labels';
import { modulesApi } from '../../shared/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import ShowFinishedToggle from '@/components/ShowFinishedToggle';
import Skeleton from '@/components/Skeleton';

type Trip = {
  id: number;
  trip_status: string;
  driver_response: string;
  driver_reject_reason?: string | null;
  request?: {
    destination: string;
    departure_date: string;
    departure_time?: string | null;
    return_time?: string | null;
    return_date?: string;
    origin: string;
    travel_reason?: string;
    occupant_count?: number;
    requester?: {
      first_name: string;
      last_name: string;
      faculty_institution?: string;
    };
  };
  vehicle?: { plate: string; brand: string; model: string };
};

export default function ConductorTripsPage() {
  const actionBusy = useRef(false);
  const [processingAction, setProcessingAction] = useState<'accept' | 'reject' | null>(null);
  const [invalidReasonId, setInvalidReasonId] = useState<number | null>(null);
  const [reason, setReason] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [actionError, setError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [pendingReject, setPendingReject] = useState<number | null>(null);
  const [showFinished, setShowFinished] = useState(false);
  const [page, setPage] = useState(1);
  // Activo: viaje no finalizado y sin rechazo del conductor (los rechazados se reasignan en otra pantalla).
  const fetchTrips = useCallback(
    () => modulesApi.myTrips<Trip>({ page, activos: showFinished ? undefined : 1 }),
    [page, showFinished]
  );
  const { data: result, loading, failed, reload: load } = useFetch(fetchTrips);
  const trips = result?.data ?? [];
  const total = result?.summary.total ?? 0;
  const error = actionError ?? (failed ? 'No se pudieron cargar viajes. Intente actualizar nuevamente.' : null);

  const prepareReject = (id: number) => {
    setMsg(null);
    if (!reason[id]?.trim()) {
      setInvalidReasonId(id);
      setError('Escriba un motivo antes de rechazar el viaje.');
      document.getElementById(`trip-reason-${id}`)?.focus();
      return;
    }
    setInvalidReasonId(null);
    setError(null);
    setPendingReject(id);
  };

  const respond = async (id: number, action: 'accept' | 'reject') => {
    if (actionBusy.current) return;
    if (action === 'reject' && !reason[id]?.trim()) {
      setError('Escriba un motivo antes de rechazar el viaje.');
      return;
    }

    setMsg(null);
    setError(null);
    actionBusy.current = true;
    setProcessingAction(action);
    setProcessingId(id);
    try {
      const { data } = await modulesApi.respondTrip(id, {
        action,
        reason: reason[id],
      });
      setMsg(data.message);
      setReason((current) => ({ ...current, [id]: '' }));
      load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'Error al responder.');
    } finally {
      actionBusy.current = false;
      setProcessingAction(null);
      setProcessingId(null);
    }
  };

  const pendientesCount = result?.summary.pendientes ?? 0;
  const aceptadosCount = result?.summary.aceptados ?? 0;
  const enRutaCount = result?.summary.en_ruta ?? 0;

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        as="h1"
        title="Mis Asignaciones y Comisiones Institucionales"
        description="Gestione sus asignaciones de viaje emitidas por Secretaría General. Acepte o rechace comisiones oportunamente para habilitar el despacho vehicular e iniciar la navegación en ruta."
        metricValue={String(total)}
        metricLabel="ASIGNACIONES TOTALES"
        actionLabel="Actualizar"
        onAction={load}
        actionLoading={loading || processingId !== null}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Pendientes de Respuesta"
          value={pendientesCount}
          tone={pendientesCount > 0 ? 'warn' : 'ok'}
          icon={<Clock size={18} />}
          hint={pendientesCount > 0 ? 'Requieren su confirmación' : 'Sin asignaciones pendientes'}
        />
        <StatCard
          label="Viajes Confirmados"
          value={aceptadosCount}
          tone="ok"
          icon={<CheckCircle2 size={18} />}
          hint="Aceptados para salida"
        />
        <StatCard
          label="En Ruta Activa"
          value={enRutaCount}
          tone={enRutaCount > 0 ? 'ok' : 'neutral'}
          icon={<Navigation size={18} />}
          hint={enRutaCount > 0 ? 'Comisión en desarrollo' : 'Ninguno en circulación'}
        />
      </div>


      {msg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2" role="status">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2" role="alert">
          <AlertCircle size={16} className="text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="module-panel shadow-sm border border-slate-200 rounded-xl p-5">
        <div className="flex justify-end mb-3">
          <ShowFinishedToggle
            checked={showFinished}
            onChange={(next) => {
              setShowFinished(next);
              setPage(1);
            }}
          />
        </div>
        {loading ? (
          <Skeleton label="Cargando asignaciones del conductor…" />
        ) : failed && trips.length === 0 ? (
          <div className="module-state text-center py-12" role="alert">
            <strong className="text-slate-900 block mb-1">No se pudieron cargar las asignaciones</strong>
            <p className="ops-muted text-xs ">Use «Actualizar» para intentarlo nuevamente.</p>
          </div>
        ) : trips.length === 0 ? (
          <div className="module-state text-center py-12" role="status">
            <CheckCircle2 size={40} className="text-emerald-500 mx-auto mb-2" />
            <strong className="text-slate-900 text-base block">
              {total === 0 ? 'No tienes viajes asignados' : 'No tienes viajes activos'}
            </strong>
            <p className="ops-muted text-xs mt-1">
              {total === 0
                ? 'Las nuevas asignaciones emitidas por Secretaría aparecerán aquí.'
                : 'Use «Mostrar finalizadas» para ver el historial.'}
            </p>
          </div>
        ) : (
          <ul className="ops-list divide-y divide-slate-100">
            {trips.map((t) => {
              const isPending = t.driver_response === 'pendiente';
              return (
                <li key={t.id} className="ops-item py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-base text-slate-900">
                        #{t.id} · {t.request?.destination || 'Sin destino'}
                      </strong>
                      <span className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                        isPending
                          ? 'bg-amber-100 text-amber-800'
                          : t.driver_response === 'aceptado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {labelOf(DRIVER_RESPONSE_LABEL, t.driver_response)}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                        Estado: {labelOf(TRIP_STATUS_LABEL, t.trip_status)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                      <p className="m-0 flex items-center gap-1.5">
                        <Navigation size={14} className="text-secondary shrink-0" />
                        <span>Ruta: <strong className="text-slate-800">{t.request?.origin} → {t.request?.destination}</strong></span>
                      </p>
                      <p className="m-0 flex items-center gap-1.5">
                        <CalendarDays size={14} className="text-secondary shrink-0" />
                        <span>Salida: <strong className="text-slate-800">{formatTripMoment(t.request?.departure_date, t.request?.departure_time)}</strong></span>
                      </p>
                      <p className="m-0 flex items-center gap-1.5">
                        <Car size={14} className="text-secondary shrink-0" />
                        <span>Vehículo: <strong className="text-slate-800">{t.vehicle?.plate} · {t.vehicle?.brand} {t.vehicle?.model}</strong></span>
                      </p>
                      {t.request?.requester && (
                        <p className="m-0 flex items-center gap-1.5">
                          <User size={14} className="text-secondary shrink-0" />
                          <span>Docente: <strong className="text-slate-800">{t.request.requester.first_name} {t.request.requester.last_name}</strong> {t.request.requester.faculty_institution ? `(${t.request.requester.faculty_institution})` : ''}</span>
                        </p>
                      )}
                      {!!t.request?.occupant_count && (
                        <p className="m-0 flex items-center gap-1.5">
                          <Users size={14} className="text-secondary shrink-0" />
                          <span>Pasajeros: <strong className="text-slate-800">{t.request.occupant_count} persona(s)</strong></span>
                        </p>
                      )}
                    </div>

                    {isPending && (
                      <div className="pt-2">
                        <label className="text-xs font-semibold text-slate-700 block mb-1" htmlFor={`trip-reason-${t.id}`}>
                          Motivo en caso de rechazo:
                        </label>
                        <textarea
                          id={`trip-reason-${t.id}`}
                          className="form-input text-xs w-full"
                          rows={2}
                          maxLength={500}
                          aria-invalid={invalidReasonId === t.id || undefined}
                          aria-describedby={invalidReasonId === t.id ? `trip-reason-error-${t.id}` : undefined}
                          placeholder="Explique el motivo si no puede atender este viaje (licencia, descanso, turno)..."
                          value={reason[t.id] || ''}
                          onChange={(e) => {
                            setReason((s) => ({ ...s, [t.id]: e.target.value }));
                            if (invalidReasonId === t.id && e.target.value.trim()) {
                              setInvalidReasonId(null);
                              setError(null);
                            }
                          }}
                        />
                        {invalidReasonId === t.id && (
                          <p id={`trip-reason-error-${t.id}`} className="text-xs text-rose-800 mt-1">Indique el motivo para que Secretaría pueda reasignar el viaje.</p>
                        )}
                      </div>
                    )}
                  </div>

                  {isPending && (
                    <div className="ops-actions flex lg:flex-col gap-2 shrink-0 pt-2 lg:pt-0">
                      <button
                        type="button"
                        className="btn btn-primary text-xs uppercase tracking-wider px-5 py-2.5"
                        disabled={processingId !== null}
                        onClick={() => void respond(t.id, 'accept')}
                      >
                        {processingId === t.id && processingAction === 'accept' ? 'Aceptando…' : 'Aceptar Viaje'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger text-xs uppercase tracking-wider px-5 py-2.5"
                        disabled={processingId !== null}
                        onClick={() => prepareReject(t.id)}
                      >
                        {processingId === t.id && processingAction === 'reject' ? 'Rechazando…' : 'Rechazar'}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {result && <Pagination meta={result} loading={loading} onPageChange={setPage} />}
      </div>
      <ConfirmModal
        isOpen={pendingReject !== null}
        title="Rechazar viaje"
        message="¿Rechazar este viaje? La solicitud volverá a Dirección de Transporte con la razón ingresada."
        confirmLabel="Rechazar viaje"
        variant="danger"
        onConfirm={() => {
          const id = pendingReject;
          setPendingReject(null);
          if (id !== null) void respond(id, 'reject');
        }}
        onCancel={() => setPendingReject(null)}
      />
    </section>
  );
}
