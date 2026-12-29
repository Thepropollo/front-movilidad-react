import ResourceAssignments, { type ResourceAssignment } from '../components/ResourceAssignments';
import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Car,
  User,
  FileText,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Milestone,
  ShieldAlert,
  Award,
} from 'lucide-react';
import { getAllRequestPages } from '@/lib/requestPages';
import api from '@/services/api';
import {
  FUND_DECLARATION_MISSING_MESSAGE,
  MOBILIZATION_TYPE_LABEL,
  labelOf,
} from '@/lib/labels';
import FundDeclarationBadge from '@/components/FundDeclarationBadge';
import { formatDateReadable } from '@/lib/datetime';
import { distinctFilterOptions } from '@/lib/selectFilters';
import { useAlerts } from '@/context/AlertsContext';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import ProcessPhaseLine, {
  type ProcessPhase,
} from '@/features/shared/ProcessPhaseLine';
import { formatTripMoment } from '@/lib/datetime';
import { revealOnMount } from '@/lib/reveal';
import Skeleton from '@/components/Skeleton';

interface RequestData {
  id: number;
  mobilization_type: string;
  origin: string;
  destination: string;
  travel_reason: string;
  occupant_count: number;
  departure_date: string;
  departure_time?: string | null;
  return_time?: string | null;
  return_date: string;
  estimated_days: number;
  projected_cost: number;
  status: string;
  fund_declaration_accepted_at?: string | null;
  fund_declaration_amount?: number | string | null;
  phases?: ProcessPhase[];
  requester?: {
    first_name: string;
    last_name: string;
    faculty_institution: string;
  };
}

interface VehicleData {
  active_assignments?: ResourceAssignment[];
  id: number;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color: string;
  seats: number | null;
  current_mileage: number;
  next_oil_change_mileage: number;
  operational_status: string;
  status_label: string;
  status_details: string;
  is_selectable: boolean;
}

interface DriverData {
  active_assignments?: ResourceAssignment[];
  id: number;
  name: string;
  email?: string;
  national_id: string;
  contract_type: string;
  license_type: string;
  points: number;
  expiration_date: string;
  status_label: string;
  status_details: string;
  is_selectable: boolean;
}

// Etiquetas de status_label no disponibles (available/on_trip se tratan aparte)
const STATUS_LABEL: Record<string, string> = {
  in_maintenance: 'En taller',
  inactive: 'Inactivo',
  blocked_oil: 'Requiere aceite',
  no_points: 'Sin puntos',
  expired_license: 'Licencia vencida',
  no_license: 'Sin licencia',
};

