export type PositionSample = { lat: number; lng: number; capturedAt: number };
export type PublicationState = { kind: 'waiting' | 'sending' | 'sent' | 'error' | 'blocked'; message: string; confirmedAt?: number };
type Scheduler = { set: (callback: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

/** Publica muestras recientes, sin solicitudes simultáneas y con cancelación explícita. */
export function createPositionPublisher(options: {
  read: () => PositionSample | null;
  send: (sample: PositionSample, signal: AbortSignal) => Promise<unknown>;
  onState: (state: PublicationState) => void;
  now?: () => number;
  scheduler?: Scheduler;
  interval?: number;
}) {
  const now = options.now ?? Date.now;
  const scheduler = options.scheduler ?? {
    set: (callback: () => void, ms: number) => setTimeout(callback, ms),
    clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
  let timer: unknown;
  let stopped = false;
  let pending = false;
  let blocked = false;
  let controller: AbortController | undefined;
  const later = () => { if (!stopped && !blocked) timer = scheduler.set(() => { void publish(); }, options.interval ?? 20000); };
  const publish = async () => {
    if (stopped || pending || blocked) return;
    if (timer !== undefined) scheduler.clear(timer);
    timer = undefined;
    const sample = options.read();
    if (!sample || now() - sample.capturedAt > 60000 || !Number.isFinite(sample.lat) || !Number.isFinite(sample.lng)) {
      options.onState({ kind: 'waiting', message: 'Esperando una ubicación reciente. No se está enviando una posición antigua.' });
      later();
      return;
    }
    pending = true;
    controller = new AbortController();
    options.onState({ kind: 'sending', message: 'Enviando ubicación a Secretaría…' });
    try {
      await options.send(sample, controller.signal);
      if (!stopped) options.onState({ kind: 'sent', message: 'Ubicación recibida por el sistema.', confirmedAt: now() });
    } catch (error) {
      if (!stopped) {
        const status = (error as { response?: { status?: number } })?.response?.status;
        blocked = [401, 403, 404, 422].includes(status ?? 0);
        options.onState({ kind: blocked ? 'blocked' : 'error', message: blocked
          ? 'El sistema ya no admite ubicaciones para este viaje. Actualice el listado y revise su estado antes de volver a compartir.'
          : 'No se pudo enviar la ubicación. Secretaría conserva la última recibida; se reintentará en 20 segundos.' });
      }
    } finally {
      pending = false;
      later();
    }
  };
  void publish();
  return {
    retry: () => { void publish(); },
    stop: () => {
      stopped = true;
      if (timer !== undefined) scheduler.clear(timer);
      controller?.abort();
    },
  };
}
