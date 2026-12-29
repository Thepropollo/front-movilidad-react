import { createPositionPublisher, type PositionSample, type PublicationState } from '../positionPublisher';
import { prepareStop } from '../stopRegistration';
import { collectPages } from '@/lib/collectPages';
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

  // Cargar viajes aceptados y seleccionar el activo. El GPS se activa desde sus controles.
  useEffect(() => {
    let current = true;
    void collectPages<Trip>(async page => (await modulesApi.myTrips<Trip>({ per_page: 100, page })).data)
      .then((list) => {
        if (!current) return;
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
      .catch(() => { if (current) setError('No se pudieron cargar sus viajes.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };

  }, []);

  // La ubicación solo se obtiene y comparte después de una acción explícita.
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [publication, setPublication] = useState<PublicationState | null>(null);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const liveRef = useRef<PositionSample | null>(null);
  const watcherRef = useRef<number | null>(null);
  const publisherRef = useRef<ReturnType<typeof createPositionPublisher> | null>(null);
  const registeringRef = useRef(false);

  useEffect(() => {
    if (!gpsEnabled) return;
    let current = true;
    const watcher = watchPosition(
      p => {
        if (!current) return;
        liveRef.current = { ...p, capturedAt: Date.now() };
        setLive(p);
        setGpsError(null);
      },
      error => {
        if (!current) return;
        liveRef.current = null;
        setLive(null);
        setGpsError(error.message);
      }
    );
    watcherRef.current = watcher;
    return () => {
      current = false;
      clearWatch(watcher);
      watcherRef.current = null;
      liveRef.current = null;
    };
  }, [gpsEnabled, gpsRetry]);

  const sharingId = trips.find(t => t.id === selectedId && t.driver_response === 'aceptado' && t.trip_status === 'en_ruta')?.id;
  useEffect(() => {
    if (!sharing || !gpsEnabled || !sharingId) return;
    const publisher = createPositionPublisher({
      read: () => liveRef.current,
      send: (sample, signal) => modulesApi.sendPosition(sharingId, sample.lat, sample.lng, signal),
      onState: state => {
        setPublication(state);
        if (state.confirmedAt) setLastSentAt(state.confirmedAt);
      },
    });
    publisherRef.current = publisher;
    return () => { publisher.stop(); publisherRef.current = null; };
  }, [sharing, gpsEnabled, sharingId]);

  const stopSharing = () => {
    publisherRef.current?.stop();
    publisherRef.current = null;
    setSharing(false);
    setPublication(null);
  };
  const stopGps = () => {
    stopSharing();
    clearWatch(watcherRef.current);
    watcherRef.current = null;
    liveRef.current = null;
    setGpsEnabled(false);
    setLive(null);
    setNavigationStart(null);
    setGpsError(null);
  };
  const locationControls = (
    <section aria-label="Control de ubicación" className="rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900">
      <p><strong>Ubicación:</strong> {gpsEnabled ? (live ? 'GPS disponible' : 'Esperando señal GPS') : 'GPS desactivado'}</p>
      <p role={publication?.kind === 'error' || publication?.kind === 'blocked' ? 'alert' : 'status'} aria-live="polite">
        {sharing ? (publication?.message || 'Preparando envío…') : 'No se está compartiendo la ubicación.'}
      </p>
      {lastSentAt && <p>Último envío confirmado: {new Date(lastSentAt).toLocaleTimeString('es-EC')}. Detener no borra la última posición recibida.</p>}
      {gpsError && <p role="alert">{gpsError} Puede reintentar o continuar sin compartir.</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn btn-outline" onClick={() => {
          if (gpsEnabled) stopGps();
          else { setGpsError(null); setGpsEnabled(true); }
        }}>{gpsEnabled ? 'Desactivar GPS' : 'Activar GPS'}</button>
        <button type="button" className="btn btn-outline" disabled={!gpsEnabled || !sharingId} onClick={() => {
          if (sharing) stopSharing();
          else { setPublication(null); setLastSentAt(null); setSharing(true); }
        }}>{sharing ? 'Detener envío de ubicación' : 'Compartir ubicación con Secretaría'}</button>
        {gpsEnabled && gpsError && <button type="button" className="btn btn-outline" onClick={() => setGpsRetry(n => n + 1)}>Reintentar GPS</button>}
        {sharing && publication?.kind === 'error' && <button type="button" className="btn btn-outline" onClick={() => publisherRef.current?.retry()}>Reintentar envío</button>}
      </div>
      {(!gpsEnabled || !sharingId) && <p className="mt-2 text-xs" role="note">{!sharingId ? 'Para compartir ubicación, el viaje debe estar aceptado y en ruta.' : 'Active el GPS para poder compartir ubicación.'}</p>}
      <p className="mt-2 text-xs">Solo se comparte mientras el viaje está en ruta y esta pantalla permanece abierta. Al cambiar de viaje o salir, el envío se detiene.</p>
    </section>
  );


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
    if (registeringRef.current) return;
    const id = value ? Number(value) : '';
    if (id === selectedId) return;
    stopSharing();
    setLastSentAt(null);
    setStopName('');
    setOdometer('');
    setNote('');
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

  const registerStop = async (mode: 'manual' | 'gps' = 'manual') => {
    if (!selectedId || registeringRef.current) return;
    const prepared = prepareStop({
      mode, inProgress: !!sharingId, name: stopName, odometer, note,
      sample: gpsEnabled ? liveRef.current : null, now: Date.now(),
    });
    if (!prepared.ok) {
      setMsg(null);
      setError(prepared.message);
      if (prepared.field) document.getElementById(prepared.field)?.focus();
      return;
    }
    registeringRef.current = true;
    setRegistering(true);
    setMsg(null);
    setError(null);
    try {
      const { data } = await modulesApi.addStop(Number(selectedId), {
        ...prepared.data,
        arrival_time: new Date().toISOString(),
      });
      setMsg(data.message);
      setStopName('');
      setOdometer('');
      setNote('');

    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'No se pudo registrar la parada.');
      registeringRef.current = false;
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
      registeringRef.current = false;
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
          {locationControls}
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
              onClick={() => void registerStop('gps')}
              disabled={registering || !sharingId || !gpsEnabled || !live}
            >
              {registering ? <Loader2 size={26} className="spin" /> : <MapPin size={26} />}
              Registrar parada GPS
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
                {voiceOn ? 'Voz: activada' : 'Voz: desactivada'}
              </button>
            )}
            <button type="button" className="driver-fs-btn" disabled={!live} onClick={() => setFollow((v) => !v)}>
              <Crosshair size={22} />
              {!live ? 'Sin ubicación GPS' : follow ? 'Siguiendo' : 'Centrar en mí'}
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
        as="h1"
        title="Navegación en Ruta y Registro de Paradas GPS"
        description="Siga la ruta paso a paso y registre las paradas con odómetro."
        metricValue={selectedTrip ? `${progressPercent}%` : (live ? 'GPS activo' : 'SIN GPS')}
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
      {locationControls}

      <div className="guide-trip-picker">
        <label className="form-label" htmlFor="guide-trip">
          Viaje activo
        </label>
        <SearchableSelect
          id="guide-trip"
          value={selectedId}
          placeholder="Seleccione un viaje…"
          disabled={loading || registering}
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
              <p className="guide-empty-title">{error ? 'No se pudieron cargar sus viajes' : 'No tiene viajes aceptados'}</p>
              <p className="guide-empty-sub">
                {error ?? 'Acepte una asignación en «Mis viajes» para ver su ruta aquí.'}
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
                  disabled={!live}
                  title="Centrar el mapa en su ubicación"
                >
                  <Crosshair size={16} />
                  {!live ? 'Sin ubicación GPS' : follow ? 'Siguiendo' : 'Centrar en mí'}
                </button>
                <button
                  type="button"
                  className="guide-btn guide-btn-register"
                  onClick={() => void registerStop('gps')}
                  disabled={registering || !sharingId || !gpsEnabled || !live}
                  title={!gpsEnabled || !live ? 'Active el GPS o complete el formulario para registrar una parada sin coordenadas.' : 'Registrar la ubicación GPS actual'}
                >
                  {registering ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <MapPin size={16} />
                  )}
                  Registrar parada aquí
                </button>
                {(!sharingId || !gpsEnabled || !live) && <p className="guide-gps-warn">Para registrar con GPS: viaje aceptado y en ruta, GPS activo y señal disponible.</p>}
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
                <strong>{live ? 'GPS activo' : gpsEnabled ? 'GPS sin señal' : 'GPS desactivado'}</strong>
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
                  ) : follow && live ? (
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
                      <div className="guide-progress-track" role="progressbar" aria-label="Puntos del itinerario completados" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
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
                <p className="ops-muted text-sm">Indique el lugar y el odómetro. Sin GPS, se guarda el registro manual sin coordenadas. El botón «Registrar parada aquí» requiere una ubicación GPS reciente.</p>
                <div className="guide-form-grid">
                  <div className="guide-field">
                    <label htmlFor="guide-stop-name">Lugar de la parada</label>
                    <input
                      id="guide-stop-name"
                      required
                      maxLength={255}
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
                      required
                      step="1"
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
                  disabled={registering || !sharingId}
                >
                  {registering ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <MapPin size={16} />
                  )}
                  Guardar parada
                </button>
                {!sharingId && <p className="guide-gps-warn">Para guardar paradas, el viaje debe estar aceptado y en ruta.</p>}
                {live ? (
                  <p className="guide-gps-ok">
                    <LocateFixed size={14} /> GPS en vivo: {live.lat.toFixed(5)},{' '}
                    {live.lng.toFixed(5)}
                    {sharing && publication?.kind === 'sent' ? ' · Ubicación recibida por Secretaría' : ' · El seguimiento continuo no está confirmado'}
                  </p>
                ) : (
                  <p className="guide-gps-warn">
                    <LocateFixed size={14} /> {gpsEnabled ? 'Sin señal GPS. La parada se guardará sin coordenadas.' : 'GPS desactivado. La parada se guardará sin coordenadas.'}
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
