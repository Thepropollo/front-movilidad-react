import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LocateFixed,
  MapPin,
  Navigation,
  Flag,
  CircleDot,
  Route,
  Loader2,
  Crosshair,
  CheckCircle2,
  ListChecks,
  Maximize2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import RouteMapView, { type MapMarker } from '@/components/RouteMapView';
import {
  fetchRouteDetails,
  geocodePlace,
  isLikelyEcuadorCoordinate,
  watchPosition,
  clearWatch,
  distanceMeters,
  type LatLng,
  type RoutePlan,
} from '@/lib/geo';
import { TRIP_STATUS_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import api from '@/services/api';
import { modulesApi } from '../../shared/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';
import Skeleton from '@/components/Skeleton';

type Trip = {
  id: number;
  trip_status: string;
  driver_response: string;
  request?: { origin?: string; destination?: string; departure_date?: string };
  vehicle?: { plate?: string; brand?: string; model?: string };
};

type Stop = {
  id: number;
  sequence: number;
  location?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  odometer_km?: number | null;
  arrival_time?: string | null;
  notes?: string | null;
};

type TripDetail = {
  route_sheet_id: number;
  trip_status: string;
  origin?: string;
  destination?: string;
  destination_address?: string | null;
  destination_latitude?: number | string | null;
  destination_longitude?: number | string | null;
  vehicle?: { plate: string; brand: string; model: string };
  stops?: Stop[];
};

const ACTIVE_STATUS = ['en_ruta', 'programado'];

const formatDistance = (meters: number) =>
  meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;

const formatDuration = (seconds: number) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
};

