import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import React, { useState, useEffect, useMemo } from 'react';
import { Check, X, RefreshCw, AlertTriangle } from 'lucide-react';
import api from '@/services/api';
import HeroMetricCard from '@/components/HeroMetricCard';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import ProcessPhaseLine, {
  type ProcessPhase,
} from '@/features/shared/ProcessPhaseLine';
import { useAlerts } from '@/context/AlertsContext';
import { formatTripMoment } from '@/lib/datetime';
import { labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import { matchesSearchTerms } from '@/lib/search';

/** Etiquetas de la columna "Estado" del historial (igual que en la tabla). */
const DECISION_LABEL: Record<string, string> = {
  aprobado_gerencia: 'Aprobado',
  rechazada: 'Rechazado',
};

interface RequestData {
  id: number;
  mobilization_type: string;
  origin: string;
  destination: string;
  travel_reason: string;
  departure_date: string;
  departure_time?: string | null;
  return_time?: string | null;
  return_date: string;
  estimated_days: number;
  projected_cost: number;
  status: string;
  phases?: ProcessPhase[];
  requester?: {
    first_name: string;
    last_name: string;
    faculty_institution: string;
  };
}

const GerenciaPanel: React.FC = () => {
  const { refresh } = useAlerts();
  const [requests, setRequests] = useState<RequestData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errors, setErrors] = useState<string | null>(null);

  // Approval modal state
  const [confirmApproveId, setConfirmApproveId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Rejection state
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [justification, setJustification] = useState<string>('');
  const [confirmRejectId, setConfirmRejectId] = useState<number | null>(null);

  const fetchRequests = async () => {
    setLoading(true);
    setErrors(null);
    try {
      const response = await api.get('/solicitudes', { params: { per_page: 100 } });
      setRequests(response.data.data);
      refresh();
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string } } };
      setErrors(
        er.response?.data?.message ||
          'Error al obtener solicitudes para la Gerencia Administrativa.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    api.get('/solicitudes', { params: { per_page: 100 } })
      .then((res) => {
        if (!ignore) {
          setRequests(res.data.data);
          refresh();
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          const er = err as { response?: { data?: { message?: string } } };
          setErrors(er.response?.data?.message || 'Error al obtener solicitudes para la Gerencia Administrativa.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [refresh]);

  const handleApproveClick = (id: number) => {
    setActionError(null);
    setConfirmApproveId(id);
  };

  const executeApprove = async () => {
    if (!confirmApproveId) return;
    setLoading(true);
    setActionError(null);
    try {
      await api.patch(`/solicitudes/${confirmApproveId}/aprobar-gerencia`, {
        action: 'approve',
      });
      setConfirmApproveId(null);
      await fetchRequests();
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string } } };
      setActionError(er.response?.data?.message || 'Error al aprobar la solicitud.');
    } finally {
      setLoading(false);
    }
  };

  const requestRejectConfirm = (e: React.FormEvent, id: number) => {
    e.preventDefault();
    if (!justification.trim()) {
      setActionError('Debe ingresar una justificación para rechazar la solicitud.');
      return;
    }
    setActionError(null);
    setConfirmRejectId(id);
  };

  const executeReject = async () => {
    const id = confirmRejectId;
    if (id === null) return;
    setLoading(true);
    setActionError(null);
    try {
      await api.patch(`/solicitudes/${id}/aprobar-gerencia`, {
        action: 'reject',
        justification,
      });
      setConfirmRejectId(null);
      setRejectingId(null);
      setJustification('');
      await fetchRequests();
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string } } };
      setActionError(er.response?.data?.message || 'Error al rechazar la solicitud.');
    } finally {
      setLoading(false);
    }
  };

  const pendingRequests = requests.filter(
    (r: RequestData) =>
      r.status === 'pendiente_gerencia' && r.mobilization_type === 'externa'
  );
  const processedRequests = useMemo(
    () =>
      requests.filter(
        (r: RequestData) => r.status === 'aprobado_gerencia' || r.status === 'rechazada'
      ),
    [requests]
  );
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const [historyDestination, setHistoryDestination] = useState('');
  const historyStatusOptions = useMemo(
    () =>
      distinctFilterOptions(processedRequests, (r) => r.status, (v) =>
        labelOf(DECISION_LABEL, v)
      ),
    [processedRequests]
  );
  const historyDestinationOptions = useMemo(
    () => distinctFilterOptions(processedRequests, (r) => r.destination),
    [processedRequests]
  );
  const visibleHistory = useMemo(
    () =>
      processedRequests.filter(
        (r) =>
          (historyStatus === '' || r.status === historyStatus) &&
          (historyDestination === '' || r.destination === historyDestination) &&
          matchesSearchTerms(historyQuery, [
            r.requester?.first_name,
            r.requester?.last_name,
            r.requester?.faculty_institution,
            r.origin,
            r.destination,
          ])
      ),
    [processedRequests, historyStatus, historyDestination, historyQuery]
  );

  const pendingRequestsPage = usePaged(pendingRequests);
  const visibleHistoryPage = usePaged(visibleHistory);

  return (
    <div className="operational-page approval-page max-w-6xl w-full mx-auto px-4 py-8">
      {/* Hero Metric Banner Card (Image 2 format) */}
      <div className="mb-6">
        <HeroMetricCard
          headline="Aprobaciones de la Gerencia Administrativa"
          author="Autorización Jerárquica de Movilización Externa y Viáticos Institucionales"
          metricValue={requests.length}
          metricLabel="Solicitudes registradas"
          gradientClass="from-slate-900 via-slate-900 to-slate-800"
        />
      </div>

      <div className="flex justify-end mb-4">
        <button
          onClick={fetchRequests}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-semibold transition cursor-pointer "
        >
          <RefreshCw className={loading ? 'animate-spin' : ''} size={16} />
          <span>Actualizar</span>
        </button>
      </div>

      {errors && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-center gap-3">
          <AlertTriangle className="shrink-0 text-red-600" size={22} />
          <p className="font-semibold text-sm">{errors}</p>
        </div>
      )}

      {/* Tabs / Sections */}
      <div className="space-y-10">
        {/* Section 1: Pendientes */}
        <div>
          <h2 className="text-xl font-bold text-primary mb-4 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
            Solicitudes Pendientes ({pendingRequests.length})
          </h2>

          {pendingRequests.length === 0 && loading ? (
            <div className="bg-white border rounded-xl p-8 text-center shadow-sm">
              <p className="text-gray-500 font-semibold">Cargando solicitudes…</p>
            </div>
          ) : pendingRequests.length === 0 && errors ? (
            <div className="bg-white border rounded-xl p-8 text-center shadow-sm">
              <p className="text-gray-700 font-bold">No se pudieron cargar las solicitudes.</p>
              <div className="mt-4">
                <Button variant="secondary" fullWidth={false} onClick={() => void fetchRequests()}>
                  Reintentar
                </Button>
              </div>
            </div>
          ) : pendingRequests.length === 0 ? (
            <div className="bg-white border rounded-xl p-8 text-center shadow-sm">
              <Check
                className="mx-auto text-green-500 mb-3 bg-green-100 p-2.5 rounded-full"
                size={48}
              />
              <p className="text-gray-600 font-bold">¡Todo al día!</p>
              <p className="text-gray-400 text-sm mt-1">
                No hay solicitudes de movilización externa pendientes de su
                aprobación.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {pendingRequestsPage.rows.map((req) => (
                <div
                  key={req.id}
                  className="bg-white rounded-xl shadow-md border border-gray-100 p-6 flex flex-col justify-between hover:shadow-lg transition"
                >
                  <div>
                    {/* Header Card */}
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-bold text-primary">
                          {req.origin} &rarr; {req.destination}
                        </h3>
                        {req.phases && req.phases.length > 0 && (
                          <div className="mt-2">
                            <ProcessPhaseLine phases={req.phases} compact />
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-gray-400 block uppercase font-bold">
                          Costo Proyectado
                        </span>
                        <span className="font-extrabold text-primary text-lg">
                          ${Number(req.projected_cost).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="space-y-2.5 text-sm text-gray-600 mb-6 bg-gray-50 p-4 rounded-lg">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-gray-400 block">
                            Solicitado por:
                          </span>
                          <span className="font-semibold text-gray-900">
                            {req.requester?.first_name}{' '}
                            {req.requester?.last_name}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">
                            Facultad/Unidad:
                          </span>
                          <span className="font-semibold text-gray-900">
                            {req.requester?.faculty_institution}
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-gray-200 pt-2 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-gray-400 block">
                            Fecha Salida:
                          </span>
                          <span className="font-semibold text-gray-900">
                            {formatTripMoment(req.departure_date, req.departure_time)}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">
                            Fecha Retorno:
                          </span>
                          <span className="font-semibold text-gray-900">
                            {formatTripMoment(req.return_date, req.return_time)} ({req.estimated_days} días)
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-gray-200 pt-2">
                        <span className="text-gray-400 text-xs block">
                          Motivo:
                        </span>
                        <p className="text-gray-800 italic mt-0.5 text-xs line-clamp-3">
                          {req.travel_reason}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  {rejectingId === req.id ? (
                    <form
                      onSubmit={(e) => requestRejectConfirm(e, req.id)}
                      className="space-y-3 pt-3 border-t"
                    >
                      <label htmlFor={`rejection-justification-${req.id}`} className="sr-only">
                        Justificación del rechazo
                      </label>
                      <textarea
                        id={`rejection-justification-${req.id}`}
                        value={justification}
                        onChange={(e) => setJustification(e.target.value)}
                        placeholder="Ingrese la justificación técnica del rechazo..."
                        className="w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 text-gray-800"
                        rows={2}
                        required
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null);
                            setJustification('');
                          }}
                          className="px-3 py-1.5 border border-gray-300 rounded text-xs font-semibold text-gray-600 bg-white hover:bg-gray-100 transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold transition cursor-pointer"
                        >
                          Enviar Rechazo
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex gap-3 border-t pt-4">
                      <button
                        onClick={() => setRejectingId(req.id)}
                        className="flex-1 py-2 px-3 border border-red-300 text-red-700 hover:bg-red-50 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <X size={14} />
                        Rechazar
                      </button>
                      <button
                        onClick={() => handleApproveClick(req.id)}
                        className="flex-1 py-2 px-3 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow"
                      >
                        <Check size={14} />
                        Aprobar Comisión
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          <Pagination meta={pendingRequestsPage.meta} onPageChange={pendingRequestsPage.setPage} />
        </div>

        {/* Section 2: Historial */}
        <div>
          <h2 className="text-xl font-bold text-primary mb-4 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-gray-400"></span>
            Historial de Decisiones ({processedRequests.length})
          </h2>

          {processedRequests.length === 0 ? (
            <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed text-gray-400 text-sm">
              No se han procesado solicitudes anteriormente.
            </div>
          ) : (
            <>
            <div className="flex flex-wrap items-end gap-3 mb-4">
              <label className="flex-1 min-w-[200px] text-sm text-slate-600">
                Buscar (solicitante, facultad, ruta)
                <input
                  type="search"
                  className="form-input"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Ej: Quito, Manta…"
                />
              </label>
              <label className="text-sm text-slate-600">
                Estado
                <select
                  className="form-select"
                  value={historyStatus}
                  onChange={(e) => setHistoryStatus(e.target.value)}
                >
                  <option value="">Todos</option>
                  {historyStatusOptions.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm text-slate-600">
                Destino
                <select
                  className="form-select"
                  value={historyDestination}
                  onChange={(e) => setHistoryDestination(e.target.value)}
                >
                  <option value="">Todos</option>
                  {historyDestinationOptions.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-xs text-slate-500 pb-2">
                {`${visibleHistory.length} de ${processedRequests.length}`}
              </span>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="table-scroll">
                <table className="w-full text-left text-sm text-gray-500">
                  <thead className="text-xs uppercase bg-slate-50 text-slate-700">
                    <tr>
                      <th className="px-4 py-3">Solicitante / Facultad</th>
                      <th className="px-4 py-3">Ruta</th>
                      <th className="px-4 py-3 text-right">Costo</th>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleHistoryPage.rows.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">
                            {req.requester?.first_name}{' '}
                            {req.requester?.last_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {req.requester?.faculty_institution}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-800">
                            {req.origin} &rarr; {req.destination}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatTripMoment(req.departure_date, req.departure_time)} al {formatTripMoment(req.return_date, req.return_time)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-primary ">
                          ${Number(req.projected_cost).toFixed(2)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 text-xs">
                          {req.estimated_days} día(s)
                        </td>
                        <td className="px-4 py-3.5">
                          {req.status === 'aprobado_gerencia' ? (
                            <span className="sgv-badge is-ok">
                              Aprobado
                            </span>
                          ) : (
                            <span
                              className="sgv-badge is-danger cursor-help"
                              title={
                                req.travel_reason
                                  .split('[RECHAZADO GERENCIA ADMINISTRATIVA: ')[1]
                                  ?.replace(']', '') || 'Rechazado'
                              }
                            >
                              Rechazado
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {visibleHistory.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                          No hay resultados con estos filtros.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination meta={visibleHistoryPage.meta} onPageChange={visibleHistoryPage.setPage} />
            </div>
            </>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmRejectId !== null}
        title="Rechazar comisión"
        message={
          <>
            ¿Rechazar esta solicitud de movilización? Se notificará el rechazo con la justificación ingresada.
            {actionError && <span className="block mt-3 text-red-700 font-semibold">{actionError}</span>}
          </>
        }
        confirmLabel="Rechazar solicitud"
        variant="danger"
        isLoading={loading}
        onConfirm={() => void executeReject()}
        onCancel={() => setConfirmRejectId(null)}
      />

      {/* Modal de confirmación para aprobación */}
      <Modal
        isOpen={confirmApproveId !== null}
        onClose={() => setConfirmApproveId(null)}
        title="Autorizar Comisión de Movilización Externa"
        footer={
          <div className="flex gap-2 justify-end">
            <Button
              variant="secondary"
              onClick={() => setConfirmApproveId(null)}
              style={{ width: 'auto' }}
            >
              Cancelar
            </Button>
            <Button
              variant="gold"
              onClick={executeApprove}
              isLoading={loading}
              style={{ width: 'auto' }}
            >
              Confirmar y Autorizar
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-slate-600 leading-relaxed m-0">
            Está por emitir la aprobación jerárquica de la Gerencia Administrativa para la movilización fuera de la provincia.
            Esta acción registrará la conformidad institucional y notificará automáticamente a la Dirección de Transporte
            para la emisión de la Hoja de Ruta y asignación de recursos.
          </p>
          {actionError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-semibold">
              {actionError}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default GerenciaPanel;