const TransportPanel: React.FC = () => {
  const { refresh } = useAlerts();
  const submitting = useRef(false);
  // Lists from backend
  const [requests, setRequests] = useState<RequestData[]>([]);
  const [vehicles, setVehicles] = useState<VehicleData[]>([]);
  const [drivers, setDrivers] = useState<DriverData[]>([]);

  // Selection states
  const [selectedRequest, setSelectedRequest] = useState<RequestData | null>(
    null
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(
    null
  );
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);

  // UI state
  const [loading, setLoading] = useState<boolean>(false);
  const [listLoading, setListLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    message: string;
    route_sheet?: { id: number; initial_mileage: number };
  } | null>(null);

  // Filtro de destino solo en cliente (la lista no está paginada)
  const [destinationFilter, setDestinationFilter] = useState('');
  const destinationOptions = useMemo(
    () => distinctFilterOptions(requests, (r) => r.destination),
    [requests]
  );
  // Si el destino elegido ya no está en la lista (p. ej. tras asignar), vuelve a "Todos"
  const activeDestination = destinationOptions.some((o) => o.value === destinationFilter)
    ? destinationFilter
    : '';
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? null;
  // Sólo bloquea si el vehículo tiene capacidad registrada (seats null = no bloquea)
  const overCapacity =
    !!selectedRequest &&
    !!selectedVehicle &&
    selectedVehicle.seats !== null &&
    selectedRequest.occupant_count > selectedVehicle.seats;
  const fundDeclared = !!selectedRequest?.fund_declaration_accepted_at;
  const visibleRequests = activeDestination
    ? requests.filter((r) => r.destination === activeDestination)
    : requests;

  const loadAllData = async () => {
    setListLoading(true);
    setLoadFailed(false);
    setApiError(null);
    try {
      const [reqRes, vehRes, driRes] = await Promise.all([
        getAllRequestPages<RequestData>(),
        api.get('/vehicles'),
        api.get('/drivers'),
      ]);

      // Internas autorizadas por Secretaría; externas aprobadas por la Gerencia Administrativa
      const filterable = reqRes.data.data.filter(
        (r: RequestData) =>
          (r.mobilization_type === 'interna' &&
            ['autorizada_secretaria', 'pendiente'].includes(r.status)) ||
          (r.mobilization_type === 'externa' &&
            r.status === 'aprobado_gerencia')
      );

      setRequests(filterable);
      setVehicles(vehRes.data);
      setDrivers(driRes.data);

      // Reset selections if selected request is no longer in the list
      if (selectedRequest) {
        const stillExists = filterable.some(
          (r: RequestData) => r.id === selectedRequest.id
        );
        if (!stillExists) {
          setSelectedRequest(null);
          setSelectedVehicleId(null);
          setSelectedDriverId(null);
        }
      }
    } catch (err: unknown) {
      setLoadFailed(true);
      const er = err as { response?: { data?: { message?: string } } };
      setApiError(
        er.response?.data?.message || 'No se pudieron consultar solicitudes, vehículos y conductores. Pulse Actualizar para reintentar.'
      );
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      getAllRequestPages<RequestData>(),
      api.get('/vehicles'),
      api.get('/drivers'),
    ])
      .then(([reqRes, vehRes, driRes]) => {
        if (!ignore) {
          const filterable = reqRes.data.data.filter(
            (r: RequestData) =>
              (r.mobilization_type === 'interna' &&
                ['autorizada_secretaria', 'pendiente'].includes(r.status)) ||
              (r.mobilization_type === 'externa' &&
                r.status === 'aprobado_gerencia')
          );
          setRequests(filterable);
          setVehicles(vehRes.data);
          setDrivers(driRes.data);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setLoadFailed(true);
          const er = err as { response?: { data?: { message?: string } } };
          setApiError(
            er.response?.data?.message || 'No se pudieron consultar solicitudes, vehículos y conductores. Pulse Actualizar para reintentar.'
          );
        }
      })
      .finally(() => {
        if (!ignore) {
          setListLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  const handleIssueRouteSheet = async () => {
    if (submitting.current || overCapacity || loadFailed || listLoading) return;
    if (!selectedRequest || !selectedVehicleId || !selectedDriverId) {
      setApiError(
        'Debe seleccionar una solicitud, un vehículo y un conductor.'
      );
      return;
    }

    submitting.current = true;
    setLoading(true);
    setApiError(null);
    setSuccessData(null);

    try {
      const response = await api.post('/hojas-ruta', {
        request_id: selectedRequest.id,
        vehicle_id: selectedVehicleId,
        driver_id: selectedDriverId,
      });

      setSuccessData(response.data);
      setSelectedRequest(null);
      setSelectedVehicleId(null);
      setSelectedDriverId(null);
      loadAllData();
      refresh();
    } catch (err: unknown) {
      const er = err as {
        response?: {
          data?: {
            message?: string;
            errors?: Record<string, string[]>;
          };
        };
      };
      if (er.response && er.response.data) {
        const data = er.response.data;
        if (data.errors) {
          const errorsList = Object.values(data.errors).flat().join(', ');
          setApiError(errorsList);
        } else {
          setApiError(data.message || 'Error al emitir la hoja de ruta.');
        }
      } else {
        setApiError('Error de red al conectar con el servidor.');
      }
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const visibleRequestsPage = usePaged(visibleRequests);

  return (
    <div className="operational-page transport-page max-w-6xl w-full mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-3xl font-extrabold text-primary flex items-center gap-2">
            <Milestone className="text-secondary" size={28} />
            Sección de Transporte y Logística
          </h1>
          <p className="text-slate-600 mt-1">
            Asignación de recursos institucionales y emisión de Hojas de Ruta.
          </p>
        </div>
        <button
          onClick={loadAllData}
          disabled={listLoading || loading}
          className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-semibold transition cursor-pointer"
        >
          <RefreshCw className={listLoading ? 'animate-spin' : ''} size={16} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Success Notification */}
      {successData && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg text-green-800 flex items-start gap-3 shadow-sm animate-in fade-in slide-in-from-top duration-300">
          <CheckCircle className="shrink-0 text-green-600 mt-0.5" size={22} />
          <div>
            <p className="font-bold text-base">¡Hoja de Ruta Emitida!</p>
            <p className="text-sm mt-0.5">{successData.message}</p>
            <p className="text-xs text-slate-600 mt-1 font-semibold uppercase">
              Hoja de Ruta ID: #{successData.route_sheet?.id} | Kilometraje
              inicial: {successData.route_sheet?.initial_mileage} km
            </p>
          </div>
        </div>
      )}

      {/* Error Notification */}
      {apiError && (
        <div key={apiError} ref={revealOnMount} role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-start gap-3 shadow-sm animate-in fade-in duration-200">
          <AlertTriangle className="shrink-0 text-red-600 mt-0.5" size={22} />
          <div>
            <p className="font-bold">{loadFailed ? 'No se pudo cargar el panel' : 'No se pudo emitir la hoja de ruta'}</p>
            <p className="text-sm mt-0.5">{apiError}</p>
          </div>
        </div>
      )}

      {/* Hero Metric Banner Card */}
      <div className="mb-6">
        <HeroMetricCard
          headline="Solicitudes autorizadas"
          metricValue={requests.length}
          metricLabel="Por asignar"
          gradientClass="from-slate-900 via-slate-900 to-slate-800"
        />
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatCard
          label="Vehículos Listos"
          value={vehicles.filter((v) => v.is_selectable).length}
          hint={`${vehicles.length} en flota`}
          icon={<Car size={16} />}
          tone="ok"
        />
        <StatCard
          label="Conductores"
          value={drivers.filter((d) => d.is_selectable).length}
          hint={`${drivers.length} registrados`}
          icon={<User size={16} />}
          tone="neutral"
        />
        <StatCard
          label="Bloqueados / Taller"
          value={vehicles.filter((v) => !v.is_selectable && v.status_label !== 'on_trip').length}
          icon={<ShieldAlert size={16} />}
          tone={vehicles.filter((v) => !v.is_selectable && v.status_label !== 'on_trip').length > 0 ? 'warn' : 'neutral'}
        />
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Side: Requests List */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col min-h-[580px]">
          <h2 className="text-lg font-bold text-primary mb-4 pb-2 border-b border-slate-100 flex items-center justify-between">
            <span>Solicitudes por Asignar</span>
          </h2>

          {requests.length > 0 && (
            <div className="filters-row">
              <label className="form-label w-full">
                Destino
                <select
                  className="form-select w-full"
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

          {listLoading && requests.length === 0 ? (
            <Skeleton label="Cargando solicitudes…" rows={5} />
          ) : loadFailed ? (<p className="p-4 text-sm" role="status">Listado no disponible. Reintente con Actualizar; una consulta fallida no significa que no existan solicitudes.</p>) : requests.length === 0 ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-4">
              <FileText className="text-gray-300 mb-2" size={40} />
              <p className="text-slate-600 font-bold">
                Sin solicitudes pendientes
              </p>
              <p className="text-xs text-slate-600 mt-1">
                No hay solicitudes autorizadas disponibles para asignar en esta lista.
              </p>
            </div>
          ) : visibleRequests.length === 0 ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-4">
              <FileText className="text-gray-300 mb-2" size={40} />
              <p className="text-slate-600 font-bold">
                Sin solicitudes para ese destino
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Seleccione «Todos» para ver la lista completa.
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
              {visibleRequestsPage.rows.map((req) => (
                <div
                  key={req.id}
                  role="button"
                  tabIndex={!loading ? 0 : -1}

                  aria-pressed={selectedRequest?.id === req.id}
                  aria-disabled={!(!loading)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if ((event.key === 'Enter' || event.key === ' ') && (!loading)) { event.preventDefault(); event.currentTarget.click(); }
                  }}
                  onClick={() => {
                    if (loading) return;
                    setSelectedRequest(req);
                    setSelectedVehicleId(null);
                    setSelectedDriverId(null);
                    setSuccessData(null);
                  }}
                  className={`p-4 rounded-lg border text-left cursor-pointer transition flex flex-col justify-between ${
                    selectedRequest?.id === req.id
                      ? 'border-secondary bg-secondary/5 ring-1 ring-secondary'
                      : 'border-gray-200 hover:border-gray-300 bg-gray-50/50'
                  }`}
                >
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <span
                      className={`sgv-badge ${
                        req.mobilization_type === 'externa'
                          ? 'is-info'
                          : 'is-gold'
                      }`}
                    >
                      {labelOf(MOBILIZATION_TYPE_LABEL, req.mobilization_type)}
                    </span>
                    <span className="font-extrabold text-primary text-sm ">
                      ${Number(req.projected_cost).toFixed(2)}
                    </span>
                  </div>

                  <h3 className="font-bold text-gray-900 text-sm leading-tight line-clamp-1">
                    {req.origin} &rarr; {req.destination}
                  </h3>
                  {req.phases && req.phases.length > 0 && (
                    <div className="mt-2">
                      <ProcessPhaseLine phases={req.phases} compact />
                    </div>
                  )}

                  <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                    <FundDeclarationBadge
                      acceptedAt={req.fund_declaration_accepted_at}
                      amount={req.fund_declaration_amount}
                    />
                  </div>

                  <div className="text-xs text-slate-600 mt-2 space-y-1">
                    <p className="truncate">
                      <span className="font-semibold text-gray-700">
                        Solicita:
                      </span>{' '}
                      {req.requester?.first_name} {req.requester?.last_name}
                    </p>
                    <p>
                      <span className="font-semibold text-gray-700">
                        Fecha:
                      </span>{' '}
                      {formatTripMoment(req.departure_date, req.departure_time)} al {formatTripMoment(req.return_date, req.return_time)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Pagination meta={visibleRequestsPage.meta} onPageChange={visibleRequestsPage.setPage} />
        </div>

        {/* Right Side: Assignment Process */}
        <div className="lg:col-span-2 flex flex-col gap-6 min-h-[580px]">
          {!selectedRequest ? (
            <div className="flex-1 bg-slate-50/70 border border-dashed border-slate-200 rounded-xl flex flex-col justify-center items-center text-center p-8">
              <Milestone className="text-slate-300 mb-3" size={54} />
              <h3 className="text-slate-700 font-bold text-lg">
                Asignación de Recursos en Patio
              </h3>
              <p className="text-slate-500 text-sm mt-1 max-w-sm">
                Seleccione una solicitud de movilización de la lista de la
                izquierda para comenzar el despacho de vehículos y conductores.
              </p>
            </div>
          ) : (
            <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col overflow-hidden">
              {/* Active Request Info */}
              <div className="bg-gray-50 border rounded-lg p-4 mb-4 grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0 text-sm">
                <div>
                  <span className="text-xs text-slate-600 block font-bold uppercase">
                    Destino y Motivo
                  </span>
                  <span className="font-bold text-primary block truncate">
                    {selectedRequest.destination}
                  </span>
                  <span className="text-xs text-slate-600 block truncate italic">
                    "{selectedRequest.travel_reason}"
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-600 block font-bold uppercase">
                    Fechas del Viaje
                  </span>
                  <span className="font-bold text-gray-950 block">
                    {formatTripMoment(selectedRequest.departure_date, selectedRequest.departure_time)}
                  </span>
                  <span className="text-xs text-slate-600 block">
                    al {formatTripMoment(selectedRequest.return_date, selectedRequest.return_time)} (
                    {selectedRequest.estimated_days} días)
                  </span>
                </div>
                <div className="md:col-span-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3">
                  <span className="font-semibold text-gray-700">
                    Personas: {selectedRequest.occupant_count}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="font-semibold text-gray-700">
                    Capacidad del vehículo:{' '}
                    {!selectedVehicle
                      ? 'seleccione vehículo'
                      : selectedVehicle.seats === null
                        ? 'no registrada'
                        : selectedVehicle.seats}
                  </span>
                </div>
                {selectedRequest && !fundDeclared && (
                  <div role="alert" className="md:col-span-3 p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 font-semibold">
                    {FUND_DECLARATION_MISSING_MESSAGE}. No se puede asignar ni emitir la hoja de ruta.
                  </div>
                )}
                {overCapacity && (
                  <div role="alert" className="md:col-span-3 p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 font-semibold">
                    El vehículo tiene {selectedVehicle?.seats} asientos y la solicitud requiere{' '}
                    {selectedRequest.occupant_count} personas. Seleccione otro vehículo.
                  </div>
                )}
                <div>
                  <span className="text-xs text-slate-600 block font-bold uppercase">
                    Pre-Cálculo Autorizado
                  </span>
                  <span className="font-extrabold text-sky-800 text-base">
                    ${Number(selectedRequest.projected_cost).toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-600 block font-medium">
                    Viáticos institucionales
                  </span>
                </div>
              </div>

              {/* Scrollable selectors */}
              <div className="flex-1 overflow-y-auto space-y-6 pr-1">
                {((vehicles.length > 0 && vehicles.every((v) => !v.is_selectable)) ||
                  (drivers.length > 0 && drivers.every((d) => !d.is_selectable))) && (
                  <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-sm">
                    No hay recursos disponibles para emitir hoja de ruta.
                    {vehicles.length > 0 && vehicles.every((v) => !v.is_selectable) &&
                      ' Todos los vehículos están en viaje, taller o bloqueados.'}
                    {drivers.length > 0 && drivers.every((d) => !d.is_selectable) &&
                      ' No hay conductores habilitados.'}
                  </div>
                )}

                {/* 1. Vehicle Selection */}
                <div>
                  <h3 className="text-sm font-bold text-primary mb-3 flex items-center gap-1">
                    <Car size={16} className="text-secondary" />
                    1. Seleccione Vehículo Institucional
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {vehicles.map((veh) => {
                      const isSelected = selectedVehicleId === veh.id;
                      return (
                        <article
                          key={veh.id}
                          className={`h-full p-3.5 rounded-lg border text-left transition relative ${
                            !veh.is_selectable
                              ? veh.status_label === 'on_trip'
                                ? 'bg-amber-50/50 border-amber-300'
                                : 'bg-gray-50 border-red-200'
                              : isSelected
                                ? 'border-secondary bg-secondary/5 ring-1 ring-secondary cursor-pointer'
                                : 'border-gray-200 hover:border-gray-300 cursor-pointer bg-white'
                          }`}
                        >
                          <button type="button" className="w-full text-left" disabled={!veh.is_selectable || loading}
                             aria-pressed={isSelected}
                            onClick={() => { setSelectedVehicleId(veh.id); setSuccessData(null); }}>
                          <div className="flex flex-wrap justify-between items-start gap-2">
                            <div className="min-w-0 max-w-full">
                              <span className="font-extrabold text-gray-950 text-sm">
                                {veh.plate}
                              </span>
                              <p className="text-xs text-gray-600 font-semibold">
                                {veh.brand} {veh.model} ({veh.year})
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                veh.status_label === 'available'
                                  ? 'bg-green-100 text-green-800'
                                  : veh.status_label === 'on_trip'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {veh.status_label === 'available'
                                ? 'Operativo'
                                : veh.status_label === 'on_trip'
                                  ? (veh.active_assignments?.some(assignment => assignment.trip_status === 'en_ruta') ? 'En ruta' : 'Asignado / no disponible')
                                  : (STATUS_LABEL[veh.status_label] ?? 'No disponible')}
                            </span>
                          </div>

                          <div className="text-xs text-slate-600 mt-2 grid grid-cols-1 gap-1">
                            <span>
                              {veh.seats === null
                                ? 'Capacidad no registrada'
                                : `${veh.seats} asientos`}
                            </span>
                            <span>Kilometraje: {veh.current_mileage} km</span>
                            <span>
                              Próx Cambio: {veh.next_oil_change_mileage} km
                            </span>
                          </div>

                          </button>
                          <ResourceAssignments assignments={veh.active_assignments || []} resource="vehicle" unavailable={veh.status_label === 'on_trip'} />
                        </article>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Driver Selection */}
                <div>
                  <h3 className="text-sm font-bold text-primary mb-3 flex items-center gap-1">
                    <User size={16} className="text-secondary" />
                    2. Seleccione Conductor Habilitado
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    {drivers.map((dri) => {
                      const isSelected = selectedDriverId === dri.id;
                      return (
                        <article
                          key={dri.id}
                          className={`p-3.5 rounded-lg border text-left transition relative ${
                            !dri.is_selectable
                              ? dri.status_label === 'on_trip'
                                ? 'bg-amber-50/50 border-amber-300'
                                : 'bg-gray-50 border-red-200'
                              : isSelected
                                ? 'border-secondary bg-secondary/5 ring-1 ring-secondary cursor-pointer'
                                : 'border-gray-200 hover:border-gray-300 cursor-pointer bg-white'
                          }`}
                        >
                          <button type="button" className="w-full text-left" disabled={!dri.is_selectable || loading}
                             aria-pressed={isSelected}
                            onClick={() => { setSelectedDriverId(dri.id); setSuccessData(null); }}>
                          <div className="flex flex-wrap justify-between items-start gap-2">
                            <div className="min-w-0 max-w-full">
                              <span className="font-extrabold text-gray-950 text-sm">
                                {dri.name}
                              </span>
                              <p className="text-xs text-slate-600 font-medium">
                                C.I. {dri.national_id}
                              </p>
                              {dri.email && (
                                <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">
                                  {dri.email}
                                </p>
                              )}
                            </div>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                dri.status_label === 'available'
                                  ? 'bg-green-100 text-green-800'
                                  : dri.status_label === 'on_trip'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {dri.status_label === 'available'
                                ? 'Habilitado'
                                : dri.status_label === 'on_trip' ? (dri.active_assignments?.some(assignment => assignment.trip_status === 'en_ruta') ? 'En ruta' : 'Asignado / no disponible') : (STATUS_LABEL[dri.status_label] ?? 'No disponible')}
                            </span>
                          </div>

                          <div className="text-xs text-slate-600 mt-2.5 flex flex-wrap gap-2 items-center justify-between border-t pt-1.5">
                            <span className="flex items-center gap-0.5">
                              <Award size={13} className="text-secondary" />
                              Puntos:{' '}
                              <strong className="text-primary font-bold">
                                {dri.points} pt
                              </strong>
                            </span>
                            <span>Tipo: {dri.license_type}</span>
                            <span>Exp: {formatDateReadable(dri.expiration_date)}</span>
                          </div>

                          {!dri.is_selectable && (
                            <div className="mt-2.5 pt-1.5 border-t border-red-100 flex items-center gap-1.5 text-red-700 text-[10px] font-bold uppercase">
                              <ShieldAlert size={12} />
                              <span>{dri.status_details}</span>
                            </div>
                          )}
                          </button>
                          <ResourceAssignments assignments={dri.active_assignments || []} resource="driver" unavailable={dri.status_label === 'on_trip'} />
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mt-4" aria-live="polite">
                <h3 className="font-bold">Revise la asignación antes de emitir</h3>
                <dl className="trace-meta-grid">
                  <div><dt>Solicitud</dt><dd>#{selectedRequest.id} · {selectedRequest.destination}</dd></div>
                  <div><dt>Solicitante</dt><dd>{[selectedRequest.requester?.first_name, selectedRequest.requester?.last_name].filter(Boolean).join(' ') || 'Sin datos'}</dd></div>
                  <div><dt>Vehículo obligatorio</dt><dd>{selectedVehicle?.plate || 'Seleccione un vehículo'}</dd></div>
                  <div><dt>Conductor obligatorio</dt><dd>{drivers.find((driver) => driver.id === selectedDriverId)?.name || 'Seleccione un conductor'}</dd></div>
                </dl>
                {(!selectedVehicleId || !selectedDriverId) && <p className="ops-muted">Seleccione ambos recursos para habilitar «Emitir hoja de ruta».</p>}
              </div>
              {/* Action Buttons */}
              <div className="border-t pt-4 mt-4 shrink-0 flex justify-end gap-3">
                <button
                  disabled={loading}
                  onClick={() => {
                    setSelectedRequest(null);
                    setSelectedVehicleId(null);
                    setSelectedDriverId(null);
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 text-sm font-semibold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleIssueRouteSheet}
                  disabled={loading || !fundDeclared || !selectedVehicleId || !selectedDriverId || overCapacity}
                  className="px-6 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-bold shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="animate-spin" size={16} />
                      <span>Emitiendo...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle size={16} />
                      <span>Emitir Hoja de Ruta</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TransportPanel;
