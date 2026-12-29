import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import { stockStatus } from '../stock';
import React, { useState, useEffect } from 'react';
import {
  Wrench,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Search,
  Calendar,
  User,
  Settings,
} from 'lucide-react';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { StatCard } from '@/components/Cards';
import {
  fetchWorkshopData,
  fetchSupplies,
  fetchMechanicsList,
  fetchOilChangeDueVehicles,
  createWorkOrder,
  closeWorkOrder,
  type IssueLog,
  type WorkOrder,
  type SupplyItem,
  type OilChangeDueVehicle,
} from '../api/workshop';
import { revealOnMount } from '@/lib/reveal';
import SearchableSelect from '@/components/SearchableSelect';
import { formatDateReadable } from '@/lib/datetime';
import Skeleton from '@/components/Skeleton';
import { ISSUE_STATUS_LABEL, MAINTENANCE_TYPE_LABEL, labelOf } from '@/lib/labels';

const WorkshopPanelPage: React.FC = () => {
  const [issues, setIssues] = useState<IssueLog[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [oilDueVehicles, setOilDueVehicles] = useState<OilChangeDueVehicle[]>([]);
  const [mechanics, setMechanics] = useState<
    Array<{ id: number; first_name: string; last_name: string }>
  >([]);

  // UI states
  const [loading, setLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);
  const [pendingRemoveId, setPendingRemoveId] = useState<number | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals state
  const [isOrderModalOpen, setIsOrderModalOpen] = useState<boolean>(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState<boolean>(false);
  const [workPerformed, setWorkPerformed] = useState('');

  // Selected items
  const [selectedIssue, setSelectedIssue] = useState<IssueLog | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);

  // Create Order Form states
  const [maintenanceType, setMaintenanceType] = useState<
    'preventivo' | 'correctivo' | 'cambio_aceite'
  >('correctivo');
  const [mechanicId, setMechanicId] = useState<string>('');
  const [workDetails, setWorkDetails] = useState<string>('');
  const [orderSubmitting, setOrderSubmitting] = useState<boolean>(false);

  // Close Order Form states
  const [suppliesSearch, setSuppliesSearch] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SupplyItem[]>([]);
  const [selectedSupplies, setSelectedSupplies] = useState<
    Array<{ supply: SupplyItem; quantity: number }>
  >([]);
  const [closeSubmitting, setCloseSubmitting] = useState<boolean>(false);

  // Oil change (sin novedad previa) form states
  const [oilVehicle, setOilVehicle] = useState<WorkOrder['vehicle'] | null>(null);
  const [oilMechanicId, setOilMechanicId] = useState<string>('');
  const [oilWorkDetails, setOilWorkDetails] = useState<string>('');
  const [oilSubmitting, setOilSubmitting] = useState<boolean>(false);
  const [oilError, setOilError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [workshopData, mechanicsData, oilDueData] = await Promise.all([
        fetchWorkshopData(),
        fetchMechanicsList(),
        fetchOilChangeDueVehicles(),
      ]);
      setIssues(workshopData.issues);
      setWorkOrders(workshopData.work_orders);
      setMechanics(mechanicsData);
      setOilDueVehicles(oilDueData);
      setLoadFailed(false);
    } catch (err: unknown) {
      console.error(err);
      setLoadFailed(true);
      setErrorMsg('Error al conectar con el taller. Por favor, recarga.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([fetchWorkshopData(), fetchMechanicsList(), fetchOilChangeDueVehicles()])
      .then(([workshopData, mechanicsData, oilDueData]) => {
        if (!ignore) {
          setIssues(workshopData.issues);
          setWorkOrders(workshopData.work_orders);
          setMechanics(mechanicsData);
          setOilDueVehicles(oilDueData);
          setLoadFailed(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setLoadFailed(true);
          console.error(err);
          setErrorMsg('Error al conectar con el taller. Por favor, recarga.');
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Search supplies autocomplete
  useEffect(() => {
    const delayDebounce = setTimeout(async () => {
      if (suppliesSearch.trim().length >= 2) {
        try {
          const results = await fetchSupplies(suppliesSearch);
          setSearchResults(results);
        } catch (err) {
          console.error(err);
        }
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [suppliesSearch]);

  const handleOpenOrderModal = (issue: IssueLog) => {
    setSelectedIssue(issue);
    setMaintenanceType('correctivo');
    setWorkDetails(issue.description);
    setMechanicId(mechanics[0]?.id.toString() || '');
    setIsOrderModalOpen(true);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleOpenCloseModal = (order: WorkOrder) => {
    setSelectedOrder(order);
    setWorkPerformed('');
    setSelectedSupplies([]);
    setSuppliesSearch('');
    setSearchResults([]);
    setIsCloseModalOpen(true);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssue || !mechanicId) return;

    setOrderSubmitting(true);
    setErrorMsg(null);

    try {
      await createWorkOrder({
        issue_log_id: selectedIssue.id,
        vehicle_id: selectedIssue.vehicle_id,
        responsible_mechanic_id: Number(mechanicId),
        maintenance_type: maintenanceType,
        work_details: workDetails,
      });

      setSuccessMsg('Orden de trabajo iniciada. La novedad pasó a revisión.');
      setIsOrderModalOpen(false);

      // Reload lists
      await loadData();
    } catch (err: unknown) {
      console.error(err);
      const er = err as { response?: { data?: { message?: string } } };
      setErrorMsg(
        er.response?.data?.message || 'Error al iniciar la orden de trabajo.'
      );
    } finally {
      setOrderSubmitting(false);
    }
  };

  const handleOpenOilModal = (vehicle: WorkOrder['vehicle']) => {
    setOilVehicle(vehicle);
    setOilMechanicId(mechanics[0]?.id.toString() || '');
    setOilWorkDetails('Cambio de aceite preventivo');
    setOilError(null);
  };

  const handleCreateOilOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oilVehicle || !oilMechanicId) return;

    setOilSubmitting(true);
    setOilError(null);

    try {
      await createWorkOrder({
        issue_log_id: null,
        vehicle_id: oilVehicle.id,
        responsible_mechanic_id: Number(oilMechanicId),
        maintenance_type: 'cambio_aceite',
        work_details: oilWorkDetails,
      });

      setSuccessMsg(`Cambio de aceite programado para ${oilVehicle.plate}.`);
      setOilVehicle(null);
      await loadData();
    } catch (err: unknown) {
      console.error(err);
      const er = err as { response?: { data?: { message?: string } } };
      setOilError(
        er.response?.data?.message || 'Error al programar el cambio de aceite.'
      );
    } finally {
      setOilSubmitting(false);
    }
  };

  const handleAddSupply = (supply: SupplyItem) => {
    // Check if already added
    if (selectedSupplies.some((item) => item.supply.id === supply.id)) {
      return;
    }
    setSelectedSupplies((prev) => [...prev, { supply, quantity: 1 }]);
    setSuppliesSearch('');
    setSearchResults([]);
  };

  const handleRemoveSupply = (id: number) => {
    setSelectedSupplies((prev) => prev.filter((item) => item.supply.id !== id));
  };

  const handleQtyChange = (id: number, val: number) => {
    setSelectedSupplies((prev) =>
      prev.map((item) =>
        item.supply.id === id ? { ...item, quantity: Math.max(1, val) } : item
      )
    );
  };

  const handleCloseOrder = async () => {
    if (!selectedOrder) return;

    if (workPerformed.trim().length < 10) {
      setErrorMsg('Describa el trabajo realizado (al menos 10 caracteres) antes de cerrar la orden.');
      return;
    }

    // Validate quantities are not exceeding stock
    for (const item of selectedSupplies) {
      if (item.quantity > item.supply.current_stock) {
        setErrorMsg(
          `Cantidad solicitada para ${item.supply.supply_name} supera el stock disponible (${item.supply.current_stock}).`
        );
        return;
      }
    }

    setCloseSubmitting(true);
    setErrorMsg(null);

    try {
      const suppliesPayload = selectedSupplies.map((item) => ({
        id: item.supply.id,
        quantity: item.quantity,
      }));

      await closeWorkOrder(selectedOrder.id, suppliesPayload, workPerformed.trim());

      setSuccessMsg(
        'Unidad reparada con éxito. Vehículo liberado para circulación.'
      );
      setIsCloseModalOpen(false);

      // Reload lists
      await loadData();
    } catch (err: unknown) {
      console.error(err);
      const er = err as { response?: { data?: { message?: string } } };
      setErrorMsg(
        er.response?.data?.message || 'Error al cerrar la orden de trabajo.'
      );
    } finally {
      setCloseSubmitting(false);
    }
  };

  // Vehículos vencidos desde el endpoint dedicado: incluye los que no tienen novedad abierta.
  const overdueVehicles = oilDueVehicles;

  const issuesPage = usePaged(issues);

  const workOrdersPage = usePaged(workOrders);

  return (
    <div
      className="glass-panel wide-container mx-auto"
      style={{ textAlign: 'left' }}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="title-primary flex items-center gap-3">
            <Wrench className="text-secondary-brand" size={28} />
            Panel de Control del Taller
          </h1>
          <p className="text-muted mt-1">
            Novedades de la flota y órdenes de reparación en curso.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="success-banner mb-6 flex items-start gap-3">
          <CheckCircle2
            className="text-success flex-shrink-0 mt-0.5"
            size={18}
          />
          <p className="text-success-text text-sm font-medium">{successMsg}</p>
        </div>
      )}

      {errorMsg && !isOrderModalOpen && !isCloseModalOpen && (
        <div key={errorMsg} ref={revealOnMount} role="alert" className="error-banner mb-6 flex items-start gap-3">
          <AlertTriangle
            className="text-danger flex-shrink-0 mt-0.5"
            size={18}
          />
          <p className="text-danger-text text-sm">{errorMsg}</p>
        </div>
      )}

      {!loading && !loadFailed && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <StatCard
            label="Novedades Abiertas"
            value={issues.length}
            hint="Pendientes o en revisión"
            icon={<AlertTriangle size={16} />}
            tone={issues.length > 0 ? 'warn' : 'neutral'}
          />
          <StatCard
            label="Órdenes Activas"
            value={workOrders.length}
            hint="En proceso técnico"
            icon={<Wrench size={16} />}
            tone={workOrders.length > 0 ? 'info' : 'neutral'}
          />
          <StatCard
            label="Preventivos"
            value={workOrders.filter((o) => o.maintenance_type === 'preventivo').length}
            hint="Órdenes activas preventivas"
            icon={<Settings size={16} />}
            tone="neutral"
          />
        </div>
      )}

      {!loading && !loadFailed && overdueVehicles.length > 0 && (
        <div className="glass-panel p-6 bg-white/50 mb-8">
          <h2 className="section-title flex items-center gap-2 mb-4 text-amber-800">
            <Settings size={20} />
            Cambios de aceite vencidos
          </h2>
          <div className="flex flex-col gap-3">
            {overdueVehicles.map((vehicle) => (
              <div
                key={vehicle.id}
                className="p-4 rounded-xl border border-amber-100 bg-amber-50/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <span className="font-bold text-primary text-sm mr-2">{vehicle.plate}</span>
                  <span className="text-xs text-primary font-medium">
                    {vehicle.brand} {vehicle.model}
                  </span>
                  <p className="text-xs text-gray-500">Kilometraje actual: {vehicle.current_mileage} km</p>
                </div>
                <Button
                  type="button"
                  variant="gold"
                  fullWidth={false}
                  onClick={() => handleOpenOilModal(vehicle)}
                  className="py-1.5 px-3 text-xs"
                >
                  Programar cambio de aceite
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <Skeleton label="Cargando datos del taller…" rows={8} />
      ) : loadFailed ? (
        <div className="glass-panel p-8 flex flex-col items-center gap-3 text-center">
          <AlertTriangle className="text-danger" size={36} />
          <p className="font-semibold text-gray-700">No se pudo cargar el taller.</p>
          <p className="text-muted text-xs">Revisa tu conexión e inténtalo de nuevo.</p>
          <Button variant="secondary" fullWidth={false} onClick={() => void loadData()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          {/* Panel Izquierdo: Libro de Novedades (Alertas de Inspección) */}
          <div className="glass-panel p-6 bg-white/50 flex flex-col">
            <h2 className="section-title flex items-center gap-2 mb-4 text-red-700">
              <ShieldAlert size={20} />
              Libro de Novedades Activas
            </h2>
            <p className="text-muted text-xs mb-6">
              Alertas reportadas por el personal de garita o conductores durante
              el checklist digital.
            </p>

            {issues.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-2xl py-12 text-center bg-gray-50/50">
                <CheckCircle2 className="text-green-300 mb-2" size={40} />
                <p className="font-semibold text-gray-500">
                  Sin novedades pendientes
                </p>
                <p className="text-muted text-xs mt-1">
                  No hay novedades abiertas.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4 overflow-y-auto max-h-[500px] pr-1">
                {issuesPage.rows.map((issue) => {
                  const order = workOrders.find((o) => o.issue_log_id === issue.id);
                  return (
                  <article
                    key={issue.id}
                    className="p-4 rounded-xl border border-red-100 bg-red-50/30 flex flex-col gap-3 shadow-xs"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="font-bold text-red-800 text-sm mr-2">
                          {issue.vehicle.plate}
                        </span>
                        <span className="text-xs text-primary font-medium">
                          {issue.vehicle.brand} {issue.vehicle.model}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          issue.status === 'pendiente'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {labelOf(ISSUE_STATUS_LABEL, issue.status)}
                      </span>
                    </div>

                    <p className="text-sm text-gray-700 font-medium">
                      "{issue.description}"
                    </p>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-gray-500 border-t border-gray-100/50 pt-2 gap-2">
                      <div className="flex items-center gap-1.5">
                        <User size={13} />
                        <span>
                          Reportado por: {issue.reporting_driver.first_name}{' '}
                          {issue.reporting_driver.last_name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar size={13} />
                        <span>
                          {formatDateReadable(issue.breakdown_date)}
                        </span>
                      </div>
                    </div>

                    {/* An issue already in review has its order open; the API refuses a second one. */}
                    {issue.status === 'pendiente' && (
                      <div className="mt-2 flex justify-end">
                        <Button
                          type="button"
                          variant="gold"
                          fullWidth={false}
                          onClick={() => handleOpenOrderModal(issue)}
                          className="py-1.5 px-3 text-xs"
                        >
                          Generar Orden de Trabajo
                        </Button>
                      </div>
                    )}
                    {order && (
                      <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                        <Wrench size={13} aria-hidden />
                        Orden #{order.id} · {order.responsible_mechanic
                          ? `${order.responsible_mechanic.first_name} ${order.responsible_mechanic.last_name}`
                          : 'Sin mecánico asignado'}
                      </p>
                    )}
                  </article>
                  );
                })}
              </div>
            )}
            <Pagination meta={issuesPage.meta} onPageChange={issuesPage.setPage} />
          </div>

          {/* Panel Derecho: Órdenes de Trabajo en Curso */}
          <div className="glass-panel p-6 bg-white/50 flex flex-col">
            <h2 className="section-title flex items-center gap-2 mb-4 text-primary-brand">
              <Settings size={20} />
              Órdenes de Trabajo en Taller
            </h2>
            <p className="text-muted text-xs mb-6">
              Unidades actualmente bajo mantenimiento correctivo, preventivo o
              de lubricación.
            </p>

            {workOrders.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-2xl py-12 text-center bg-gray-50/50">
                <Wrench className="text-gray-300 mb-2" size={40} />
                <p className="font-semibold text-gray-500">Taller vacío</p>
                <p className="text-muted text-xs mt-1">
                  No hay órdenes de reparación activas en curso.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4 overflow-y-auto max-h-[500px] pr-1">
                {workOrdersPage.rows.map((order) => (
                  <article
                    key={order.id}
                    className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col gap-3 shadow-xs"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="font-bold text-primary text-sm mr-2">
                          {order.vehicle.plate}
                        </span>
                        <span className="text-xs text-primary font-medium">
                          {order.vehicle.brand} {order.vehicle.model}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          order.maintenance_type === 'cambio_aceite'
                            ? 'bg-blue-100 text-blue-800'
                            : order.maintenance_type === 'preventivo'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-orange-100 text-orange-800'
                        }`}
                      >
                        {labelOf(MAINTENANCE_TYPE_LABEL, order.maintenance_type)}
                      </span>
                    </div>

                    <div className="text-sm text-gray-700 bg-gray-50 p-2.5 rounded-lg text-xs">
                      <p className="font-bold text-gray-600 mb-1">
                        TRABAJOS REQUERIDOS:
                      </p>
                      <p className="italic text-gray-800">
                        "{order.work_details}"
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-gray-500 pt-1 gap-2 border-t border-gray-100">
                      <div className="flex items-center gap-1.5">
                        <User size={13} />
                        <span>
                          Mecánico:{' '}
                          {order.responsible_mechanic
                            ? `${order.responsible_mechanic.first_name} ${order.responsible_mechanic.last_name}`
                            : 'No asignado'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar size={13} />
                        <span>
                          Entrada:{' '}
                          {formatDateReadable(order.entry_date)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex justify-end">
                      <Button
                        type="button"
                        variant="primary"
                        fullWidth={false}
                        onClick={() => handleOpenCloseModal(order)}
                        className="py-1.5 px-3 text-xs"
                      >
                        Registrar egreso técnico
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <Pagination meta={workOrdersPage.meta} onPageChange={workOrdersPage.setPage} />
          </div>
        </div>
      )}


      {/* MODAL 1: Crear Orden de Trabajo */}
      <Modal
        isOpen={isOrderModalOpen}
        onClose={() => setIsOrderModalOpen(false)}
        title="Generar Orden de Trabajo Técnica"
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              fullWidth={false}
              onClick={() => setIsOrderModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="gold"
              fullWidth={false}
              isLoading={orderSubmitting}
              disabled={!mechanicId}
              onClick={handleCreateOrder}
            >
              Iniciar Orden
            </Button>
          </>
        }
      >
        {selectedIssue && (
          <form className="flex flex-col gap-4">
            {errorMsg && (
              <p role="alert" className="error-banner text-danger-text text-sm">
                {errorMsg}
              </p>
            )}
            <div className="bg-gray-50 p-3 rounded-lg text-sm grid grid-cols-2 gap-2 border border-gray-100">
              <div>
                <p className="text-muted text-xs">Vehículo</p>
                <p className="font-semibold text-primary">
                  {selectedIssue.vehicle.brand} {selectedIssue.vehicle.model}
                </p>
                <p className="text-secondary-brand font-bold text-xs">
                  {selectedIssue.vehicle.plate}
                </p>
              </div>
              <div>
                <p className="text-muted text-xs">Kilometraje de Entrada</p>
                <p className="font-semibold text-primary">
                  {selectedIssue.vehicle.current_mileage} km
                </p>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="maintenance-type-select">
                Tipo de Mantenimiento
              </label>
              <select
                id="maintenance-type-select"
                className="form-input"
                value={maintenanceType}
                onChange={(e) =>
                  setMaintenanceType(
                    e.target.value as 'preventivo' | 'correctivo' | 'cambio_aceite'
                  )
                }
              >
                <option value="correctivo">
                  Correctivo (Reparación de fallas)
                </option>
                <option value="preventivo">
                  Preventivo (Revisión programada)
                </option>
                <option value="cambio_aceite">
                  Cambio de Aceite (Lubricación + Filtros)
                </option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="mechanic-select">
                Mecánico Responsable
              </label>
              <SearchableSelect
                id="mechanic-select"
                value={mechanicId}
                placeholder="-- Seleccionar Mecánico --"
                required
                onChange={setMechanicId}
                options={mechanics.map((m) => ({
                  value: String(m.id),
                  label: `${m.first_name} ${m.last_name}`,
                }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="work-details-textarea">
                Especificaciones de Trabajo
              </label>
              <textarea
                id="work-details-textarea"
                rows={4}
                className="form-input"
                style={{ height: 'auto' }}
                value={workDetails}
                onChange={(e) => setWorkDetails(e.target.value)}
                placeholder="Describa el trabajo técnico a realizar en el taller..."
                required
              />
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL 2: Cerrar Orden de Trabajo (Insumos) */}
      <Modal
        isOpen={isCloseModalOpen}
        onClose={() => {
          if (pendingRemoveId === null) setIsCloseModalOpen(false);
        }}
        title="Cerrar orden de taller"
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              fullWidth={false}
              onClick={() => setIsCloseModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              fullWidth={false}
              isLoading={closeSubmitting}
              onClick={handleCloseOrder}
            >
              Registrar egreso técnico
            </Button>
          </>
        }
      >
        {selectedOrder && (
          <div className="flex flex-col gap-6">
            {errorMsg && (
              <p role="alert" className="error-banner text-danger-text text-sm">
                {errorMsg}
              </p>
            )}
            <div className="bg-gray-50 p-4 rounded-xl text-sm border border-gray-150 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-muted text-xs">Unidad</p>
                <p className="font-semibold text-primary">
                  {selectedOrder.vehicle.brand} {selectedOrder.vehicle.model}
                </p>
                <p className="text-secondary-brand font-bold text-xs">
                  {selectedOrder.vehicle.plate}
                </p>
              </div>
              <div>
                <p className="text-muted text-xs">Mecánico</p>
                <p className="font-semibold text-primary">
                  {selectedOrder.responsible_mechanic?.first_name}{' '}
                  {selectedOrder.responsible_mechanic?.last_name}
                </p>
              </div>
              <div>
                <p className="text-muted text-xs">Tipo de Reparación</p>
                <p className="font-semibold text-primary capitalize">
                  {labelOf(MAINTENANCE_TYPE_LABEL, selectedOrder.maintenance_type)}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700">
              <span className="font-semibold">Trabajo solicitado:</span> {selectedOrder.work_details}
            </p>

            <div className="form-group">
              <label className="form-label" htmlFor="work-performed-textarea">
                Trabajo realizado
              </label>
              <textarea
                id="work-performed-textarea"
                rows={3}
                className="form-input"
                style={{ height: 'auto' }}
                value={workPerformed}
                onChange={(e) => setWorkPerformed(e.target.value)}
                placeholder="Ej.: Se cambiaron las pastillas delanteras y se probó el frenado."
                minLength={10}
                maxLength={2000}
                required
              />
            </div>

            {/* Supplies selection section */}
            <div className="flex flex-col gap-4">
              <h4 className="font-bold text-primary text-sm flex items-center gap-1.5">
                <Settings size={16} /> Repuestos e Insumos Utilizados
              </h4>

              {/* Autocomplete Input */}
              <div>
                <Input
                  aria-label="Buscar repuesto o insumo"
                  placeholder="Buscar repuesto (ej: Aceite, Pastillas, Filtros)..."
                  value={suppliesSearch}
                  onChange={(e) => setSuppliesSearch(e.target.value)}
                  icon={<Search size={16} />}
                />

                {searchResults.length > 0 && (
                  <div className="bg-white border border-gray-200 rounded-xl shadow-sm max-h-48 overflow-y-auto">
                    {searchResults.map((supply) => (
                      <button
                        key={supply.id}
                        type="button"
                        onClick={() => handleAddSupply(supply)}
                        disabled={supply.current_stock <= 0}
                        className="w-full text-left p-3 hover:bg-gray-50 border-b border-gray-50 last:border-0 text-sm flex justify-between items-center disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="font-medium text-primary">
                          {supply.supply_name}
                        </span>
                        <span className="text-xs text-muted">
                          {supply.current_stock <= 0
                            ? 'Agotado'
                            : `Stock${stockStatus(supply.current_stock) === 'bajo' ? ' bajo' : ''}: ${supply.current_stock} ${supply.measurement_unit}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Supplies Table */}
              {selectedSupplies.length === 0 ? (
                <p className="text-muted text-xs italic text-center py-4 bg-gray-50/50 rounded-xl border border-dashed border-gray-150">
                  Ningún insumo o repuesto agregado a esta orden.
                </p>
              ) : (
                <div className="table-scroll border border-gray-100 rounded-xl shadow-xs">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100 text-gray-700 text-left">
                      <tr>
                        <th className="p-3">Insumo / Repuesto</th>
                        <th className="p-3 w-32">Cant. Utilizada</th>
                        <th className="p-3 w-28">Disponible</th>
                        <th className="p-3 w-12 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedSupplies.map((item) => (
                        <tr
                          key={item.supply.id}
                          className="hover:bg-gray-50/40"
                        >
                          <td className="p-3">
                            <span className="font-semibold text-primary text-sm">
                              {item.supply.supply_name}
                            </span>
                            <span className="text-xs text-muted block">
                              {item.supply.measurement_unit}
                            </span>
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              aria-label={`Cantidad utilizada de ${item.supply.supply_name}`}
                              onChange={(e) =>
                                handleQtyChange(
                                  item.supply.id,
                                  Number(e.target.value)
                                )
                              }
                              className="form-input py-1 px-2 text-center text-sm w-20"
                            />
                          </td>
                          <td className="p-3 text-xs font-semibold">
                            <span
                              className={
                                item.quantity > item.supply.current_stock
                                  ? 'text-danger'
                                  : 'text-success'
                              }
                            >
                              {item.supply.current_stock}{' '}
                              {item.supply.measurement_unit}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              aria-label={`Quitar ${item.supply.supply_name}`}
                              onClick={() => setPendingRemoveId(item.supply.id)}
                              className="text-gray-400 hover:text-danger p-1 rounded-md"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 3: Programar cambio de aceite (sin novedad previa) */}
      <Modal
        isOpen={oilVehicle !== null}
        onClose={() => setOilVehicle(null)}
        title="Programar cambio de aceite"
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              fullWidth={false}
              onClick={() => setOilVehicle(null)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="gold"
              fullWidth={false}
              isLoading={oilSubmitting}
              onClick={handleCreateOilOrder}
            >
              Programar
            </Button>
          </>
        }
      >
        {oilVehicle && (
          <form className="flex flex-col gap-4">
            {oilError && (
              <p role="alert" className="error-banner text-danger-text text-sm">
                {oilError}
              </p>
            )}
            <div className="bg-gray-50 p-3 rounded-lg text-sm border border-gray-100">
              <p className="text-muted text-xs">Vehículo</p>
              <p className="font-semibold text-primary">
                {oilVehicle.brand} {oilVehicle.model}
              </p>
              <p className="text-secondary-brand font-bold text-xs">{oilVehicle.plate}</p>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="oil-mechanic-select">
                Mecánico Responsable
              </label>
              <SearchableSelect
                id="oil-mechanic-select"
                value={oilMechanicId}
                placeholder="-- Seleccionar Mecánico --"
                required
                onChange={setOilMechanicId}
                options={mechanics.map((m) => ({
                  value: String(m.id),
                  label: `${m.first_name} ${m.last_name}`,
                }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="oil-work-details-textarea">
                Especificaciones de Trabajo
              </label>
              <textarea
                id="oil-work-details-textarea"
                rows={3}
                className="form-input"
                style={{ height: 'auto' }}
                value={oilWorkDetails}
                onChange={(e) => setOilWorkDetails(e.target.value)}
                maxLength={2000}
                required
              />
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        isOpen={pendingRemoveId !== null}
        title="Quitar insumo"
        message="¿Quitar este insumo de la orden? Podrás volver a agregarlo después."
        confirmLabel="Quitar"
        variant="danger"
        onConfirm={() => {
          if (pendingRemoveId !== null) handleRemoveSupply(pendingRemoveId);
          setPendingRemoveId(null);
        }}
        onCancel={() => setPendingRemoveId(null)}
      />

    </div>
  );
};

export default WorkshopPanelPage;
