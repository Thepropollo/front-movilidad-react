import { useEffect, useId, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ULEAM_CENTER, fetchRoute, type LatLng, type RouteInstruction } from '../lib/geo';

export type MapMarker = LatLng & {
  kind?: 'origin' | 'destination' | 'stop' | 'live';
  sequence?: number;
};

type Props = {
  markers: MapMarker[];
  routeMarkers?: MapMarker[];
  height?: number | string;
  drawLine?: boolean;
  livePosition?: LatLng | null;
  routeStartPosition?: LatLng | null;
  follow?: boolean;
  /** Maneuvers del plan de ruta; la primera se resalta como la próxima. */
  maneuvers?: RouteInstruction[];
};

const icon = (color: string) =>
  L.divIcon({
    className: 'map-pin',
    html: `<span style="background:${color};width:14px;height:14px;border-radius:50%;display:block;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25)"></span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

const liveIcon = () =>
  L.divIcon({
    className: 'map-pin map-pin-live',
    html: '<span></span>',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

const TURN_ROTATION: Record<string, number> = {
  left: -90,
  right: 90,
  'slight left': -45,
  'slight right': 45,
  'sharp left': -135,
  'sharp right': 135,
  uturn: 180,
};

const maneuverIcon = (step: RouteInstruction, next: boolean) => {
  const size = next ? 46 : 28;
  const arrive = step.type === 'arrive';
  const rotation = TURN_ROTATION[step.modifier ?? ''] ?? 0;
  const shape = arrive
    ? '<rect x="5" y="5" width="14" height="14"/>'
    : '<path d="M12 3 L20 14 H4 Z"/>';
  return L.divIcon({
    className: 'map-pin',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:${next ? '#ffd166' : '#fff'};border:${next ? 3 : 2}px solid #0b1f33;box-shadow:0 1px 4px rgba(0,0,0,.4)"><svg width="${Math.round(size * 0.6)}" height="${Math.round(size * 0.6)}" viewBox="0 0 24 24" style="transform:rotate(${rotation}deg)"><g fill="#0b1f33">${shape}</g></svg></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

const COLORS: Record<string, string> = {
  origin: '#0b5fff',
  destination: '#c5a059',
  stop: '#1d518f',
  live: '#2e7d32',
};

export default function RouteMapView({
  markers,
  routeMarkers = markers,
  height = 420,
  drawLine = true,
  livePosition = null,
  routeStartPosition = null,
  follow = false,
  maneuvers,
}: Props) {
  const id = useId().replace(/:/g, '');
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const maneuverLayerRef = useRef<L.LayerGroup | null>(null);
  const liveMarkerRef = useRef<L.Marker | null>(null);
  const hasLivePositionRef = useRef(false);
  const [routing, setRouting] = useState(false);
  const [routeFallback, setRouteFallback] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);

  // Crear el mapa una sola vez.
  useEffect(() => {
    const el = document.getElementById(`map-${id}`);
    if (!el) return;

    const map = L.map(el, {
      zoomControl: true,
      attributionControl: true,
    }).setView([ULEAM_CENTER.lat, ULEAM_CENTER.lng], 11);
    mapRef.current = map;

    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    });
    tiles.on('tileerror', () => setTilesFailed(true));
    tiles.on('tileload', () => setTilesFailed(false));
    tiles.addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    maneuverLayerRef.current = L.layerGroup().addTo(map);

    const resizeTimer = window.setTimeout(() => {
      if (mapRef.current === map) map.invalidateSize();
    }, 80);
    const recalc = () => {
      if (mapRef.current === map) map.invalidateSize();
    };
    window.addEventListener('resize', recalc);

    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', recalc);
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      maneuverLayerRef.current = null;
      liveMarkerRef.current = null;
    };
  }, [id]);

  // Flechas de maniobra sobre la ruta; la primera es la próxima.
  useEffect(() => {
    const layer = maneuverLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    maneuvers?.forEach((step, index) => {
      if (!Number.isFinite(step.location.lat) || !Number.isFinite(step.location.lng)) return;
      L.marker([step.location.lat, step.location.lng], {
        icon: maneuverIcon(step, index === 0),
        interactive: false,
        zIndexOffset: index === 0 ? 1000 : 0,
      }).addTo(layer);
    });
  }, [maneuvers]);

  // Marcadores de la ruta (origen, paradas, destino) + línea de carretera.
  useEffect(() => {
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !routeLayer) return;

    let cancelled = false;
    routeLayer.clearLayers();
    setRouteFallback(false);

    const routePoints = routeStartPosition
      ? [routeStartPosition, ...routeMarkers.filter((m) => m.kind !== 'origin')]
      : routeMarkers;
    const points: L.LatLngExpression[] = routePoints.flatMap((m) =>
      Number.isFinite(m.lat) && Number.isFinite(m.lng) ? [[m.lat, m.lng]] : []
    );
    markers.forEach((m) => {
      if (Number.isFinite(m.lat) && Number.isFinite(m.lng)) {
        const ll: L.LatLngExpression = [m.lat, m.lng];
        const title = m.label || m.kind || 'Punto';
        const marker = L.marker(ll, {
          icon: icon(COLORS[m.kind || 'stop'] || COLORS.stop),
          title: String(title),
          alt: String(title),
        }).addTo(routeLayer);
        marker.getElement()?.setAttribute('aria-label', String(title));
        // Labels are user-typed stop names: build the popup with text nodes, never as HTML.
        const popup = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = String(title);
        popup.append(strong);
        if (m.sequence) popup.append(document.createElement('br'), `Parada #${m.sequence}`);
        marker.bindPopup(popup);
      }
    });

    // Línea recta provisional (si falla el enrutamiento se mantiene).
    let fallbackLine: L.Polyline | null = null;
    if (drawLine && points.length >= 2) {
      fallbackLine = L.polyline(points, {
        color: '#1d518f',
        weight: 4,
        opacity: 0.85,
        dashArray: '8 8',
      }).addTo(routeLayer);
    }

    if (points.length === 1) {
      map.setView(points[0], 13);
    } else if (routeStartPosition) {
      // En navegación activa se prioriza el tramo cercano al conductor,
      // no la vista completa entre ciudades.
      map.setView(
        [routeStartPosition.lat, routeStartPosition.lng],
        Math.max(map.getZoom(), 17),
        { animate: false }
      );
    } else if (points.length > 1 && !routeStartPosition && !hasLivePositionRef.current) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], animate: false });
    }

    if (drawLine && points.length >= 2) {
      void Promise.resolve().then(() => {
        if (!cancelled) setRouting(true);
      });
      void fetchRoute(routePoints)
        .then((route) => {
          if (cancelled || mapRef.current !== map) return;
          if (!route?.length) {
            setRouteFallback(true);
            return;
          }
          fallbackLine?.remove();
          const routeLatLngs = route.map(
            (p) => [p.lat, p.lng] as L.LatLngExpression
          );
          L.polyline(routeLatLngs, {
            color: '#1d518f',
            weight: 5,
            opacity: 0.9,
          }).addTo(routeLayer);
          if (!routeStartPosition && !hasLivePositionRef.current) {
            map.fitBounds(L.latLngBounds(routeLatLngs), { padding: [36, 36], animate: false });
          }
        })
        .catch(() => {
          if (!cancelled) setRouteFallback(true);
        })
        .finally(() => {
          if (!cancelled) setRouting(false);
        });
    } else {
      void Promise.resolve().then(() => {
        if (!cancelled) setRouting(false);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [drawLine, markers, routeMarkers, routeStartPosition]);

  // Marcador de posición en vivo + modo "seguir".
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (
      livePosition &&
      Number.isFinite(livePosition.lat) &&
      Number.isFinite(livePosition.lng)
    ) {
      hasLivePositionRef.current = true;
      const ll: L.LatLngExpression = [livePosition.lat, livePosition.lng];
      if (!liveMarkerRef.current) {
        liveMarkerRef.current = L.marker(ll, { icon: liveIcon(), title: 'Su ubicación GPS', alt: 'Su ubicación GPS' }).addTo(map);
        liveMarkerRef.current.getElement()?.setAttribute('aria-label', 'Su ubicación GPS');
      } else {
        liveMarkerRef.current.setLatLng(ll);
      }

      if (follow) {
        map.setView(ll, Math.max(map.getZoom(), 17), { animate: true });
      }
    } else {
      hasLivePositionRef.current = false;
      liveMarkerRef.current?.remove();
      liveMarkerRef.current = null;
    }
  }, [livePosition, follow]);

  return (
    <div className="route-map-wrap" style={{ height, position: 'relative' }}>
      <div
        id={`map-${id}`}
        className="route-map-canvas"
        style={{ height: '100%', width: '100%' }}
      />
      {routing && (
        <div className="map-loading" role="status">
          <span className="spinner" style={{ width: 28, height: 28 }} />
          <span>Calculando ruta…</span>
        </div>
      )}
      {tilesFailed && (
        <div className="map-loading map-loading-note" role="status">
          Mapa base no disponible: revise su conexión. Se muestran las paradas y la ruta.
        </div>
      )}
      {!routing && routeFallback && (
        <div className="map-loading map-loading-note">
          Ruta aproximada (línea recta); no fue posible enrutar por carretera.
        </div>
      )}
    </div>
  );
}
