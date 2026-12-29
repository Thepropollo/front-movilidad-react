import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  MapPin,
  Calendar,
  FileCheck2,
  Building2,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Car,
  Plane,
  ArrowRight,
  User,
} from 'lucide-react';
import { getAllRequestPages } from '@/lib/requestPages';
import api from '@/services/api';
import Button from '@/components/Button';
import Input from '@/components/Input';
import LocationPicker, { LOCATING_LABEL, type SelectedLocation } from '@/components/LocationPicker';
import Modal from '@/components/Modal';
import ShowFinishedToggle from '@/components/ShowFinishedToggle';
import { formatDateReadable } from '@/lib/datetime';
import { geocodePlace, movilizacionPorUbicacion } from '@/lib/geo';
import { isActiveRequestStatus, isApprovedActiveRequestStatus } from '@/lib/requestStatus';
import { MOBILIZATION_TYPE_LABEL, REQUEST_STATUS_LABEL, labelOf } from '@/lib/labels';
import ProcessPhaseLine, {
  type ProcessPhase,
} from '@/features/shared/ProcessPhaseLine';
import { useAlerts } from '@/context/AlertsContext';
import { HeroMetricCard, StatCard } from '@/components/Cards';

interface RequestData {
  id: number;
  mobilization_type: string;
  origin: string;
  destination: string;
  destination_address?: string | null;
  travel_reason: string;
  departure_date: string;
  departure_time?: string | null;
  return_date: string;
  return_time?: string | null;
  estimated_days: number;
  projected_cost: number;
  status: string;
  phases?: ProcessPhase[];
  route_sheet?: {
    id: number;
    trip_status?: string;
    vehicle?: {
      plate: string;
      brand: string;
      model: string;
    };
    driver?: {
      user?: {
        first_name: string;
        last_name: string;
      };
    };
  } | null;
}

