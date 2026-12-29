import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import { useCallback, useEffect, useState } from 'react';
import { Search, Car, Wrench, AlertTriangle } from 'lucide-react';
import Input from '@/components/Input';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { modulesApi, type ConsumptionCategory } from '../../shared/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import {
  DOCUMENT_STATUS_META,
  EMPTY_VEHICLE_DOCUMENTS,
  VEHICLE_DOCUMENT_TYPES,
  getDocumentStatus,
  getVehicleDocument,
  type VehicleDocumentDraft,
  type VehicleDocumentType,
  type VehicleDocument,
} from '../vehicleDocuments';
import { formatDateReadable } from '@/lib/datetime';
import Skeleton from '@/components/Skeleton';
import { FUEL_TYPE_LABEL, labelOf } from '@/lib/labels';

interface VehicleRecord {
  id: number;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color?: string;
  fuel_type?: string;
  seats?: number | null;
  consumption_category_id?: number | null;
  consumption_category?: string | null;
  km_per_gallon: number;
  gallons_per_100km: number;
  cost_per_100km: number | null;
  current_mileage?: number;
  next_oil_change_mileage?: number;
  operational_status: string;
  registration_number?: string;
  documents?: Record<string, VehicleDocument>;
}

const empty = {
  plate: '',
  brand: '',
  model: '',
  year: new Date().getFullYear(),
  color: 'Blanco',
  fuel_type: 'diesel',
  current_mileage: 0,
  next_oil_change_mileage: 5000,
  operational_status: 'disponible',
  registration_number: '',
  seats: null as number | null,
  consumption_category_id: null as number | null,
};

