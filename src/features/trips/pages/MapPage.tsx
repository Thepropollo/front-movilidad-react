import { collectPages } from '@/lib/collectPages';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  MapPin,
  Navigation,
  AlertCircle,
} from 'lucide-react';
import RouteMapView, { type MapMarker } from '@/components/RouteMapView';
import { geocodePlace, isLikelyEcuadorCoordinate } from '@/lib/geo';
import { TRIP_STATUS_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import { formatDateTimeReadable } from '@/lib/datetime';
import api from '@/services/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';

type TripRow = {
  id: number;
  origin: string;
  destination: string;
  trip_status: string;
  driver: string;
  vehicle: string;
  stops_count: number;
  has_geo: boolean;
};

interface TripDetail {
  driver?: {
    first_name?: string;
    last_name?: string;
  };
  vehicle?: {
    plate?: string;
  };
  stops?: Array<{
    latitude?: number | string;
    longitude?: number | string;
    sequence?: number;
    location?: string;
    arrival_time?: string;
  }>;
  trip_status?: string;
  destination_address?: string;
  origin?: string;
  destination?: string;
  position?: { latitude: number; longitude: number; age_seconds: number } | null;
}

export default function MapPage() {
  const detailVersion = useRef(0);
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [selected, setSelected] = useState<number | ''>('');
  const [destinationFilter, setDestinationFilter] = useState('');
  // Solo se muestran los viajes que están en ruta (en marcha).
  const enRutaTrips = useMemo(() => trips.filter((t) => t.trip_status === 'en_ruta'), [trips]);
  const destinationOptions = useMemo(
    () => distinctFilterOptions(enRutaTrips, (t) => t.destination),
    [enRutaTrips]
  );
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<{ id: number; position: TripDetail['position'] } | null>(null);

  // Vuelve a pedir la posición cada 15 s mientras haya un viaje seleccionado.
  useEffect(() => {
    if (!selected) return;
    let ignore = false;
    const poll = () =>
      api
        .get<TripDetail>(`/mapas/viajes/${selected}`)
        .then(({ data }) => {
          if (!ignore) setTracking({ id: selected, position: data.position });
        })
        .catch(() => {}); // se conserva la última posición conocida
    void poll();
    const timer = window.setInterval(poll, 15000);
    return () => {
      ignore = true;
      window.clearInterval(timer);
    };
  }, [selected]);

  const position = tracking && tracking.id === selected ? tracking.position : null;
  const carPosition = useMemo(
    () => (position ? { lat: position.latitude, lng: position.longitude } : null),
    [position]
  );

  useEffect(() => {
    let ignore = false;
    collectPages<TripRow>(async page => {
      const { data } = await api.get('/mapas/viajes', { params: { per_page: 100, page } });
      return Array.isArray(data) ? { data, last_page: 1 } : data;
    }).then(rows => { if (!ignore) setTrips(rows); })
      .catch(() => {
        if (!ignore) setError('No se pudieron cargar los viajes para el mapa.');
      })
      .finally(() => {
        if (!ignore) setLoadingTrips(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  const loadMap = async (id: number) => {
    const version = ++detailVersion.current;
    setDetail(null);
    setMarkers([]);
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<TripDetail>(`/mapas/viajes/${id}`);
      if (version !== detailVersion.current) return;

      const next: MapMarker[] = [];
      if (data.origin) {
        const g = await geocodePlace(data.origin).catch(() => null); // geocoder down: skip the pin, not the trip
        if (g)
          next.push({ ...g, kind: 'origin', label: `Origen: ${data.origin}` });
      }
      (data.stops || []).forEach((s) => {
        const latitude = Number(s.latitude);
        const longitude = Number(s.longitude);
        if (isLikelyEcuadorCoordinate(latitude, longitude)) {
          next.push({
            lat: latitude,
            lng: longitude,
            kind: 'stop',
            sequence: s.sequence,
            label: s.arrival_time
              ? `Parada ${s.sequence}: ${s.location || 'Coordenadas GPS'} (${formatDateTimeReadable(s.arrival_time)})`
              : `Parada ${s.sequence}: ${s.location || 'Coordenadas GPS'}`,
          });
        }
      });
      if (data.destination) {
        const g = await geocodePlace(data.destination).catch(() => null); // geocoder down: skip the pin, not the trip
        if (g)
          next.push({
            ...g,
            kind: 'destination',
            label: `Destino: ${data.destination}`,
          });
      }
      if (version !== detailVersion.current) return;
      setDetail(data);
      setMarkers(next);
    } catch {
      if (version === detailVersion.current) setError('No se pudo cargar el detalle del viaje.');
    } finally {
      if (version === detailVersion.current) setLoading(false);
    }
  };

  const legend = useMemo(
    () => [
      { c: '#0b5fff', t: 'Origen' },
      { c: '#1d518f', t: 'Paradas GPS' },
      { c: '#c5a059', t: 'Destino' },
      { c: '#2e7d32', t: 'Vehículo en vivo' },
    ],
    []
  );

  const geoCount = trips.filter((t) => t.has_geo).length;
  const enRutaCount = trips.filter((t) => t.trip_status === 'en_ruta').length;
  const stopsCount = markers.filter((m) => m.kind === 'stop').length;

  return (
    <section className="module-page map-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        as="h1"
        title="Mapa Operativo de Rutas y Paradas GPS"
        description="Visualización satelital y cartográfica de rutas institucionales. Consulte puntos de origen, destino y paradas con coordenadas georreferenciadas registradas en ruta por los conductores."
        metricValue={String(trips.length)}
        metricLabel="HOJAS DE RUTA REGISTRADAS"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          label="Con Georreferencia"
          value={geoCount}
          tone="ok"
          icon={<MapPin size={18} />}
          hint="Con coordenadas registradas"
        />
        <StatCard
          label="En Circulación"
          value={enRutaCount}
          tone={enRutaCount > 0 ? 'warn' : 'neutral'}
          icon={<Navigation size={18} />}
          hint={enRutaCount > 0 ? 'Unidades en vía activa' : 'Sin viajes en curso'}
        />
        <StatCard
          label="Paradas Detectadas"
          value={stopsCount}
          tone="neutral"
          icon={<Compass size={18} />}
          hint={selected ? `Hoja de ruta #${selected}` : 'Seleccione una ruta'}
        />
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2" role="alert">
          <AlertCircle size={16} className="text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="map-layout">
        <aside className="module-panel map-sidebar">
          <label className="form-label" htmlFor="trip">
            Seleccionar Hoja de Ruta
          </label>
          <SearchableSelect
            id="trip"
            value={selected}
            disabled={loadingTrips}
            placeholder={loadingTrips ? 'Cargando viajes…' : 'Seleccione una hoja de ruta…'}
            clearable
            onChange={(next) => {
              detailVersion.current++;
              setDetail(null);
              setMarkers([]);
              setLoading(false);
              setSelected(next);
              if (next) void loadMap(next);
            }}
            filters={[
              { key: 'destino', label: 'Destino', options: destinationOptions, value: destinationFilter, onChange: setDestinationFilter },
            ]}
            options={enRutaTrips.map((t) => ({
              value: t.id,
              label: `#${t.id} · ${t.origin} → ${t.destination} · ${labelOf(TRIP_STATUS_LABEL, t.trip_status)}`,
              filterValues: { estado: t.trip_status, destino: t.destination },
            }))}
          />
          {!loadingTrips && enRutaTrips.length === 0 && (
            <p className="ops-muted text-xs mt-2" role="status">
              No hay viajes en ruta en este momento.
            </p>
          )}

          {detail && (
            <div className="map-meta mt-4 space-y-1 text-xs ">
              <p className="m-0">
                <strong className="text-slate-700">Conductor:</strong> {detail.driver?.first_name}{' '}
                {detail.driver?.last_name}
              </p>
              <p className="m-0">
                <strong className="text-slate-700">Vehículo:</strong> {detail.vehicle?.plate}
              </p>
              <p className="m-0">
                <strong className="text-slate-700">Paradas:</strong> {(detail.stops || []).length}
              </p>
              <p className="m-0">
                <strong className="text-slate-700">Estado:</strong>{' '}
                {labelOf(TRIP_STATUS_LABEL, detail.trip_status || '')}
              </p>
              {detail.destination_address && (
                <p className="m-0">
                  <strong className="text-slate-700">Dirección destino:</strong> {detail.destination_address}
                </p>
              )}
            </div>
          )}

          {selected && tracking?.id === selected && (
            <p className="ops-muted text-xs mt-3" role="status">
              {!position
                ? 'El vehículo aún no ha reportado su ubicación.'
                : position.age_seconds < 60
                  ? 'Ubicación actualizada hace menos de 1 min.'
                  : `Última ubicación conocida: hace ${Math.floor(position.age_seconds / 60)} min.`}
            </p>
          )}

          <ul className="map-legend mt-4" aria-label="Leyenda">
            {legend.map((l) => (
              <li key={l.t} className="flex items-center gap-2 text-xs ">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: l.c }} />
                <span>{l.t}</span>
              </li>
            ))}
          </ul>
          {loading && (
            <div className="map-sidebar-loading flex items-center gap-2 text-xs text-slate-500 mt-3" role="status">
              <span className="spinner w-4 h-4" />
              <span>Armando mapa…</span>
            </div>
          )}
        </aside>

        <div className="module-panel map-stage">
          <RouteMapView markers={markers} livePosition={carPosition} height={520} />
          {loading && (
            <div className="map-loading" role="status">
              <span className="spinner w-7 h-7" />
              <span className="text-xs ">Localizando origen y paradas…</span>
            </div>
          )}
          {markers.length === 0 && !loading && (
            <p className="map-empty text-xs ">
              Seleccione un viaje en el menú lateral para ver la ruta en el mapa satelital.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
