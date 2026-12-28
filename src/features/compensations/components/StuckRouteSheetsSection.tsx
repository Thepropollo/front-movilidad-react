import React, { useEffect, useId, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import {
  closeStuckRouteSheet,
  fetchTeacherPendingLiquidations,
  type RouteSheetSummary,
} from '../../workshop/api/postTrip';

const MIN_MOTIVO = 10;

/** Extrae el primer mensaje de error de una respuesta 422 de Laravel o de un error genérico. */
const backendError = (err: unknown, fallback: string): string => {
  const data = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })
    .response?.data;
  const first = data?.errors ? Object.values(data.errors)[0]?.[0] : undefined;
  return first || data?.message || fallback;
};

const StuckRouteSheetsSection: React.FC = () => {
  const [sheets, setSheets] = useState<RouteSheetSummary[]>([]);
  const [target, setTarget] = useState<RouteSheetSummary | null>(null);
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const motivoId = useId();

  const load = async () => {
    try {
      setSheets(await fetchTeacherPendingLiquidations());
    } catch (err: unknown) {
      setError(backendError(err, 'No se pudieron cargar las hojas atascadas.'));
    }
  };

  useEffect(() => {
    let ignore = false;
    fetchTeacherPendingLiquidations()
      .then((data) => {
        if (!ignore) setSheets(data);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(backendError(err, 'No se pudieron cargar las hojas atascadas.'));
      });
    return () => {
      ignore = true;
    };
  }, []);

  const closeModal = () => {
    if (saving) return;
    setTarget(null);
    setMotivo('');
    setError(null);
  };

  const handleClose = async () => {
    if (!target) return;
    if (motivo.trim().length < MIN_MOTIVO) {
      setError(`El motivo debe tener al menos ${MIN_MOTIVO} caracteres.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await closeStuckRouteSheet(target.id, motivo.trim());
      setSuccess(`Hoja #${target.id} cerrada sin evaluación. Vehículo y conductor liberados si no tienen otra hoja activa.`);
      setTarget(null);
      setMotivo('');
      await load();
    } catch (err: unknown) {
      setError(backendError(err, 'No se pudo cerrar la hoja.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass-panel p-6 bg-white/50 mb-6">
      <h2 className="section-title flex items-center gap-2 mb-2">
        <AlertTriangle size={18} className="text-primary-brand" />
        Viajes pendientes de evaluación o liquidación
      </h2>
      <p className="text-muted text-xs mb-4">
        Viajes con llegada registrada que aún no tienen evaluación ni liquidación. No bloquean al vehículo ni al conductor.
      </p>

      {success && <p className="text-success-text text-sm mb-3" role="status">{success}</p>}
      {error && !target && (
        <p className="text-danger-text text-sm mb-3" role="alert">{error}</p>
      )}

      {sheets.length === 0 ? (
        <p className="text-muted text-sm">No hay viajes pendientes.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sheets.map((s) => (
            <li key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-gray-150 bg-white">
              <div className="text-sm">
                <p className="font-bold text-primary">Hoja #{s.id} · {s.request.destination}</p>
                <p className="text-muted text-xs">
                  Chofer: {s.driver.user.first_name} {s.driver.user.last_name} · Vehículo: {s.vehicle.plate}
                </p>
              </div>
              <Button
                type="button"
                variant="danger"
                fullWidth={false}
                onClick={() => {
                  setError(null);
                  setSuccess(null);
                  setTarget(s);
                }}
              >
                Cerrar sin evaluación
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={target !== null}
        onClose={closeModal}
        title={`Cerrar hoja #${target?.id ?? ''} sin evaluación`}
        size="sm"
        footer={
          <>
            <Button type="button" variant="mono-cancel" fullWidth={false} onClick={closeModal} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" variant="danger" fullWidth={false} onClick={() => void handleClose()} isLoading={saving}>
              Cerrar hoja
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-slate-600">
            Se marcará el viaje como finalizado sin evaluación. El motivo quedará registrado en la auditoría.
          </p>
          <label htmlFor={motivoId} className="form-label">
            Motivo (obligatorio, mínimo {MIN_MOTIVO} caracteres)
          </label>
          <textarea
            id={motivoId}
            className="form-input"
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
          {error && <p className="text-danger-text text-sm" role="alert">{error}</p>}
        </div>
      </Modal>
    </div>
  );
};

export default StuckRouteSheetsSection;