export default function FleetVehiclesPage() {
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [documents, setDocuments] = useState(EMPTY_VEHICLE_DOCUMENTS);
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingDeactivate, setPendingDeactivate] = useState<VehicleRecord | null>(null);

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<ConsumptionCategory[]>([]);

  useEffect(() => {
    let ignore = false;
    modulesApi
      .consumptionCategories()
      .then(({ data }) => {
        if (!ignore) setCategories(data);
      })
      .catch(() => {
        if (!ignore) setError('No se pudieron cargar las categorías de consumo.');
      });
    return () => {
      ignore = true;
    };
  }, []);

  const load = async () => {
    const { data } = await modulesApi.vehicles();
    setVehicles(data || []);
  };

  useEffect(() => {
    let ignore = false;
    modulesApi
      .vehicles()
      .then(({ data }) => {
        if (!ignore) {
          setVehicles(data || []);
        }
      })
      .catch(() => {
        if (!ignore) {
          setError('No se pudieron cargar vehículos.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  const reset = () => {
    setForm(empty);
    setDocuments(EMPTY_VEHICLE_DOCUMENTS);
    setEditingId(null);
  };

  const closeForm = useCallback(() => {
    setForm(empty);
    setDocuments(EMPTY_VEHICLE_DOCUMENTS);
    setEditingId(null);
    setIsFormOpen(false);
  }, []);

  const openCreate = () => {
    reset();
    setIsFormOpen(true);
  };

  const startEdit = (v: VehicleRecord) => {
    setEditingId(v.id);
    setIsFormOpen(true);
    setMsg(null);
    setError(null);
    setForm({
      plate: v.plate ?? '',
      brand: v.brand ?? '',
      model: v.model ?? '',
      year: Number(v.year ?? new Date().getFullYear()),
      color: v.color ?? 'Blanco',
      fuel_type: v.fuel_type ?? 'diesel',
      current_mileage: Number(v.current_mileage ?? 0),
      next_oil_change_mileage: Number(v.next_oil_change_mileage ?? 5000),
      operational_status: v.operational_status ?? 'disponible',
      registration_number: v.registration_number ?? '',
      seats: v.seats ?? null,
      consumption_category_id: v.consumption_category_id ?? null,
    });
    setDocuments(
      Object.fromEntries(
        VEHICLE_DOCUMENT_TYPES.map(({ type }) => {
          const document = getVehicleDocument(v, type);
          return [
            type,
            {
              issue_date: document?.issue_date ?? '',
              expiration_date: document?.expiration_date ?? '',
            },
          ];
        })
      ) as Record<VehicleDocumentType, VehicleDocumentDraft>
    );
  };

  const updateDocument = (
    type: VehicleDocumentType,
    field: keyof VehicleDocumentDraft,
    value: string
  ) => {
    setDocuments((current) => ({
      ...current,
      [type]: { ...current[type], [field]: value },
    }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setError(null);
    // Checked here too: the vehicle is saved before its documents, so a late 422 would leave it half-saved.
    if (Object.values(documents).some((d) => d.issue_date && d.expiration_date && d.expiration_date < d.issue_date)) {
      setError('El vencimiento de un documento no puede ser anterior a su fecha de emisión.');
      return;
    }
    try {
      let vehicleId = editingId;
      if (editingId) {
        const { data } = await modulesApi.updateVehicle(editingId, {
          brand: form.brand,
          model: form.model,
          year: form.year,
          color: form.color,
          fuel_type: form.fuel_type,
          current_mileage: form.current_mileage,
          next_oil_change_mileage: form.next_oil_change_mileage,
          operational_status: form.operational_status,
          registration_number: form.registration_number,
          seats: form.seats,
          consumption_category_id: form.consumption_category_id,
        });
        setMsg(data.message);
      } else {
        const { data } = await modulesApi.createVehicle({
          plate: form.plate,
          brand: form.brand,
          model: form.model,
          year: form.year,
          color: form.color,
          fuel_type: form.fuel_type,
          current_mileage: form.current_mileage,
          next_oil_change_mileage: form.next_oil_change_mileage,
          operational_status: form.operational_status,
          registration_number: form.registration_number,
          seats: form.seats,
          consumption_category_id: form.consumption_category_id,
        });
        setMsg(data.message);
        vehicleId = data.vehicle?.id ?? null;
      }
      if (vehicleId) {
        const { data } = await modulesApi.updateVehicleDocuments(vehicleId, {
          documents,
        });
        setMsg(data.message);
      }
      reset();
      setIsFormOpen(false);
      await load();
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      const firstError = Object.values(er.response?.data?.errors ?? {}).flat()[0];
      setError(firstError || er.response?.data?.message || 'Error al guardar.');
    }
  };

  const toggleStatus = async (v: VehicleRecord) => {
    setMsg(null);
    setError(null);
    const nextStatus = v.operational_status === 'inactivo' ? 'disponible' : 'inactivo';
    try {
      const { data } = await modulesApi.updateVehicle(v.id, {
        operational_status: nextStatus,
      });
      setMsg(data.message);
      await load();
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string } } };
      setError(er.response?.data?.message || 'Error al actualizar.');
    } finally {
      setPendingDeactivate(null);
    }
  };

  const normalizedVehicleSearch = vehicleSearch.trim().toLocaleLowerCase();
  const filteredVehicles = normalizedVehicleSearch
    ? vehicles.filter((v) =>
        [v.plate, v.brand, v.model].some((value) =>
          String(value ?? '').toLocaleLowerCase().includes(normalizedVehicleSearch)
        )
      )
    : vehicles;

  const availableCount = vehicles.filter((v) => v.operational_status === 'disponible').length;
  const maintenanceCount = vehicles.filter((v) => v.operational_status === 'en_taller').length;
  const inactiveCount = vehicles.filter((v) => v.operational_status === 'inactivo').length;

  const filteredVehiclesPage = usePaged(filteredVehicles);

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        as="h1"
        title="Vehículos"
        description="Unidades de la flota, kilometraje y estado operativo."
        metricValue={vehicles.length ? `${Math.round((availableCount / vehicles.length) * 100)}%` : '—'}
        metricLabel="OPERATIVIDAD"
        actionLabel="Registrar Unidad"
        onAction={openCreate}
      />

      {/* Modern Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Unidades"
          value={vehicles.length}
          icon={<Car size={16} />}
          tone="neutral"
        />
        <StatCard
          label="En Taller / Aceite"
          value={maintenanceCount}
          hint="Revisión técnica"
          icon={<Wrench size={16} />}
          tone={maintenanceCount > 0 ? 'warn' : 'neutral'}
        />
        <StatCard
          label="Inactivos"
          value={inactiveCount}
          hint="Fuera de servicio"
          icon={<AlertTriangle size={16} />}
          tone={inactiveCount > 0 ? 'danger' : 'neutral'}
        />
      </div>

      {msg &&<div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingId ? 'Editar vehículo' : 'Registrar nuevo vehículo'}
        size="xl"
        footer={
          <>
            <Button
              variant="secondary"
              type="button"
              fullWidth={false}
              onClick={closeForm}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="vehicle-form"
              fullWidth={false}
            >
              {editingId ? 'Guardar cambios' : 'Registrar vehículo'}
            </Button>
          </>
        }
      >
      <form
        id="vehicle-form"
        onSubmit={(e) => void submit(e)}
      >
        {error && <div className="alert alert-danger mb-4" role="alert">{error}</div>}
        <p className="sgv-dark-form-subtitle mb-4">
          Ingresa las especificaciones mecánicas y vigencia de permisos de la unidad
        </p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            columnGap: 16,
          }}
        >
          <Input
            id="vehicle-plate"
            label="Placa"
            value={form.plate}
            onChange={(e) => setForm({ ...form, plate: e.target.value })}
            disabled={!!editingId}
            required={!editingId}
          />
          <Input
            id="vehicle-registration"
            label="No. matrícula"
            value={form.registration_number}
            onChange={(e) =>
              setForm({ ...form, registration_number: e.target.value })
            }
            required
          />
          <Input
            id="vehicle-brand"
            label="Marca"
            value={form.brand}
            onChange={(e) => setForm({ ...form, brand: e.target.value })}
            required
          />
          <Input
            id="vehicle-model"
            label="Modelo"
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
            required
          />
          <Input
            id="vehicle-year"
            label="Año"
            type="number"
            value={form.year}
            onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
            required
          />
          <Input
            id="vehicle-seats"
            label="Asientos (pasajeros)"
            type="number"
            min={1}
            max={99}
            value={form.seats ?? ''}
            onChange={(e) =>
              setForm({
                ...form,
                seats: e.target.value === '' ? null : Number(e.target.value),
              })
            }
            required
          />
          <Input
            id="vehicle-color"
            label="Color"
            value={form.color}
            onChange={(e) => setForm({ ...form, color: e.target.value })}
          />
          <div className="form-group">
            <label className="form-label" htmlFor="vehicle-fuel">
              Tipo de combustible
            </label>
            <select
              id="vehicle-fuel"
              className="form-select"
              value={form.fuel_type}
              onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}
            >
              <option value="diesel">Diésel</option>
              <option value="extra">Extra</option>
              <option value="super">Súper</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="vehicle-category">
              Categoría de consumo
            </label>
            <select
              id="vehicle-category"
              className="form-select"
              value={form.consumption_category_id ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  consumption_category_id: e.target.value === '' ? null : Number(e.target.value),
                })
              }
            >
              <option value="">Sin categoría (valor general)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.km_per_gallon} km/gal
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="vehicle-status">
              Estado operativo
            </label>
            <select
              id="vehicle-status"
              className="form-select"
              value={form.operational_status}
              onChange={(e) =>
                setForm({ ...form, operational_status: e.target.value })
              }
            >
              <option value="disponible">Disponible</option>
              <option value="en_viaje">En viaje</option>
              <option value="en_taller">En taller</option>
              <option value="inactivo">Inactivo</option>
            </select>
          </div>
          <Input
            id="vehicle-mileage"
            label="Kilometraje actual"
            type="number"
            value={form.current_mileage}
            onChange={(e) =>
              setForm({ ...form, current_mileage: Number(e.target.value) })
            }
            required
          />
          <Input
            id="vehicle-oil"
            label="Próximo cambio de aceite (km)"
            type="number"
            value={form.next_oil_change_mileage}
            onChange={(e) =>
              setForm({
                ...form,
                next_oil_change_mileage: Number(e.target.value),
              })
            }
            required
          />
        </div>
        <div style={{ marginTop: 8 }}>
          <h3 style={{ margin: '8px 0 12px', color: 'var(--color-primary)', fontSize: 15 }}>
            Documentación del vehículo
          </h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: 12,
            }}
          >
            {VEHICLE_DOCUMENT_TYPES.map(({ type, label }) => (
              <fieldset
                key={type}
                style={{
                  minWidth: 0,
                  margin: 0,
                  padding: '12px 12px 0',
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                }}
              >
                <legend style={{ padding: '0 4px', fontWeight: 700, fontSize: 13 }}>
                  {label}
                </legend>
                <Input
                  id={`vehicle-${type}-issue`}
                  label="Fecha de emisión"
                  type="date"
                  value={documents[type].issue_date}
                  onChange={(e) => updateDocument(type, 'issue_date', e.target.value)}
                  containerStyle={{ marginBottom: 12 }}
                />
                <Input
                  id={`vehicle-${type}-expiration`}
                  label="Vence el"
                  type="date"
                  value={documents[type].expiration_date}
                  onChange={(e) =>
                    updateDocument(type, 'expiration_date', e.target.value)
                  }
                  containerStyle={{ marginBottom: 12 }}
                />
              </fieldset>
            ))}
          </div>
        </div>
      </form>
      </Modal>

      <ConfirmModal
        isOpen={pendingDeactivate !== null}
        title="Desactivar vehículo"
        message="¿Desactivar este vehículo? No podrá ser asignado a viajes hasta reactivarlo."
        confirmLabel="Desactivar"
        variant="danger"
        onConfirm={() => {
          if (pendingDeactivate) void toggleStatus(pendingDeactivate);
        }}
        onCancel={() => setPendingDeactivate(null)}
      />

      <div className="sgv-dark-table-card p-6">
        <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Vehículos registrados
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inventario de la flota vehicular y vigencia documental
            </p>
          </div>
        </div>
        <Input
          id="vehicle-search"
          label="Buscar vehículo"
          placeholder="Buscar por placa, marca o modelo"
          value={vehicleSearch}
          onChange={(e) => setVehicleSearch(e.target.value)}
          icon={<Search size={18} aria-hidden="true" />}
          containerStyle={{ marginBottom: 16 }}
        />
        <div className="sgv-dark-table-wrapper">
          <table className="sgv-dark-table">
            <thead>
              <tr>
                <th>Placa</th>
                <th>Unidad</th>
                <th>Consumo</th>
                {VEHICLE_DOCUMENT_TYPES.map(({ type, shortLabel }) => (
                  <th key={type}>{shortLabel}</th>
                ))}
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredVehicles.length > 0 ? (
                filteredVehiclesPage.rows.map((v, idx) => (
                  <tr key={v.id}>
                    <td className="font-bold text-slate-900">{v.plate}</td>
                    <td>
                      <div className="flex items-center gap-3">
                        <div
                          className={`sgv-avatar-squircle ${
                            idx % 3 === 0
                              ? 'is-mint'
                              : idx % 3 === 1
                              ? 'is-lavender'
                              : 'is-amber'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <span className="font-semibold text-slate-900 block">
                            {v.brand} {v.model}
                          </span>
                          <span className="text-xs text-slate-500">
                            Año {v.year} · {v.color}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="min-w-36">
                      <span className="font-semibold text-slate-900 block">
                        {v.consumption_category ?? 'Sin categoría'}
                      </span>
                      <span className="text-xs text-slate-500 block">
                        {labelOf(FUEL_TYPE_LABEL, v.fuel_type ?? '')} · {v.km_per_gallon} km/gal
                      </span>
                      <span className="text-xs text-slate-500 block">
                        {v.gallons_per_100km} gal
                        {v.cost_per_100km !== null && ` · $${v.cost_per_100km.toFixed(2)}`} / 100 km
                      </span>
                    </td>
                    {VEHICLE_DOCUMENT_TYPES.map(({ type }) => {
                      const status = getDocumentStatus(v, type);
                      const meta = DOCUMENT_STATUS_META[status] ?? DOCUMENT_STATUS_META.missing;
                      const document = getVehicleDocument(v, type);
                      const pillTone =
                        status === 'valid'
                          ? 'is-active'
                          : status === 'expiring'
                          ? 'is-warn'
                          : 'is-danger';
                      return (
                        <td key={type}>
                          <span className={`sgv-pill-capsule ${pillTone}`}>
                            {meta.label}
                          </span>
                          {document?.expiration_date && (
                            <small className="block text-[11px] text-slate-500 mt-1">
                              Vence: {formatDateReadable(document.expiration_date)}
                            </small>
                          )}
                        </td>
                      );
                    })}
                    <td className="text-right">
                      <div className="inline-flex gap-2 justify-end">
                        <button
                          className="btn-dark-cancel text-xs cursor-pointer"
                          style={{ padding: '6px 12px' }}
                          onClick={() => startEdit(v)}
                        >
                          Editar
                        </button>
                        <button
                          className={
                            v.operational_status === 'inactivo'
                              ? 'btn-dark-submit text-xs cursor-pointer'
                              : 'btn-dark-cancel text-xs cursor-pointer'
                          }
                          style={{ padding: '6px 12px' }}
                          onClick={() =>
                            v.operational_status === 'inactivo'
                              ? void toggleStatus(v)
                              : setPendingDeactivate(v)
                          }
                        >
                          {v.operational_status === 'inactivo'
                            ? 'Activar'
                            : 'Desactivar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={4 + VEHICLE_DOCUMENT_TYPES.length}
                    className="text-center py-8 text-slate-500 text-sm"
                  >
                    {loading ? (
                      <Skeleton label="Cargando registros…" rows={5} />
                    ) : vehicleSearch.trim()
                      ? 'No se encontraron vehículos con esa búsqueda.'
                      : 'No hay vehículos registrados.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination meta={filteredVehiclesPage.meta} onPageChange={filteredVehiclesPage.setPage} />
      </div>
    </section>
  );
}
