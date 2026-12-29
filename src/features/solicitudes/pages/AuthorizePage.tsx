import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Plane,
  AlertCircle,
} from 'lucide-react';
import { formatTripMoment } from '@/lib/datetime';
import { MOBILIZATION_TYPE_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import { modulesApi } from '../../shared/api';
import ConfirmModal from '@/components/ConfirmModal';
import { useAlerts } from '@/context/AlertsContext';
import ProcessPhaseLine, {
  type ProcessPhase,
} from '@/features/shared/ProcessPhaseLine';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import Skeleton from '@/components/Skeleton';
import FundDeclarationBadge from '@/components/FundDeclarationBadge';

type Solicitud = {
  id: number;
  destination: string;
  mobilization_type: string;
  status: string;
  departure_date: string;
  departure_time?: string | null;
  return_time?: string | null;
  return_date?: string;
  occupant_count?: number;
  travel_reason: string;
  fund_declaration_accepted_at?: string | null;
  fund_declaration_amount?: number | string | null;
  phases?: ProcessPhase[];
  requester?: {
    first_name: string;
    last_name: string;
    faculty_institution: string;
  };
};

export default function AuthorizePage() {
  const actionBusy = useRef(false);
  const { refresh } = useAlerts();
  const [rows, setRows] = useState<Solicitud[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [observation, setObservation] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [pendingApprove, setPendingApprove] = useState<number | null>(null);
  const [invalidObservationId, setInvalidObservationId] = useState<number | null>(null);
  const [pendingReject, setPendingReject] = useState<number | null>(null);
  const [destinationFilter, setDestinationFilter] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await modulesApi.allSolicitudes({
        status: 'pendiente_secretaria',
      });
      setRows(data.data);
    } catch {
      setError('No se pudo cargar la bandeja. Intente actualizar nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    modulesApi
      .allSolicitudes({ status: 'pendiente_secretaria' })
      .then(({ data }) => {
        if (!ignore) setRows(data.data);
      })
      .catch(() => {
        if (!ignore) setError('No se pudo cargar la bandeja. Intente actualizar nuevamente.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  const prepareReject = (id: number) => {
    setMsg(null);
    if (!observation[id]?.trim()) {
      setInvalidObservationId(id);
      setError('Escriba una observación antes de rechazar la solicitud.');
      document.getElementById(`obs-${id}`)?.focus();
      return;
    }
    setInvalidObservationId(null);
    setError(null);
    setPendingReject(id);
  };

  const act = async (id: number, action: 'approve' | 'reject') => {
    if (actionBusy.current) return;
    if (action === 'reject' && !observation[id]?.trim()) {
      setError('Escriba una observación antes de rechazar la solicitud.');
      return;
    }

    setMsg(null);
    setError(null);
    actionBusy.current = true;
    setProcessingId(id);
    try {
      const { data } = await modulesApi.authorize(id, {
        action,
        observation: observation[id],
      });
      setMsg(data.message);
      await load();
      refresh();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'No se pudo procesar.');
    } finally {
      actionBusy.current = false;
      setProcessingId(null);
    }
  };

  // Filtro de destino solo en cliente; los conteos de arriba siguen sobre `rows`
  const destinationOptions = useMemo(
    () => distinctFilterOptions(rows, (r) => r.destination),
    [rows]
  );
  // Si el destino elegido ya no está en la bandeja (p. ej. tras autorizar), vuelve a "Todos"
  const activeDestination = destinationOptions.some((o) => o.value === destinationFilter)
    ? destinationFilter
    : '';
  const visibleRows = activeDestination
    ? rows.filter((r) => r.destination === activeDestination)
    : rows;

  const internasCount = rows.filter((r) => r.mobilization_type === 'interna').length;
  const externasCount = rows.filter((r) => r.mobilization_type === 'externa').length;

  const visibleRowsPage = usePaged(visibleRows);

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        as="h1"
        title="Bandeja de Autorización de Solicitudes"
        description="Revisión y validación oficial de comisiones institucionales. Las solicitudes internas quedan listas para asignación vehicular; las externas pasan a la Gerencia Administrativa."
        metricValue={String(rows.length)}
        metricLabel="SOLICITUDES PENDIENTES"
        actionLabel="Actualizar"
        onAction={() => void load()}
        actionLoading={loading}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          label="Movilización Interna"
          value={internasCount}
          tone="info"
          icon={<Car size={18} />}
          hint="Pasan directo a asignación de flota"
        />
        <StatCard
          label="Comisiones Externas"
          value={externasCount}
          tone={externasCount > 0 ? 'warn' : 'neutral'}
          icon={<Plane size={18} />}
          hint="Requieren aval de la Gerencia Administrativa"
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
        {rows.length > 0 && (
          <div className="filters-row">
            <label className="form-label">
              Destino
              <select
                className="form-select"
                value={activeDestination}
                onChange={(e) => setDestinationFilter(e.target.value)}
              >
                <option value="">Todos</option>
                {destinationOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {loading ? (
          <Skeleton label="Cargando solicitudes pendientes…" />
        ) : error && rows.length === 0 ? (
          <div className="module-state text-center py-12" role="alert">
            <strong className="text-slate-900 block mb-1">No se pudo cargar la bandeja</strong>
            <p className="ops-muted text-xs ">Use «Actualizar» para intentarlo nuevamente.</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="module-state text-center py-12" role="status">
            <CheckCircle2 size={40} className="text-emerald-500 mx-auto mb-2" />
            <strong className="text-slate-900 text-base block">No hay solicitudes pendientes</strong>
            <p className="ops-muted text-xs mt-1">La bandeja de Secretaría General está completamente al día.</p>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="module-state text-center py-12" role="status">
            <strong className="text-slate-900 text-base block">Sin solicitudes para ese destino</strong>
            <p className="ops-muted text-xs mt-1">Seleccione «Todos» para ver la bandeja completa.</p>
          </div>
        ) : (
          <ul className="ops-list divide-y divide-slate-100">
            {visibleRowsPage.rows.map((r) => (
              <li key={r.id} className="ops-item py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <strong className="text-base text-slate-900">
                      #{r.id} · {r.destination}
                    </strong>
                    <span className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                      r.mobilization_type === 'externa'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}>
                      {labelOf(MOBILIZATION_TYPE_LABEL, r.mobilization_type)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Solicitante: <span className="font-semibold text-slate-800">{r.requester?.first_name} {r.requester?.last_name}</span>
                    {r.requester?.faculty_institution ? ` (${r.requester.faculty_institution})` : ''} ·{' '}
                    Salida: <span className="font-semibold text-slate-800">{formatTripMoment(r.departure_date, r.departure_time)}</span>
                    {r.return_date ? ` → Retorno: ${formatTripMoment(r.return_date, r.return_time)}` : ''}
                    {r.occupant_count ? ` · ${r.occupant_count} ocupante(s)` : ''}
                  </p>
                  <p className="ops-muted text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="font-semibold text-slate-700">Motivo:</span> {r.travel_reason}
                  </p>
                  <FundDeclarationBadge
                    acceptedAt={r.fund_declaration_accepted_at}
                    amount={r.fund_declaration_amount}
                  />
                  {r.phases && r.phases.length > 0 && (
                    <div className="pt-1">
                      <ProcessPhaseLine phases={r.phases} compact />
                    </div>
                  )}
                  <div className="pt-1">
                    <label className="text-xs font-semibold text-slate-700 block mb-1" htmlFor={`obs-${r.id}`}>
                      Observación / Justificación (obligatorio si rechaza):
                    </label>
                    <textarea
                      id={`obs-${r.id}`}
                      className="form-input text-xs w-full"
                      rows={2}
                      placeholder="Ingrese comentarios sobre la ruta, pertinencia institucional o motivo de rechazo..."
                      value={observation[r.id] || ''}
                      maxLength={500}
                      aria-invalid={invalidObservationId === r.id || undefined}
                      aria-describedby={invalidObservationId === r.id ? `obs-error-${r.id}` : undefined}
                      onChange={(e) => {
                        setObservation((s) => ({ ...s, [r.id]: e.target.value }));
                        if (invalidObservationId === r.id && e.target.value.trim()) {
                          setInvalidObservationId(null);
                          setError(null);
                        }
                      }}
                    />
                    {invalidObservationId === r.id && (
                      <p id={`obs-error-${r.id}`} className="text-xs text-rose-800 mt-1">Explique el motivo del rechazo para que el solicitante pueda corregirlo.</p>
                    )}
                  </div>
                </div>
                <div className="ops-actions flex lg:flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    className="btn btn-primary text-xs uppercase tracking-wider px-5 py-2.5"
                    disabled={processingId !== null}
                    onClick={() => { setError(null); setInvalidObservationId(null); setPendingApprove(r.id); }}
                  >
                    {processingId === r.id ? 'Procesando…' : 'Autorizar'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger text-xs uppercase tracking-wider px-5 py-2.5"
                    disabled={processingId !== null}
                    onClick={() => prepareReject(r.id)}
                  >
                    Rechazar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination meta={visibleRowsPage.meta} onPageChange={visibleRowsPage.setPage} />
      </div>
      <ConfirmModal
        isOpen={pendingApprove !== null}
        title="Autorizar solicitud"
        message={`¿Autorizar la solicitud #${pendingApprove} · ${rows.find(row => row.id === pendingApprove)?.destination || ''}? ${rows.find(row => row.id === pendingApprove)?.mobilization_type === 'externa' ? 'Pasará a revisión de Gerencia Administrativa.' : 'Quedará disponible para asignar vehículo y conductor.'}`}
        confirmLabel="Autorizar solicitud"
        onConfirm={() => {
          const id = pendingApprove;
          setPendingApprove(null);
          if (id !== null) void act(id, 'approve');
        }}
        onCancel={() => setPendingApprove(null)}
      />
      <ConfirmModal
        isOpen={pendingReject !== null}
        title="Rechazar solicitud"
        message={`¿Rechazar la solicitud #${pendingReject} · ${rows.find(row => row.id === pendingReject)?.destination || ''}? Se usará la observación ingresada.`}
        confirmLabel="Rechazar"
        variant="danger"
        onConfirm={() => {
          const id = pendingReject;
          setPendingReject(null);
          if (id !== null) void act(id, 'reject');
        }}
        onCancel={() => setPendingReject(null)}
      />
    </section>
  );
}