const formatEta = (seconds: number) =>
  new Intl.DateTimeFormat('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(Date.now() + seconds * 1000));

async function buildMarkers(data: TripDetail): Promise<MapMarker[]> {
  const next: MapMarker[] = [];
  if (data.origin) {
    const g = await geocodePlace(data.origin).catch(() => null); // geocoder down: skip the pin, not the trip
    if (g) next.push({ ...g, kind: 'origin', label: `Origen: ${data.origin}` });
  }
  (data.stops || [])
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .forEach((s) => {
       const latitude = Number(s.latitude);
       const longitude = Number(s.longitude);
       if (isLikelyEcuadorCoordinate(latitude, longitude)) {
        next.push({
          lat: latitude,
          lng: longitude,
          kind: 'stop',
          sequence: s.sequence,
          label: s.location || `Parada ${s.sequence}`,
        });
      }
    });
  if (data.destination) {
    const hasExactDestination =
      data.destination_latitude != null &&
      data.destination_longitude != null &&
      isLikelyEcuadorCoordinate(
        Number(data.destination_latitude),
        Number(data.destination_longitude)
      );
    if (hasExactDestination) {
      next.push({
        lat: Number(data.destination_latitude),
        lng: Number(data.destination_longitude),
        kind: 'destination',
        label: `Destino: ${data.destination_address || data.destination}`,
      });
    } else {
      const g = await geocodePlace(data.destination).catch(() => null); // geocoder down: skip the pin, not the trip
      if (g)
        next.push({ ...g, kind: 'destination', label: `Destino: ${data.destination}` });
    }
  }
  return next;
}

export default function ConductorRouteMapPage({ fullscreen = false }: { fullscreen?: boolean }) {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [routePlan, setRoutePlan] = useState<RoutePlan | null>(null);
  const [navigationStart, setNavigationStart] = useState<LatLng | null>(null);
  const [rerouting, setRerouting] = useState(false);
  const [live, setLive] = useState<LatLng | null>(null);
  const [follow, setFollow] = useState(true);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsRetry, setGpsRetry] = useState(0);

  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeRetry, setRouteRetry] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  const [stopName, setStopName] = useState('');
  const [odometer, setOdometer] = useState('');
  const [note, setNote] = useState('');
  const rerouteAtRef = useRef(0);

  const accepted = useMemo(
    () => trips.filter((t) => t.driver_response === 'aceptado'),
    [trips]
  );
  const [statusFilter, setStatusFilter] = useState('');
  const [destinationFilter, setDestinationFilter] = useState('');
  const statusOptions = useMemo(
    () =>
      distinctFilterOptions(accepted, (t) => t.trip_status, (v) =>
        labelOf(TRIP_STATUS_LABEL, v)
      ),
    [accepted]
  );
  const destinationOptions = useMemo(
    () => distinctFilterOptions(accepted, (t) => t.request?.destination),
    [accepted]
  );

  const stops = useMemo(
    () => (detail?.stops || []).slice().sort((a, b) => a.sequence - b.sequence),
    [detail]
  );

  // Cargar viajes aceptados, auto-seleccionar el activo y arrancar GPS en vivo.
  useEffect(() => {
    void modulesApi
      // shortcut: el selector del mapa ofrece las 100 asignaciones más recientes; upgrade: búsqueda en servidor.
      .myTrips<Trip>({ per_page: 100 })
      .then((r) => {
        const list = r.data.data;
        setTrips(list);
        const acceptedList = list.filter((t) => t.driver_response === 'aceptado');
        const active =
          acceptedList.find((t) => ACTIVE_STATUS.includes(t.trip_status)) ??
          acceptedList[0];
        if (active) {
          setSelectedId(active.id);
          setBuilding(true);
        }
      })
      .catch(() => setError('No se pudieron cargar sus viajes.'))
      .finally(() => setLoading(false));

  }, []);

  useEffect(() => {
    const watcher = watchPosition(
      (p) => {
        setLive(p);
        setGpsError(null);
      },
      (e) => setGpsError(e.message)
    );

    return () => clearWatch(watcher);
  }, [gpsRetry]);

  // Con el viaje en curso, Transporte ve la ubicación: se envía cada 20 s mientras la guía siga abierta.
  const liveRef = useRef<LatLng | null>(null);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);
  const sharingId =
    trips.find((t) => t.id === selectedId && t.driver_response === 'aceptado' && t.trip_status === 'en_ruta')?.id;
  const hasFix = live !== null;
  useEffect(() => {
    if (!sharingId || !hasFix) return;
    const send = () => {
      const p = liveRef.current;
      // Sin señal se omite; el siguiente envío lo reintenta.
      if (p) void modulesApi.sendPosition(sharingId, p.lat, p.lng).catch(() => {});
    };
    send();
    const timer = window.setInterval(send, 20000);
    return () => window.clearInterval(timer);
  }, [sharingId, hasFix]);

  // Cargar detalle (origen, destino, paradas) cuando cambia la selección.
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;

    void api
      .get(`/mapas/viajes/${selectedId}`)
      .then(async ({ data }: { data: TripDetail }) => {
        if (cancelled) return;
        setDetail(data);
        const next = await buildMarkers(data);
        if (cancelled) return;
        setMarkers(next);
        setNavigationStart(null);
        const plan = await fetchRouteDetails(next);
        if (cancelled) return;
        setRoutePlan(plan);
        if (!plan) setRouteError('No se pudo calcular la ruta entre las paradas.');
      })
      .catch(() => {
        if (!cancelled) setRouteError('No se pudo conectar con el servicio de mapas.');
      })
      .finally(() => {
        if (!cancelled) setBuilding(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, routeRetry]);

  // Enfocar el mapa apenas llega el GPS, sin esperar la respuesta del enrutador.
  useEffect(() => {
    if (!live || !detail || markers.length < 2 || navigationStart) return;
    const timer = window.setTimeout(() => setNavigationStart(live), 0);
    return () => window.clearTimeout(timer);
  }, [detail, live, markers, navigationStart]);

  // Recalcular desde la posición actual permite recuperar la ruta si el conductor toma otra calle.
  useEffect(() => {
    if (!live || !selectedId || !detail || markers.length < 2) return;
    if (Date.now() - rerouteAtRef.current < 10000) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      rerouteAtRef.current = Date.now();
      setRerouting(true);
      const completedSequences = new Set(
        stops.filter((stop) => stop.arrival_time).map((stop) => stop.sequence)
      );
      const pendingMarkers = markers.filter(
        (marker) =>
          marker.kind !== 'origin' &&
          !(marker.kind === 'stop' && marker.sequence && completedSequences.has(marker.sequence))
      );
      const recalculated = await fetchRouteDetails([live, ...pendingMarkers]);
      if (!cancelled && recalculated) {
        setRoutePlan(recalculated);
        setNavigationStart(live);
      }
      if (!cancelled) setRerouting(false);
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [detail, live, markers, selectedId, stops]);

  const selectTrip = (value: string) => {
    const id = value ? Number(value) : '';
    setRouteError(null);
    setSelectedId(id);
    setError(null);
    setMsg(null);
    if (!id) {
      setDetail(null);
      setMarkers([]);
      setRoutePlan(null);
      setNavigationStart(null);
      rerouteAtRef.current = 0;
      setBuilding(false);
    } else {
      setDetail(null);
      setMarkers([]);
      setRoutePlan(null);
      setNavigationStart(null);
      rerouteAtRef.current = 0;
      setBuilding(true);
    }
  };

  const registerStop = async () => {
    if (!selectedId) return;
    setRegistering(true);
    setMsg(null);
    setError(null);
    try {
      const { data } = await modulesApi.addStop(Number(selectedId), {
        location:
          stopName.trim() ||
          (live
            ? `Parada GPS ${live.lat.toFixed(5)}, ${live.lng.toFixed(5)}`
            : 'Parada sin nombre'),
        odometer_km: odometer ? Number(odometer) : undefined,
        notes: note.trim() || undefined,
        arrival_time: new Date().toISOString(),
        latitude: live?.lat,
        longitude: live?.lng,
      });
      setMsg(data.message);
      setStopName('');
      setOdometer('');
      setNote('');

    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'No se pudo registrar la parada.');
      setRegistering(false);
      return;
    }
    // La parada ya está guardada: un fallo aquí no es un fallo de registro.
    try {
      const { data: refreshed } = await api.get(`/mapas/viajes/${selectedId}`);
      setDetail(refreshed);
      const refreshedMarkers = await buildMarkers(refreshed);
      setMarkers(refreshedMarkers);
      setNavigationStart(null);
      setRoutePlan(await fetchRouteDetails(refreshedMarkers));
    } catch {
      setError('La parada se guardó, pero no se pudo refrescar el mapa. Recargue la página.');
    } finally {
      setRegistering(false);
    }
  };

  const remainingRouteMarkers = useMemo(() => {
    const completedSequences = new Set(
      stops.filter((stop) => stop.arrival_time).map((stop) => stop.sequence)
    );
    return markers.filter(
      (marker) =>
        marker.kind !== 'origin' &&
        !(marker.kind === 'stop' && marker.sequence && completedSequences.has(marker.sequence))
    );
  }, [markers, stops]);

  const selectedTrip = accepted.find((t) => t.id === selectedId);
  const nextStop = stops.find((stop) => !stop.arrival_time);
  const completedStops = stops.filter((stop) => stop.arrival_time).length;
  const progressTotal = stops.length + 1;
  const progressPercent = Math.round((completedStops / progressTotal) * 100);
  const nextInstruction = routePlan?.steps[0];
  const nextPointLabel = nextStop?.location || detail?.destination_address || detail?.destination;

  // Voz: solo se activa con gesto del usuario; cada maniobra se anuncia una vez.
  const speechOk = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voiceOn, setVoiceOn] = useState(false);
  const spokenRef = useRef(new Set<string>());
  useEffect(() => {
    if (!voiceOn || !speechOk || !live || !routePlan?.steps.length) return;
    const step = routePlan.steps[0];
    const key = `${step.location.lat},${step.location.lng}`;
    if (spokenRef.current.has(key) || distanceMeters(live, step.location) > 300) return;
    spokenRef.current.add(key);
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang === 'es-EC') ?? voices.find((v) => v.lang === 'es-ES') ?? null;
    const utterance = new SpeechSynthesisUtterance(step.instruction);
    utterance.lang = voice?.lang ?? 'es-ES';
    utterance.voice = voice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [voiceOn, speechOk, live, routePlan]);
  useEffect(
    () => () => {
      if (speechOk) window.speechSynthesis.cancel();
    },
    [speechOk]
  );
  const toggleVoice = () => {
    if (voiceOn) {
      window.speechSynthesis.cancel();
    } else {
      // Desbloquea el audio dentro del gesto del usuario.
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    }
    setVoiceOn((v) => !v);
  };

  if (fullscreen) {
    const noRoute = accepted.length === 0 && !loading;
    return (
      <section className="driver-fs" aria-label="Modo conducción">
        <RouteMapView
          markers={markers}
          routeMarkers={navigationStart ? remainingRouteMarkers : markers}
          height="100%"
          livePosition={live}
          routeStartPosition={navigationStart}
          follow={follow}
          maneuvers={routePlan?.steps}
        />
        <div className="driver-fs-top" role="status">
          <span>{noRoute ? 'Sin viaje aceptado' : nextStop ? 'Siguiente parada' : 'Destino final'}</span>
          <strong>{noRoute ? 'Acepte una asignación en «Mis viajes»' : nextPointLabel || (loading ? 'Cargando…' : 'Sin ruta')}</strong>
          {nextInstruction && <small>Próximo giro en {formatDistance(nextInstruction.distanceMeters)}</small>}
        </div>
        <div className="driver-fs-panel">
          {error && <p className="driver-fs-msg" role="alert">{error}</p>}
          {routeError && (
            <p className="driver-fs-msg" role="alert">
              {routeError}{' '}
              <button type="button" className="driver-fs-btn" onClick={() => { setRouteError(null); setBuilding(true); setRouteRetry((n) => n + 1); }}>
                Reintentar
              </button>
            </p>
          )}
          {msg && <p className="driver-fs-msg" role="status">{msg}</p>}
          {!noRoute && (
            <button
              type="button"
              className="driver-fs-btn driver-fs-primary"
              onClick={() => void registerStop()}
              disabled={registering || !selectedId}
            >
              {registering ? <Loader2 size={26} className="spin" /> : <MapPin size={26} />}
              Marcar llegada
            </button>
          )}
          <div className="driver-fs-actions">
            {speechOk && (
              <button
                type="button"
                className={`driver-fs-btn ${voiceOn ? 'is-active' : ''}`}
                aria-pressed={voiceOn}
                onClick={toggleVoice}
              >
                {voiceOn ? <Volume2 size={22} /> : <VolumeX size={22} />}
                {voiceOn ? 'Voz: on' : 'Voz: off'}
              </button>
            )}
            <button type="button" className="driver-fs-btn" onClick={() => setFollow((v) => !v)}>
              <Crosshair size={22} />
              {follow ? 'Siguiendo' : 'Centrar en mí'}
            </button>
            <button
              type="button"
              className="driver-fs-btn driver-fs-exit"
              onClick={() => navigate('/app/conductor/hoja-ruta')}
            >
              <X size={22} />
              Salir
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="module-page driver-route-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <button
        type="button"
        className="driver-fs-entry"
        onClick={() => navigate('/app/conductor/en-ruta')}
      >
        <Maximize2 size={22} />
        Modo conducción
      </button>

      <HeroMetricCard
        title="Navegación en Ruta y Registro de Paradas GPS"
        description="Siga la ruta paso a paso y registre las paradas con odómetro."
        metricValue={selectedTrip ? `${progressPercent}%` : (live ? 'GPS ON' : 'SIN GPS')}
        metricLabel={selectedTrip ? 'PROGRESO DE RUTA' : 'ESTADO GPS'}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Viajes Aceptados"
          value={accepted.length}
          tone="info"
          icon={<Route size={18} />}
          hint="Listos para navegación"
        />
        <StatCard
          label="Paradas Registradas"
          value={`${completedStops} / ${stops.length}`}
          tone="ok"
          icon={<CheckCircle2 size={18} />}
          hint={selectedTrip ? 'Puntos de control cubiertos' : 'Seleccione un viaje'}
        />
        <StatCard
          label="Próximo Destino"
          value={nextPointLabel || '—'}
          tone="neutral"
          icon={<Navigation size={18} />}
          hint={routePlan ? `ETA: ${formatEta(routePlan.durationSeconds)}` : 'En espera de ruta'}
        />
      </div>


      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {routeError && (
        <div className="alert alert-danger" role="alert">
          {routeError}{' '}
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => { setRouteError(null); setBuilding(true); setRouteRetry((n) => n + 1); }}>
            Reintentar
          </button>
        </div>
      )}
      {msg && (
        <div className="alert alert-info" role="status">
          {msg}
        </div>
      )}
      {gpsError && !live && (
        <div className="alert alert-warning" role="alert">
          <div>
            <strong>Ubicación no disponible</strong>
            <span>
              {gpsError} Permita el acceso a la ubicación en el navegador. Si usa
              un teléfono, abra la aplicación con HTTPS o desde localhost.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-outline gps-retry"
            onClick={() => {
              setGpsError(null);
              setGpsRetry((attempt) => attempt + 1);
            }}
          >
            Reintentar GPS
          </button>
        </div>
      )}

      <div className="guide-trip-picker">
        <label className="form-label" htmlFor="guide-trip">
          Viaje activo
        </label>
        <SearchableSelect
          id="guide-trip"
          value={selectedId}
          placeholder="Seleccione un viaje…"
          disabled={loading}
          clearable
          onChange={(next) => selectTrip(String(next))}
          filters={[
            { key: 'estado', label: 'Estado', options: statusOptions, value: statusFilter, onChange: setStatusFilter },
            { key: 'destino', label: 'Destino', options: destinationOptions, value: destinationFilter, onChange: setDestinationFilter },
          ]}
          options={accepted.map((t) => ({
            value: t.id,
            label: `#${t.id} · ${t.request?.origin ?? ''} → ${t.request?.destination ?? ''}`,
            filterValues: {
              estado: t.trip_status,
              destino: t.request?.destination,
            },
          }))}
        />
      </div>

      <div className="route-guide-layout">
        {/* Mapa */}
        <div className="guide-map module-panel">
          {accepted.length === 0 && !loading ? (
            <div className="guide-empty">
              <Route className="guide-empty-icon" size={48} />
              <p className="guide-empty-title">No tiene viajes aceptados</p>
              <p className="guide-empty-sub">
                Acepte una asignación en «Mis viajes» para ver su ruta aquí.
              </p>
            </div>
          ) : (
            <>
              <RouteMapView
                markers={markers}
                routeMarkers={navigationStart ? remainingRouteMarkers : markers}
                height={620}
                livePosition={live}
                routeStartPosition={navigationStart}
                follow={follow}
              />
              {selectedTrip && detail && routePlan && (
                <div className="guide-mobile-nav" role="status">
                  <div className="guide-mobile-nav-heading">
                    <span><Navigation size={14} /> Próxima maniobra</span>
                    <strong>{rerouting ? 'Recalculando' : live ? 'GPS activo' : 'Sin GPS'}</strong>
                  </div>
                  <p>{nextInstruction?.instruction || 'Continúe hacia su destino'}</p>
                  <div className="guide-mobile-nav-meta">
                    <span>{nextInstruction ? formatDistance(nextInstruction.distanceMeters) : 'Ruta lista'}</span>
                    <span>ETA {formatEta(routePlan.durationSeconds)}</span>
                  </div>
                </div>
              )}
              <div className="guide-map-controls">
                <button
                  type="button"
                  className={`guide-btn ${follow ? 'is-active' : ''}`}
                  onClick={() => setFollow((v) => !v)}
                  title="Centrar el mapa en su ubicación"
                >
                  <Crosshair size={16} />
                  {follow ? 'Siguiendo' : 'Centrar en mí'}
                </button>
                <button
                  type="button"
                  className="guide-btn guide-btn-register"
                  onClick={() => void registerStop()}
                  disabled={registering || !selectedId}
                >
                  {registering ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <MapPin size={16} />
                  )}
                  Registrar parada aquí
                </button>
              </div>
              {building && (
                <div className="map-loading" role="status">
                  <span className="spinner" style={{ width: 28, height: 28 }} />
                  <span>Armando ruta…</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Panel guía */}
        <aside className="guide-panel module-panel">
          {selectedTrip && detail && (
            <div className="guide-live-strip">
              <span className={`guide-live-indicator ${live ? 'is-on' : 'is-off'}`} />
              <div>
                <strong>{live ? 'GPS activo' : 'GPS sin señal'}</strong>
                <span>{live ? 'Ubicación actualizada en vivo' : 'La ruta sigue disponible'}</span>
              </div>
              <span className={`guide-trip-status status-${detail.trip_status}`}>
                {labelOf(TRIP_STATUS_LABEL, detail.trip_status)}
              </span>
            </div>
          )}

          {selectedTrip && detail && (
            <>
              <div className="guide-summary">
                <p>
                  <strong>{detail.destination}</strong>
                </p>
                <span className="guide-summary-meta">
                  {detail.vehicle?.plate} ·{' '}
                  {labelOf(TRIP_STATUS_LABEL, detail.trip_status)}
                </span>
                {detail.destination_address && (
                  <span className="guide-summary-address">
                    <MapPin size={13} /> {detail.destination_address}
                  </span>
                )}
              </div>

              <div className="guide-navigation">
                <div className="guide-navigation-heading">
                  <h2 className="guide-section-title">
                    <Navigation size={16} /> Navegación activa
                  </h2>
                  {rerouting ? (
                    <span className="guide-following-label is-recalculating">Recalculando ruta</span>
                  ) : follow ? (
                    <span className="guide-following-label">Siguiendo GPS</span>
                  ) : null}
                </div>
                {routePlan ? (
                  <>
                    <div className="guide-next-maneuver">
                      <div className="guide-next-maneuver-icon" aria-hidden="true">
                        <Navigation size={22} />
                      </div>
                      <div>
                        <span className="guide-next-label">Siguiente indicación</span>
                        <strong>{nextInstruction?.instruction || 'Continúe hacia su destino'}</strong>
                        <span className="guide-next-detail">
                          {nextInstruction
                            ? `${formatDistance(nextInstruction.distanceMeters)} hasta la maniobra`
                            : 'Siga la línea marcada en el mapa'}
                        </span>
                      </div>
                    </div>
                    <div className="guide-route-metrics">
                      <div>
                        <strong>{formatDistance(routePlan.distanceMeters)}</strong>
                        <span>{navigationStart ? 'Distancia restante' : 'Distancia total'}</span>
                      </div>
                      <div>
                        <strong>{formatDuration(routePlan.durationSeconds)}</strong>
                        <span>{navigationStart ? 'Tiempo restante' : 'Duración estimada'}</span>
                      </div>
                      <div>
                        <strong>{formatEta(routePlan.durationSeconds)}</strong>
                        <span>Llegada estimada</span>
                      </div>
                    </div>
                    <div className="guide-next-point">
                      <span className="guide-next-label">Próximo punto operativo</span>
                      <strong>
                        <Flag size={14} />{' '}
                        {nextPointLabel}
                      </strong>
                    </div>
                    <div className="guide-progress-block">
                      <div className="guide-progress-heading">
                        <span><ListChecks size={14} /> Progreso por puntos</span>
                        <strong>{completedStops}/{progressTotal}</strong>
                      </div>
                      <div className="guide-progress-track" aria-label={`${progressPercent}% de puntos completados`}>
                        <span style={{ width: `${progressPercent}%` }} />
                      </div>
                      <small>
                        {completedStops > 0
                          ? `${completedStops} parada(s) registrada(s)`
                          : 'Aún no se han registrado paradas'}
                      </small>
                    </div>
                    {routePlan.steps.length > 0 && (
                      <div className="guide-upcoming">
                        <span className="guide-next-label">Siguientes indicaciones</span>
                        <ol className="guide-instructions">
                          {routePlan.steps.slice(1, 5).map((step, index) => (
                          <li key={`${step.instruction}-${index}`}>
                            <span>{index + 1}</span>
                            <div>
                              <strong>{step.instruction}</strong>
                              <small>{formatDistance(step.distanceMeters)}</small>
                            </div>
                          </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="guide-navigation-empty">
                    Seleccione un viaje con origen y destino ubicables para mostrar la navegación.
                  </p>
                )}
              </div>

              <div className="guide-itinerary">
                <h2 className="guide-section-title">
                  <Navigation size={16} /> Itinerario
                </h2>

                <ol className="guide-steps">
                  <li className="guide-step">
                    <span className="guide-step-dot origin" />
                    <div>
                      <p className="guide-step-name">Origen</p>
                      <span className="guide-step-sub">{detail.origin}</span>
                    </div>
                  </li>

                  {stops.map((s) => (
                     <li className={`guide-step ${s.arrival_time ? 'is-complete' : ''}`} key={s.id}>
                       <span className="guide-step-dot stop">
                         {s.arrival_time && <CheckCircle2 size={12} />}
                       </span>
                       <div>
                         <p className="guide-step-name">Parada {s.sequence}</p>
                         <span className="guide-step-sub">
                           {s.location || '—'}
                           {s.odometer_km ? ` · ${s.odometer_km} km` : ''}
                         </span>
                         {s.arrival_time && <small className="guide-step-complete">Registrada</small>}
                       </div>
                     </li>
                  ))}

                  <li className="guide-step is-target">
                    <span className="guide-step-dot destination" />
                    <div>
                      <p className="guide-step-name">
                        <Flag size={13} /> Destino final
                      </p>
                       <span className="guide-step-sub">
                         {detail.destination_address || detail.destination}
                       </span>
                    </div>
                  </li>
                </ol>
              </div>

              <div className="guide-register">
                <h2 className="guide-section-title">
                  <CircleDot size={16} /> Registrar parada
                </h2>
                <div className="guide-form-grid">
                  <div className="guide-field">
                    <label htmlFor="guide-stop-name">Lugar de la parada</label>
                    <input
                      id="guide-stop-name"
                      className="form-input"
                      placeholder="Ej. Portoviejo"
                      value={stopName}
                      onChange={(e) => setStopName(e.target.value)}
                    />
                  </div>
                  <div className="guide-field">
                    <label htmlFor="guide-odometer">Odómetro (km)</label>
                    <input
                      id="guide-odometer"
                      className="form-input"
                      type="number"
                      min="0"
                      placeholder="Ej. 45230"
                      value={odometer}
                      onChange={(e) => setOdometer(e.target.value)}
                    />
                  </div>
                </div>
                <div className="guide-field guide-note-field">
                  <label htmlFor="guide-stop-note">Nota (opcional)</label>
                  <input
                    id="guide-stop-note"
                    className="form-input"
                    placeholder="Agregue una referencia o novedad"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 8 }}
                  onClick={() => void registerStop()}
                  disabled={registering || !selectedId}
                >
                  {registering ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <MapPin size={16} />
                  )}
                  Guardar parada
                </button>
                {live ? (
                  <p className="guide-gps-ok">
                    <LocateFixed size={14} /> GPS en vivo: {live.lat.toFixed(5)},{' '}
                    {live.lng.toFixed(5)}
                    {sharingId && ' · Transporte ve su ubicación'}
                  </p>
                ) : (
                  <p className="guide-gps-warn">
                    <LocateFixed size={14} /> Sin señal GPS.
                  </p>
                )}
              </div>
            </>
          )}

          {!selectedTrip && !loading && accepted.length > 0 && (
            <p className="ops-muted" style={{ padding: '12px 0' }}>
              Seleccione un viaje para ver su guía de ruta.
            </p>
          )}

          {loading && (
            <Skeleton label="Cargando viajes…" rows={4} />
          )}
        </aside>
      </div>
    </section>
  );
}
