import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardList,
  Car,
  Gauge,
  Fuel,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import Button from '@/components/Button';
import Input from '@/components/Input';
import SearchableSelect from '@/components/SearchableSelect';
import { useAuth } from '@/context/AuthContext';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import { CONTRACT_TYPE_LABEL, TRIP_STATUS_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import {
  fetchPendingRouteSheets,
  fetchChecklistComponents,
  submitChecklist,
  type PendingRouteSheet,
  type ChecklistComponent,
} from '../api/inspection';
import { revealOnMount } from '@/lib/reveal';
import Skeleton from '@/components/Skeleton';
import ConfirmModal from '@/components/ConfirmModal';

const ChecklistDigitalPage: React.FC = () => {
  const { user, roleIds } = useAuth();
  const [routeSheets, setRouteSheets] = useState<PendingRouteSheet[]>([]);
  const [components, setComponents] = useState<ChecklistComponent[]>([]);
  const [sheetStatusFilter, setSheetStatusFilter] = useState('');
  const [sheetDestinationFilter, setSheetDestinationFilter] = useState('');
  const sheetStatusOptions = useMemo(
    () =>
      distinctFilterOptions(
        routeSheets,
        (sheet) => sheet.trip_status,
        (v) => labelOf(TRIP_STATUS_LABEL, v)
      ),
    [routeSheets]
  );
  const sheetDestinationOptions = useMemo(
    () => distinctFilterOptions(routeSheets, (sheet) => sheet.request.destination),
    [routeSheets]
  );

  // Selection states
  const [selectedSheetId, setSelectedSheetId] = useState<number | ''>('');
  const [selectedSheet, setSelectedSheet] = useState<PendingRouteSheet | null>(
    null
  );

  // Form states
  const [mileage, setMileage] = useState<string>('');
  const [fuelLevel, setFuelLevel] = useState<'' | '1/4' | '1/2' | '3/4' | 'full'>(
    ''
  );
  const [checklistStates, setChecklistStates] = useState<
    Record<number, 'BUENO' | 'REGULAR' | 'MALO'>
  >({});

  // UI states
  const [loading, setLoading] = useState<boolean>(false);
  const [fetching, setFetching] = useState<boolean>(true);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [confirmArrival, setConfirmArrival] = useState<boolean>(false);

  // Fetch initial data
  const loadData = async () => {
    try {
      setFetching(true);
      setLoadFailed(false);
      setErrorMsg(null);
      const [sheetsData, componentsData] = await Promise.all([
        fetchPendingRouteSheets(),
        fetchChecklistComponents(),
      ]);
      setRouteSheets(sheetsData);
      setComponents(componentsData);

      setChecklistStates({});
    } catch (err: unknown) {
      console.error('Error al cargar datos:', err);
      setLoadFailed(true);
      setErrorMsg('No se pudieron consultar las hojas de ruta y la lista de verificación. Pulse Actualizar para reintentar.');
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetchPendingRouteSheets(),
      fetchChecklistComponents(),
    ])
      .then(([sheetsData, componentsData]) => {
        if (!ignore) {
          setRouteSheets(sheetsData);
          setComponents(componentsData);
          setChecklistStates({});
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          console.error('Error al cargar datos:', err);
          setLoadFailed(true);
      setErrorMsg('No se pudieron consultar las hojas de ruta y la lista de verificación. Pulse Actualizar para reintentar.');
        }
      })
      .finally(() => {
        if (!ignore) {
          setFetching(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Update selected route sheet data
  const handleSheetChange = (id: number | '') => {
    setSelectedSheetId(id);
    setChecklistStates({});
    setFuelLevel('');
    setSuccessMsg(null);
    setErrorMsg(null);

    if (id) {
      const sheet = routeSheets.find((s) => s.id === id) || null;
      setSelectedSheet(sheet);
      if (sheet) {
        setMileage(sheet.vehicle.current_mileage.toString());
      }
    } else {
      setSelectedSheet(null);
      setMileage('');
    }
  };

  const handleConditionChange = (
    componentId: number,
    condition: 'BUENO' | 'REGULAR' | 'MALO'
  ) => {
    setChecklistStates((prev) => ({
      ...prev,
      [componentId]: condition,
    }));
  };

  const isOwnTrip = !!user && selectedSheet?.driver.user.id === user.id;

  // Determine if any component is marked MALO
  const remainingComponents = components.filter(component => !checklistStates[component.id]).length;
  const inspectionReady = components.length > 0 && remainingComponents === 0 && fuelLevel !== '';
  const hasMaloComponent = Object.values(checklistStates).includes('MALO');
  const isArrivalInspection = selectedSheet?.trip_status !== 'programado';

  // Group components by category
  const categories = Array.from(new Set(components.map((c) => c.category)));

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedSheet || loading || loadFailed || fetching) return;
    if (isOwnTrip) {
      setErrorMsg('El conductor asignado no puede firmar la inspección de su propio viaje. Solicite la revisión de otro mecánico.');
      return;
    }
    if (!inspectionReady || !fuelLevel) {
      setErrorMsg('Revise cada componente y seleccione el nivel de combustible antes de registrar.');
      return;
    }

    const numMileage = Number(mileage);
    if (isNaN(numMileage) || numMileage <= 0) {
      setErrorMsg('Por favor, ingresa un kilometraje válido.');
      return;
    }

    const regType: 'salida' | 'llegada' =
      selectedSheet.trip_status === 'programado' ? 'salida' : 'llegada';

    // Mileage validations
    if (
      regType === 'salida' &&
      numMileage < selectedSheet.vehicle.current_mileage
    ) {
      setErrorMsg(
        `El kilometraje de salida no puede ser menor al kilometraje actual del vehículo (${selectedSheet.vehicle.current_mileage} km).`
      );
      return;
    }

    if (
      regType === 'llegada' &&
      selectedSheet.initial_mileage &&
      numMileage < selectedSheet.initial_mileage
    ) {
      setErrorMsg(
        `El kilometraje de llegada no puede ser menor al de salida (${selectedSheet.initial_mileage} km).`
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload = {
        route_sheet_id: selectedSheet.id,
        registration_type: regType,
        fuel_level: fuelLevel,
        checkpoint_mileage: numMileage,
        components: Object.entries(checklistStates).map(([id, condition]) => ({
          id: Number(id),
          physical_condition: condition,
        })),
      };

      await submitChecklist(payload);

      setSuccessMsg(
        hasMaloComponent
          ? 'Novedad reportada. El vehículo ha sido derivado al taller para su revisión técnica.'
          : `Inspección de ${regType} procesada con éxito. Unidad liberada.`
      );

      // Reset form states
      setSelectedSheetId('');
      setSelectedSheet(null);
      setMileage('');
      setFuelLevel('');

      // Reload data
      await loadData();
    } catch (err: unknown) {
      console.error(err);
      const er = err as { response?: { data?: { message?: string } } };
      setErrorMsg(
        er.response?.data?.message || 'Error al guardar la inspección.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="glass-panel wide-container mx-auto"
      style={{ textAlign: 'left' }}
    >
      {successMsg && (
        <div role="status" className="success-banner mb-6 flex items-start gap-3">
          <CheckCircle2
            className="text-success flex-shrink-0 mt-0.5"
            size={18}
          />
          <div>
            <p className="font-semibold text-success-text">
              ¡Registro Exitoso!
            </p>
            <p className="text-success-text text-sm mt-0.5">{successMsg}</p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div key={errorMsg} ref={revealOnMount} role="alert" className="error-banner mb-6 flex items-start gap-3">
          <AlertTriangle
            className="text-danger flex-shrink-0 mt-0.5"
            size={18}
          />
          <p className="text-danger-text text-sm">{errorMsg}</p>
        </div>
      )}

      {/* Hero Metric Banner Card */}
      <div className="mb-6">
        <HeroMetricCard
          as="h1"
          headline="Inspección en Patio y Lista de Verificación"
          author="Control técnico de vehículos al despacho (salida) e ingreso (llegada) de comisiones."
          metricValue={fetching || loadFailed ? '—' : routeSheets.length}
          metricLabel="Por Inspeccionar"
          actionLabel="Actualizar"
          actionLoading={fetching || loading}
          onAction={() => void loadData()}
          gradientClass="from-slate-900 via-slate-900 to-slate-800"
        />
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Puntos de Chequeo"
          value={components.length}
          hint="Ítems evaluados"
          icon={<Gauge size={16} />}
          tone="info"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        {roleIds.includes('secretaria') ? (
          <>
          </>
        ) : (
          <>
          </>
        )}
      </div>

      {fetching ? (
        <Skeleton label="Cargando hojas de ruta e ítems de la lista de verificación…" rows={8} />
      ) : loadFailed ? (
        <p role="status">Datos no disponibles. Reintente con Actualizar; una consulta fallida no significa que no existan unidades pendientes.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Columna Izquierda: Selección de Vehículo / Hoja de Ruta */}
          <div className="lg:col-span-1 flex flex-col gap-6">
            <div className="sgv-dark-form-card p-6">
              <h2 className="sgv-dark-form-title text-lg flex items-center gap-2 mb-4">
                <Car size={18} className="text-secondary" />
                Selección de Unidad
              </h2>

              <div className="form-group">
                <label className="form-label" htmlFor="route-sheet-select">
                  Hoja de Ruta Activa
                </label>
                <SearchableSelect
                  id="route-sheet-select"
                  value={selectedSheetId}
                  placeholder="-- Seleccionar Hoja de Ruta --"
                  clearable
                  onChange={handleSheetChange}
                  filters={[
                    { key: 'estado', label: 'Estado', options: sheetStatusOptions, value: sheetStatusFilter, onChange: setSheetStatusFilter },
                    { key: 'destino', label: 'Destino', options: sheetDestinationOptions, value: sheetDestinationFilter, onChange: setSheetDestinationFilter },
                  ]}
                  options={routeSheets.map((sheet) => ({
                    value: sheet.id,
                    label: `[${sheet.vehicle.plate}] ${sheet.vehicle.brand} ${sheet.vehicle.model} - ${sheet.request.destination} (${sheet.trip_status === 'programado' ? 'Salida' : 'Llegada'})`,
                    filterValues: {
                      estado: sheet.trip_status,
                      destino: sheet.request.destination,
                    },
                  }))}
                />
                {routeSheets.length === 0 && (
                  <p className="text-slate-600 text-xs mt-2">
                    No hay vehículos pendientes de salida o llegada en este momento.
                  </p>
                )}
              </div>

              {selectedSheet && (
                <div className="mt-6 border-t border-slate-200 pt-6 flex flex-col gap-4">
                  <div>
                    <span className="sgv-pill-capsule is-invited">
                      Inspección de{' '}
                      {selectedSheet.trip_status === 'programado'
                        ? 'Salida (Despacho)'
                        : 'Llegada (Recepción)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm mt-2">
                    <div>
                      <p className="text-slate-600 text-xs">Vehículo</p>
                      <p className="font-semibold text-slate-900">
                        {selectedSheet.vehicle.brand}{' '}
                        {selectedSheet.vehicle.model}
                      </p>
                      <p className="text-sky-800 font-bold text-xs">
                        {selectedSheet.vehicle.plate}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-600 text-xs">Conductor</p>
                      <p className="font-semibold text-slate-900">
                        {selectedSheet.driver.user.first_name}{' '}
                        {selectedSheet.driver.user.last_name}
                      </p>
                      <p className="text-slate-600 text-xs">
                        Modalidad: {labelOf(CONTRACT_TYPE_LABEL, selectedSheet.driver.contract_type)}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-slate-600 text-xs">Destino & Motivo</p>
                      <p className="font-semibold text-slate-900">
                        {selectedSheet.request.destination}
                      </p>
                      <p className="text-slate-600 text-xs italic">
                        "{selectedSheet.request.travel_reason}"
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-600 text-xs">Kilometraje Inicial</p>
                      <p className="font-semibold text-emerald-800">
                        {selectedSheet.vehicle.current_mileage} km
                      </p>
                    </div>
                    {selectedSheet.trip_status === 'en_ruta' && (
                      <div>
                        <p className="text-slate-600 text-xs">
                          Registrado al Salir
                        </p>
                        <p className="font-semibold text-slate-900">
                          {selectedSheet.initial_mileage} km
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {selectedSheet && !isOwnTrip && (
              <div className="sgv-dark-form-card p-6">
                <h2 className="sgv-dark-form-title text-lg flex items-center gap-2 mb-4">
                  <Gauge size={18} className="text-secondary" />
                  Datos de Garita
                </h2>

                <div className="flex flex-col gap-4">
                  <Input
                    label="Kilometraje Actual en Garita"
                    type="number"
                    icon={<Gauge size={16} />}
                    value={mileage}
                    onChange={(e) => setMileage(e.target.value)}
                    required
                  />

                  <div className="form-group">
                    <label className="form-label flex items-center gap-1">
                      <Fuel size={16} /> Nivel de Combustible
                    </label>
                    <div role="group" aria-label="Nivel de combustible" className="grid grid-cols-4 gap-2 mt-2">
                      {(['1/4', '1/2', '3/4', 'full'] as const).map((level) => (
                        <button
                          key={level}
                          type="button"
                          aria-pressed={fuelLevel === level}
                          onClick={() => setFuelLevel(level)}
                          className={`py-2 px-1 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                            fuelLevel === level
                              ? 'bg-primary text-white border-primary shadow-xs font-bold'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {level === 'full' ? 'Lleno' : level}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Columna Derecha: Checklist del Conductor / Guardia (Categorías e Ítems) */}
          <div className="lg:col-span-2">
            {!selectedSheet ? (
              <div className="h-full flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-2xl p-12 text-center bg-gray-50/50">
                <ClipboardList className="text-gray-300 mb-4" size={48} />
                <p className="font-semibold text-gray-500">
                  No se ha seleccionado ninguna unidad
                </p>
                <p className="text-muted text-sm max-w-sm mt-1">
                  Selecciona una hoja de ruta en el panel izquierdo para cargar
                  la lista de verificación de este vehículo.
                </p>
              </div>
            ) : isOwnTrip ? (
              <div role="status" className="module-state p-6 border border-amber-300 rounded-xl bg-amber-50 text-amber-900">
                <h2 className="font-semibold">Se requiere otro mecánico para la inspección</h2>
                <p>Usted es el conductor asignado a este viaje. La inspección de salida o llegada debe registrarla un mecánico distinto para mantener una revisión independiente.</p>
                <p>Solicite a otro mecánico que revise esta hoja de ruta, o seleccione otra unidad.</p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!selectedSheet || !inspectionReady) return;
                  // Cerrar el viaje es irreversible: confirmar antes si no hay novedades.
                  if (isArrivalInspection && !hasMaloComponent) {
                    setConfirmArrival(true);
                    return;
                  }
                  void handleSubmit(e);
                }}
                className="flex flex-col gap-6"
              >
                <div className="sgv-dark-form-card p-6 sm:p-8">
                  <div className="sgv-dark-form-header">
                    <h2 className="sgv-dark-form-title flex items-center gap-2">
                      <ClipboardList size={22} className="text-secondary" />
                      Inspección Detallada de Componentes
                    </h2>
                    <p className="sgv-dark-form-subtitle">
                      Revise cada componente y seleccione su estado. Ningún elemento se aprueba automáticamente.
                    </p>
                  </div>

                  <div className="flex flex-col gap-8">
                    {categories.map((category) => (
                      <div
                        key={category}
                        className="border-b border-slate-200 pb-6 last:border-0 last:pb-0"
                      >
                        <h3 className="font-bold text-slate-900 text-base mb-4 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-secondary"></span>
                          {category}
                        </h3>

                        <div className="flex flex-col gap-4">
                          {components
                            .filter((c) => c.category === category)
                            .map((comp) => {
                              const currentCondition =
                                checklistStates[comp.id];
                              return (
                                <div
                                  key={comp.id}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-slate-300 transition-all gap-4"
                                >
                                  <span className="font-medium text-slate-900 text-sm sm:text-base">
                                    {comp.component_name}
                                  </span>

                                  <div role="group" aria-label={comp.component_name} className="flex gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      aria-pressed={currentCondition === 'BUENO'}
                                      onClick={() =>
                                        handleConditionChange(comp.id, 'BUENO')
                                      }
                                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                        currentCondition === 'BUENO'
                                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      BUENO
                                    </button>
                                    <button
                                      type="button"
                                      aria-pressed={currentCondition === 'REGULAR'}
                                      onClick={() =>
                                        handleConditionChange(
                                          comp.id,
                                          'REGULAR'
                                        )
                                      }
                                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                        currentCondition === 'REGULAR'
                                          ? 'bg-amber-800 text-white border-amber-800 shadow-sm'
                                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      REGULAR
                                    </button>
                                    <button
                                      type="button"
                                      aria-pressed={currentCondition === 'MALO'}
                                      onClick={() =>
                                        handleConditionChange(comp.id, 'MALO')
                                      }
                                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                        currentCondition === 'MALO'
                                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      MALO
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Submit Action Box */}
                <div
                  className={`p-6 rounded-2xl border transition-all ${
                    hasMaloComponent
                      ? 'bg-rose-50 border-rose-300 text-rose-950'
                      : 'bg-[#0f1d1b] border-emerald-800/60 text-emerald-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="flex items-start gap-3">
                      {hasMaloComponent ? (
                        <>
                          <AlertTriangle
                            className="text-rose-800 flex-shrink-0 mt-1"
                            size={24}
                          />
                          <div>
                            <p className="font-bold text-rose-950">
                              Excepción del Taller Detectada
                            </p>
                            <p className="text-xs text-rose-900 mt-1">
                              Al marcar elementos defectuosos (MALO), el sistema
                              derivará automáticamente la unidad a estado "En
                              Taller" en el libro de novedades, bloqueando su
                              salida.
                            </p>
                          </div>
                        </>
                      ) : (
                        <>
                          <CheckCircle2
                            className="text-emerald-400 flex-shrink-0 mt-1"
                            size={24}
                          />
                          <div>
                            <p className="font-bold text-emerald-300">
                              {inspectionReady ? 'Revisión completa: sin componentes en estado MALO' : 'Complete la revisión antes de registrar'}
                            </p>
                            <p className="text-xs text-emerald-400/90 mt-1">
                              {!inspectionReady ? `Faltan ${remainingComponents} componente(s) por revisar.${fuelLevel ? '' : ' Seleccione el combustible.'}` : isArrivalInspection
                                ? 'Ningún ítem está en mal estado. Se registrará la llegada; quedarán pendientes la evaluación y el cierre financiero.'
                                : 'Ningún ítem está en mal estado. El vehículo será autorizado para salir a ruta e iniciar la comisión asignada.'}
                            </p>
                          </div>
                        </>
                      )}
                    </div>

                    <Button
                      type="submit"
                      isLoading={loading}
                      disabled={!inspectionReady || fetching || loadFailed}
                      fullWidth={false}
                      variant={hasMaloComponent ? 'danger' : 'dark-submit'}
                      icon={
                        hasMaloComponent ? (
                          <AlertTriangle size={18} />
                        ) : (
                          <CheckCircle2 size={18} />
                        )
                      }
                      className="whitespace-normal px-6 py-3 cursor-pointer"
                    >
                      {hasMaloComponent
                        ? isArrivalInspection
                          ? 'Reportar Novedad de Llegada'
                          : 'Reportar Novedad y Derivar a Taller'
                        : isArrivalInspection
                          ? 'Registrar Llegada'
                          : 'Aprobar Despacho y Salida'}
                    </Button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={confirmArrival}
        title="Registrar llegada"
        message="¿Registrar la llegada de este viaje? Se guardará la recepción y el viaje quedará pendiente de evaluación y cierre financiero."
        confirmLabel="Registrar llegada"
        variant="danger"
        isLoading={loading}
        onConfirm={() => {
          setConfirmArrival(false);
          void handleSubmit();
        }}
        onCancel={() => setConfirmArrival(false)}
      />
    </div>
  );
};

export default ChecklistDigitalPage;