const RequestForm: React.FC = () => {
  const { refresh: refreshAlerts } = useAlerts();
  const submitting = useRef(false);
  // Form fields
  const [mobilizationType, setMobilizationType] = useState<string>('interna');
  const [origin, setOrigin] = useState<string>('MANTA');
  const [destination, setDestination] = useState<string>('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationPoint, setDestinationPoint] = useState<SelectedLocation>({
    lat: null,
    lng: null,
    address: '',
  });
  const [showDestinationMap, setShowDestinationMap] = useState(false);
  const [locatingDestination, setLocatingDestination] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [travelReason, setTravelReason] = useState<string>('');
  const [occupantCount, setOccupantCount] = useState('1');
  const [publicServantsCount, setPublicServantsCount] = useState('0');
  const [communicationNumber, setCommunicationNumber] = useState('');
  const [activityType, setActivityType] = useState('visitas_academicas');
  const [academicProgram, setAcademicProgram] = useState('');
  const [departureDate, setDepartureDate] = useState<string>('');
  const [departureTime, setDepartureTime] = useState<string>('');
  const [returnDate, setReturnDate] = useState<string>('');
  const [returnTime, setReturnTime] = useState<string>('');

  // UI state
  const [loading, setLoading] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]> | null>(null);

  // Modal / pre-calculation state
  const [showModal, setShowModal] = useState<boolean>(false);
  const [preCalcData, setPreCalcData] = useState<{
    message?: string;
    requires_confirmation?: boolean;
    estimated_days?: number;
    projected_cost?: number;
    calculation_details?: {
      daily_rate?: number;
      extra_hours_cost?: number;
      fuel_estimate?: number;
      subtotal?: number;
    };
    request?: RequestData;
  } | null>(null);

  // Past requests
  const [pastRequests, setPastRequests] = useState<RequestData[]>([]);
  const [showFinished, setShowFinished] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Distinguir una lista vacía de una carga pendiente o fallida.
  const fetchRequests = async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const response = await getAllRequestPages<RequestData>();
      setPastRequests(response.data.data);
    } catch {
      setHistoryError('No se pudo cargar el historial. Pulse Actualizar para volver a intentarlo.');
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    getAllRequestPages<RequestData>()
      .then((response) => { if (!ignore) setPastRequests(response.data.data); })
      .catch(() => { if (!ignore) setHistoryError('No se pudo cargar el historial. Pulse Actualizar para volver a intentarlo.'); })
      .finally(() => { if (!ignore) setHistoryLoading(false); });
    return () => { ignore = true; };
  }, []);

  const requestPayload = (
    fundsAccepted: boolean,
    point: SelectedLocation = destinationPoint,
    address: string = destinationAddress,
    tipo: string = mobilizationType,
  ) => ({
    mobilization_type: tipo,
    origin,
    destination,
    destination_address: address.trim() || null,
    destination_latitude: point.lat,
    destination_longitude: point.lng,
    travel_reason: travelReason,
    occupant_count: Number(occupantCount) || 1,
    public_servants_count: Number(publicServantsCount) || 0,
    communication_number: communicationNumber || null,
    activity_type: activityType || null,
    academic_program: academicProgram || null,
    departure_date: departureDate,
    departure_time: departureTime,
    return_date: returnDate,
    return_time: returnTime,
    declaracion_fondos_aceptada: fundsAccepted,
  });

  const handleDestinationLocation = (location: SelectedLocation) => {
    setDestinationPoint(location);
    setDestinationAddress(location.address);
    // Solo dirección final; reemplaza el destino si está vacío o tiene el texto provisional.
    const isFinal = !!location.address && location.address !== LOCATING_LABEL;
    const destinationIsPlaceholder = !destination.trim() || destination === LOCATING_LABEL;
    if (isFinal && destinationIsPlaceholder) setDestination(location.address);
    if (isFinal) setMobilizationType(movilizacionPorUbicacion(location.address));
    setLocationError(null);
  };

  const locateDestination = async () => {
    const query = destinationAddress.trim() || destination.trim();
    if (!query) {
      setLocationError('Escriba una dirección o destino para buscarlo en el mapa.');
      return;
    }

    setLocatingDestination(true);
    setLocationError(null);
    try {
      const location = await geocodePlace(query);
      if (!location) {
        setLocationError('No encontramos esa dirección. Puede marcar el punto manualmente.');
        return;
      }
      handleDestinationLocation({
        lat: location.lat,
        lng: location.lng,
        address: location.label || query,
      });
      setMobilizationType(movilizacionPorUbicacion(location.label || query));
      setShowDestinationMap(true);
    } catch {
      setLocationError('No se pudo buscar la dirección. Puede marcar el punto manualmente.');
    } finally {
      setLocatingDestination(false);
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setErrors(null);
    setSuccessMsg(null);

    // Sin punto en el mapa: geocodifica el texto del destino (no bloquea si falla).
    let point = destinationPoint;
    let address = destinationAddress;
    let tipo = mobilizationType;
    if (point.lat === null && point.lng === null && destination.trim()) {
      try {
        const location = await geocodePlace(destination);
        if (location) {
          point = { lat: location.lat, lng: location.lng, address: location.label || destination };
          address = point.address;
          setDestinationPoint(point);
          setDestinationAddress(address);
          tipo = movilizacionPorUbicacion(address);
          setMobilizationType(tipo);
        }
      } catch {
        // Sigue sin coordenadas.
      }
    }

    try {
      const response = await api.post('/solicitudes', requestPayload(false, point, address, tipo));

      if (response.data.requires_confirmation) {
        setPreCalcData(response.data);
        setShowModal(true);
      }
    } catch (err: unknown) {
      const apiErr = err as {
        response?: {
          data?: {
            errors?: Record<string, string[]>;
            message?: string;
          };
        };
      };
      if (apiErr.response?.data?.errors) {
        setErrors(apiErr.response.data.errors);
      } else {
        setErrors({
          general: [
            apiErr.response?.data?.message || 'Error al procesar la solicitud',
          ],
        });
      }
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setShowModal(false);
    setErrors(null);

    try {
      const response = await api.post('/solicitudes', requestPayload(true));

      setSuccessMsg(response.data.message);
      refreshAlerts();
      // Reset form
      setDestination('');
      setTravelReason('');
      setDepartureDate('');
      setDepartureTime('');
      setReturnDate('');
      setReturnTime('');
      setOrigin('MANTA');
      setDestinationAddress('');
      setDestinationPoint({ lat: null, lng: null, address: '' });
      setShowDestinationMap(false);

      setOccupantCount('1');
      setPublicServantsCount('0');
      setCommunicationNumber('');
      setAcademicProgram('');
      setActivityType('visitas_academicas');
      setMobilizationType('interna');
      setLocationError(null);

      // Refresh requests list
      void fetchRequests();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: {
          data?: {
            errors?: Record<string, string[]>;
            message?: string;
          };
        };
      };
      if (apiErr.response?.data?.errors) {
        setErrors(apiErr.response.data.errors);
      } else {
        setErrors({
          general: [
            apiErr.response?.data?.message || 'Error al procesar la solicitud',
          ],
        });
      }
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    let toneClass = 'is-invited';
    if (status.includes('aprob') || status === 'autorizada_secretaria') toneClass = 'is-active';
    else if (status.includes('pend')) toneClass = 'is-suspended';
    else if (status.includes('rechaz')) toneClass = 'is-danger';
    else if (status.includes('viaje')) toneClass = 'is-invited';

    return (
      <span className={`sgv-pill-capsule ${toneClass}`}>
        {labelOf(REQUEST_STATUS_LABEL, status)}
      </span>
    );
  };

  const approvedCount = pastRequests.filter((r) =>
    isApprovedActiveRequestStatus(r.status)
  ).length;
  const pendingCount = pastRequests.filter((r) =>
    ['pendiente_secretaria', 'pendiente_gerencia'].includes(r.status)
  ).length;
  // Solicitudes cerradas (rechazadas/finalizadas/canceladas) quedan ocultas por defecto.
  const visibleRequests = showFinished
    ? pastRequests
    : pastRequests.filter((r) => isActiveRequestStatus(r.status));
  const projectedCostSum = pastRequests.reduce((sum, r) => sum + (Number(r.projected_cost) || 0), 0);

  const visibleRequestsPage = usePaged(visibleRequests);

  return (
    <div
      className="operational-page request-page wide-container mx-auto flex flex-col gap-6"
      style={{ textAlign: 'left' }}
    >
      <HeroMetricCard
        as="h1"
        title="Solicitud Oficial de Movilización y Simulación"
        description="Registre su requerimiento de movilización académica o administrativa. El sistema proyecta automáticamente los costos de comisión, viáticos fuera de sede y valida la disponibilidad institucional."
        metricValue={historyLoading || historyError ? '—' : String(pastRequests.length)}
        metricLabel="MIS SOLICITUDES"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          label="En Revisión"
          value={historyLoading || historyError ? '—' : pendingCount}
          tone={pendingCount > 0 ? 'warn' : 'neutral'}
          icon={<AlertTriangle size={18} />}
          hint={historyLoading ? 'Cargando solicitudes…' : pendingCount > 0 ? 'Pendiente Secretaría / Gerencia Administrativa' : 'Sin solicitudes en cola'}
        />
        <StatCard
          label="Aprobadas / Activas"
          value={historyLoading || historyError ? '—' : approvedCount}
          tone="ok"
          icon={<CheckCircle size={18} />}
          hint="Con autorización institucional"
        />
        <StatCard
          label="Viáticos Proyectados"
          value={`$${projectedCostSum.toFixed(2)}`}
          tone="neutral"
          icon={<Calendar size={18} />}
          hint="Suma del costo proyectado de sus solicitudes"
        />
      </div>

      {successMsg && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg text-green-800 flex items-center gap-3">
          <CheckCircle className="shrink-0 text-green-600" size={22} />
          <div>
            <p className="font-semibold">¡Operación exitosa!</p>
            <p className="text-sm">{successMsg}</p>
          </div>
        </div>
      )}

      {errors && errors.general && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-center gap-3">
          <AlertTriangle className="shrink-0 text-red-600" size={22} />
          <p className="font-semibold text-sm">{errors.general[0]}</p>
        </div>
      )}

      {errors && !errors.general && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-start gap-3">
          <AlertTriangle className="shrink-0 text-red-600 mt-0.5" size={22} />
          <div>
            <p className="font-semibold text-sm">
              No se pudo procesar la solicitud
            </p>
            <ul className="text-sm mt-1 list-disc pl-5">
              {Object.entries(errors)
                .filter(([k]) => k !== 'general')
                .map(([k, v]) => (
                  <li key={k}>{k}: {(v as string[]).join(', ')}</li>
                ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form panel */}
        <div className="lg:col-span-6 sgv-dark-form-card self-start">
          <div className="sgv-dark-form-header">
            <h2 className="sgv-dark-form-title">Datos del Viaje</h2>
            <p className="sgv-dark-form-subtitle">
              Ingresa los detalles de tu comisión de servicio institucional para simular viáticos
            </p>
          </div>

          <p className="ops-muted px-4">Los campos con * son obligatorios. Primero revise la estimación; la solicitud se registra al confirmar.</p>
          <form onSubmit={handleSimulate} className="space-y-4" aria-busy={loading}>
            <fieldset disabled={loading} className="border-0 p-0 m-0 min-w-0 space-y-4">
            <div className="form-group">
              <span id="mobilization-type-label" className="form-label">Tipo de movilización</span>
              <div role="group" aria-labelledby="mobilization-type-label" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMobilizationType('interna')}
                  className={`sgv-choice-card ${
                    mobilizationType === 'interna' ? 'is-selected' : ''
                  }`}
                >
                  <div className="sgv-choice-icon" aria-hidden="true">
                    <Car size={22} />
                  </div>
                  <div className="sgv-choice-body">
                    <strong>Movilización Interna</strong>
                    <span>Comisión dentro de Manabí</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMobilizationType('externa')}
                  className={`sgv-choice-card ${
                    mobilizationType === 'externa' ? 'is-selected' : ''
                  }`}
                >
                  <div className="sgv-choice-icon" aria-hidden="true">
                    <Plane size={22} />
                  </div>
                  <div className="sgv-choice-body">
                    <strong>Comisión Externa</strong>
                    <span>Fuera de provincia · Requiere Gerencia Administrativa</span>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Origen"
                maxLength={100}
                error={errors?.origin?.[0]}
                icon={<Building2 size={16} />}
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                required
              />
              <Input
                label="Destino"
                maxLength={150}
                icon={<MapPin size={16} />}
                placeholder="Ej. Guayaquil, Quito"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                error={
                  errors?.destination ? errors.destination[0] : undefined
                }
                required
              />
            </div>

            <div className="destination-location-section">
              <div className="destination-location-header">
                <div>
                  <p className="form-label" style={{ marginBottom: 4 }}>
                    Ubicación detallada del destino
                  </p>
                  <p className="destination-location-note">
                    Opcional. Agregue una dirección o marque el punto exacto en el mapa.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-dark-cancel destination-map-toggle text-xs"
                  onClick={() => {
                    setShowDestinationMap((visible) => !visible);
                    setLocationError(null);
                  }}
                >
                  <MapPin size={16} />
                  {showDestinationMap ? 'Ocultar mapa' : 'Ubicar en mapa'}
                </button>
              </div>

              {showDestinationMap && (
                <div className="destination-map-content">
                  <div className="destination-location-tools">
                    <Input
                      id="destination-address"
                      label="Dirección o referencia (opcional)"
                      maxLength={255}
                      error={errors?.destination_address?.[0]}
                      placeholder="Ej. Av. Malecón y calle 10, Manta"
                      value={destinationAddress}
                      onChange={(e) => {
                        setDestinationAddress(e.target.value);
                        setDestinationPoint({ lat: null, lng: null, address: '' });
                        setLocationError(null);
                      }}
                      containerStyle={{ marginBottom: 0 }}
                    />
                    <Button
                      type="button"
                      variant="dark-cancel"
                      fullWidth={false}
                      isLoading={locatingDestination}
                      onClick={() => void locateDestination()}
                    >
                      Buscar dirección
                    </Button>
                  </div>
                  {locationError && (
                    <p className="destination-location-error" role="alert">
                      {locationError}
                    </p>
                  )}
                  <LocationPicker
                    value={destinationPoint}
                    onChange={handleDestinationLocation}
                    height={240}
                  />
                  {destinationPoint.lat !== null && destinationPoint.lng !== null && (
                    <p className="destination-coordinates text-xs text-slate-500">
                      Punto seleccionado: {destinationPoint.lat.toFixed(6)},{' '}
                      {destinationPoint.lng.toFixed(6)}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                type="date"
                label="Fecha de salida"
                className="trip-date-input"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                error={
                  errors?.departure_date ? errors.departure_date[0] : undefined
                }
                required
              />

              <Input
                type="date"
                label="Fecha de retorno"
                min={departureDate || undefined}
                hint="Debe ser igual o posterior a la salida; máximo 30 días por comisión."
                className="trip-date-input"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                error={errors?.return_date ? errors.return_date[0] : undefined}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                type="time"
                label="Hora de salida"
                className="trip-date-input"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                error={
                  errors?.departure_time ? errors.departure_time[0] : undefined
                }
                required
              />

              <Input
                type="time"
                label="Hora de retorno"
                hint="Si retorna el mismo día, la hora debe ser posterior a la salida."
                className="trip-date-input"
                value={returnTime}
                onChange={(e) => setReturnTime(e.target.value)}
                error={errors?.return_time ? errors.return_time[0] : undefined}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="travel-reason" className="form-label">Motivo del viaje * </label>
              <textarea
                id="travel-reason"
                maxLength={500}
                aria-invalid={!!errors?.travel_reason}
                aria-describedby={`travel-reason-hint${errors?.travel_reason ? " travel-reason-error" : ""}`}
                rows={3}
                placeholder="Describa el propósito académico o administrativo de la comisión..."
                value={travelReason}
                onChange={(e) => setTravelReason(e.target.value)}
                className={`form-input ${errors?.travel_reason ? 'border-red-500 focus:ring-red-500/20' : ''}`}
                style={{ paddingLeft: '16px', resize: 'vertical' }}
                required
              />
              <p id="travel-reason-hint" className="ops-muted">Indique el propósito académico o administrativo. Máximo 500 caracteres ({travelReason.length}/500).</p>
              {errors?.travel_reason && (
                <span id="travel-reason-error" role="alert"
                  style={{
                    fontSize: '11px',
                    color: 'var(--danger)',
                    marginTop: '4px',
                    display: 'block',
                    fontWeight: 500,
                  }}
                >
                  {errors.travel_reason[0]}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                type="number"
                label="N.º ocupantes"
                required
                max={80}
                step={1}
                error={errors?.occupant_count?.[0]}
                hint="Total de personas de la solicitud. Se usa para comprobar la capacidad del vehículo."
                min={1}
                value={occupantCount}
                onChange={(e) => setOccupantCount(e.target.value)}
              />
              <Input
                type="number"
                label="Servidores públicos"
                required
                max={Math.min(80, Number(occupantCount) || 1)}
                step={1}
                error={errors?.public_servants_count?.[0]}
                hint="De los ocupantes indicados, cuántos son servidores públicos. Escriba 0 si no corresponde."
                min={0}
                value={publicServantsCount}
                onChange={(e) => setPublicServantsCount(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="N.º de comunicación (opcional)"
                maxLength={80}
                error={errors?.communication_number?.[0]}
                hint="Si lo deja vacío, el sistema genera el número. Si escribe uno, no debe estar repetido."
                placeholder="Oficio / memo"
                value={communicationNumber}
                onChange={(e) => setCommunicationNumber(e.target.value)}
              />
              <Input
                label="Carrera / programa (opcional)"
                maxLength={150}
                error={errors?.academic_program?.[0]}
                value={academicProgram}
                onChange={(e) => setAcademicProgram(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="activity-type" className="form-label">Tipo de actividad (PST-01)</label>
              <select
                id="activity-type"
                className="form-select"
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
              >
                <option value="visitas_academicas">Visitas académicas</option>
                <option value="clases_practicas">Clases prácticas</option>
                <option value="proyectos_vinculacion">Proyectos de vinculación</option>
                <option value="congresos_cursos">Congresos y/o cursos</option>
                <option value="reuniones_interinstitucionales">
                  Reuniones interinstitucionales
                </option>
                <option value="reuniones_matriz">
                  Reuniones en matriz y/o extensión
                </option>
                <option value="otros">Otros</option>
              </select>
            </div>

            <div className="sgv-dark-divider">
              <Button
                type="button"
                variant="dark-cancel"
                fullWidth={false}
                onClick={() => {
                  setDestination('');
                  setTravelReason('');
                  setDepartureDate('');
                  setDepartureTime('');
                  setReturnDate('');
                  setReturnTime('');
                  setOrigin('MANTA');
                  setDestinationAddress('');
                  setOccupantCount('1');
                  setPublicServantsCount('0');
                  setCommunicationNumber('');
                  setAcademicProgram('');
                  setActivityType('visitas_academicas');
                  setDestinationPoint({ lat: null, lng: null, address: '' });
                  setShowDestinationMap(false);
                  setLocationError(null);
                  setErrors(null);
                }}
              >
                Limpiar
              </Button>
              <Button
                type="submit"
                variant="dark-submit"
                fullWidth={false}
                isLoading={loading}
                icon={<FileCheck2 size={16} />}
              >
                Revisar estimación
              </Button>
            </div>
            </fieldset>
          </form>
        </div>

        {/* List panel */}
        <div className="lg:col-span-6 sgv-dark-table-card p-6 sm:p-8 self-start lg:sticky lg:top-6">
          <div className="flex justify-between items-center mb-6 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Historial de Solicitudes
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Registro cronológico de comisiones solicitadas
              </p>
            </div>
            <button
              onClick={fetchRequests}
              disabled={historyLoading}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              title="Actualizar listado"
              aria-label="Actualizar historial de solicitudes"
            >
              <RefreshCw size={18} />
            </button>
          </div>

          <div className="flex justify-end mb-4">
            <ShowFinishedToggle checked={showFinished} onChange={setShowFinished} />
          </div>

          {historyLoading ? <p role="status">Cargando historial de solicitudes…</p> : historyError ? <p role="alert" className="alert alert-danger">{historyError}</p> : visibleRequests.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="mx-auto text-slate-300 mb-4" size={48} />
              <p className="text-slate-600 font-medium">
                {pastRequests.length === 0
                  ? 'Aún no has registrado solicitudes de movilización.'
                  : 'No tienes solicitudes activas.'}
              </p>
              <p className="text-slate-500 text-xs mt-1">
                {pastRequests.length === 0 ? 'Complete el formulario para registrar su primera solicitud.' : 'Active «Mostrar finalizadas» para consultar las solicitudes cerradas.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto lg:pr-1">
              {visibleRequestsPage.rows.map((req, idx) => {
                const squircleColors = ['is-mint', 'is-lavender', 'is-purple', 'is-amber', 'is-blue'];
                const avatarVariant = squircleColors[idx % squircleColors.length];
                return (
                  <div
                    key={req.id}
                    className="rounded-xl border border-slate-200 p-4 hover:border-slate-300 transition bg-slate-50/50 hover:bg-slate-50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`sgv-avatar-squircle ${avatarVariant} mt-0.5`} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 text-sm flex items-center gap-2">
                            {req.origin}
                            <ArrowRight size={14} className="text-slate-500 shrink-0" />
                            {req.destination}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            <Calendar size={12} className="inline mr-1 text-slate-500" />
                            {formatDateReadable(req.departure_date)}
                            {req.departure_time ? ` · ${req.departure_time.slice(0, 5)}` : ''}
                            <span className="mx-1 text-slate-300">→</span>
                            {formatDateReadable(req.return_date)}
                            {req.return_time ? ` · ${req.return_time.slice(0, 5)}` : ''}
                            <span className="mx-1 text-slate-300">·</span>
                            {req.estimated_days} d
                          </p>
                          {req.destination_address && (
                            <p className="text-xs text-slate-500 mt-1 flex items-start gap-1">
                              <MapPin size={12} className="mt-0.5 shrink-0 text-slate-500" />
                              <span className="truncate">{req.destination_address}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <div>{getStatusBadge(req.status)}</div>
                    </div>
                    {req.route_sheet && (
                      <div className="mt-2.5 p-2.5 rounded-lg bg-blue-50/70 border border-blue-100 flex flex-wrap items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-1.5 text-blue-900 font-medium">
                          <Car size={13} className="text-blue-700 shrink-0" />
                          <span>
                            Unidad: <strong>{req.route_sheet.vehicle?.plate || 'Asignada'}</strong>
                            {req.route_sheet.vehicle ? ` (${req.route_sheet.vehicle.brand} ${req.route_sheet.vehicle.model})` : ''}
                          </span>
                        </div>
                        {req.route_sheet.driver?.user && (
                          <div className="flex items-center gap-1.5 text-blue-900 font-medium">
                            <User size={13} className="text-blue-700 shrink-0" />
                            <span>
                              Conductor: <strong>{req.route_sheet.driver.user.first_name} {req.route_sheet.driver.user.last_name}</strong>
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                    {req.phases && req.phases.length > 0 && (
                      <div className="mt-3">
                        <ProcessPhaseLine phases={req.phases} compact />
                      </div>
                    )}
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-200">
                      <span className="text-xs text-slate-500 uppercase">
                        {labelOf(MOBILIZATION_TYPE_LABEL, req.mobilization_type)}
                      </span>
                      <span className="font-bold text-emerald-600 text-sm">
                        ${Number(req.projected_cost).toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <Pagination meta={visibleRequestsPage.meta} onPageChange={visibleRequestsPage.setPage} />
        </div>
      </div>

      {/* Modal - Fund Declaration */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Declaración de Fondos Institucionales"
        footer={
          <>
            <Button
              variant="dark-cancel"
              onClick={() => setShowModal(false)}
              fullWidth={false}
            >
              Cancelar y Editar
            </Button>
            <Button
              variant="dark-submit"
              onClick={handleConfirm}
              isLoading={loading}
              fullWidth={false}
            >
              Confirmar y Declarar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 p-3 bg-amber-50/90 border border-amber-200/80 rounded-xl">
            <AlertTriangle className="text-amber-600 shrink-0" size={22} aria-hidden="true" />
            <p className="text-xs font-bold text-amber-900 m-0">
              Revisión previa de viáticos institucionales según normativa vigente
            </p>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line m-0">
            {preCalcData?.message}
          </p>

          <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Días Estimados
              </span>
              <span className="text-lg font-bold text-slate-900 ">
                {preCalcData?.estimated_days} día(s)
              </span>
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Costo Proyectado
              </span>
              <span className="text-xl font-extrabold text-primary ">
                ${Number(preCalcData?.projected_cost).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default RequestForm;
