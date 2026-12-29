import type { PositionSample } from './positionPublisher';

type StopInput = {
  location: string;
  odometer_km?: number;
  notes?: string;
  latitude?: number;
  longitude?: number;
};
type StopPreparation = { ok: true; data: StopInput } | { ok: false; message: string; field?: string };

/** A GPS shortcut needs a fresh position; manual stops need an identifiable place. */
export function prepareStop(options: {
  mode: 'manual' | 'gps';
  inProgress: boolean;
  name: string;
  odometer: string;
  note: string;
  sample: PositionSample | null;
  now: number;
}): StopPreparation {
  if (!options.inProgress) return { ok: false, message: 'Solo puede registrar paradas mientras el viaje está en ruta.' };
  const sample = options.sample;
  const validPosition = sample && Number.isFinite(sample.lat) && Math.abs(sample.lat) <= 90
    && Number.isFinite(sample.lng) && Math.abs(sample.lng) <= 180
    && Number.isFinite(sample.capturedAt) && options.now >= sample.capturedAt
    && options.now - sample.capturedAt <= 60000;
  if (options.mode === 'gps' && !validPosition) {
    return { ok: false, message: 'Se necesita una ubicación GPS reciente para registrar una parada aquí. Puede completar el formulario para registrar una parada sin coordenadas.' };
  }
  if (options.mode === 'manual' && !options.name.trim()) {
    return { ok: false, message: 'Indique el lugar de la parada antes de guardar.', field: 'guide-stop-name' };
  }
  const mileage = options.odometer.trim();
  if (options.mode === 'manual' && !mileage) {
    return { ok: false, message: 'Indique la lectura del odómetro antes de guardar la parada.', field: 'guide-odometer' };
  }
  if (mileage && (!Number.isSafeInteger(Number(mileage)) || Number(mileage) < 0)) {
    return { ok: false, message: 'El odómetro debe ser un número entero de kilómetros, igual o mayor que cero.', field: 'guide-odometer' };
  }
  const data: StopInput = {
    location: options.name.trim() || `Parada GPS ${sample!.lat.toFixed(5)}, ${sample!.lng.toFixed(5)}`,
    ...(mileage ? { odometer_km: Number(mileage) } : {}),
    ...(options.note.trim() ? { notes: options.note.trim() } : {}),
    ...(validPosition ? { latitude: sample.lat, longitude: sample.lng } : {}),
  };
  return { ok: true, data };
}
