import { Link } from 'react-router-dom';
import ConfirmModal from '@/components/ConfirmModal';
import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  ClipboardList,
  AlertTriangle,
  Calculator,
  FileCheck,
  Landmark,
  DollarSign,
  Calendar,
  Clock,
  RefreshCw,
  CheckCircle,
  Upload,
} from 'lucide-react';
import Button from '@/components/Button';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import { formatDateTimeReadable } from '@/lib/datetime';
import { COMPENSATION_STATUS_LABEL } from '@/lib/labels';
import { useAuth } from '@/context/AuthContext';
import {
  fetchTeacherPendingLiquidations,
  calculateCompensation,
  submitLiquidation,
  uploadCompensationReceipt,
  type RouteSheetSummary,
  type CompensationCalculation,
} from '../../workshop/api/postTrip';
import { revealOnMount } from '@/lib/reveal';
import Skeleton from '@/components/Skeleton';
import ConfirmModal from '@/components/ConfirmModal';

const TeacherLiquidationPage: React.FC = () => {
  const { roleIds } = useAuth();
  const canCalculate = roleIds.includes('secretaria');
  const [sheets, setSheets] = useState<RouteSheetSummary[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<RouteSheetSummary | null>(
    null
  );
  const [calc, setCalc] = useState<CompensationCalculation | null>(null);

  // UI states
  const [loading, setLoading] = useState<boolean>(true);
  const [calculating, setCalculating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [confirmReceipt, setConfirmReceipt] = useState(false);
  const mayRegisterReceipt = !['confirmado_conductor', 'verificado_movilidad'].includes(selectedSheet?.compensation?.payment_status ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [zeroConfirmOpen, setZeroConfirmOpen] = useState(false);
  const submittingRef = useRef(false);
  const selectionVersion = useRef(0);

  // Un total de $0 suele indicar horas o fechas mal registradas: se pide confirmación explícita.
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSheet || !calc || !canCalculate || !mayRegisterReceipt || submittingRef.current) return;
    if (!receiptFile) {
      setErrorMsg('Adjunte el comprobante de pago (PDF o imagen).');
      return;
    }
    if (calc.total_payout === 0) {
      setZeroConfirmOpen(true);
      return;
    }
    setConfirmReceipt(true);
  };

  const registerReceipt = async () => {
    setZeroConfirmOpen(false);
    if (!selectedSheet || !calc || !canCalculate || !mayRegisterReceipt || !receiptFile || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { path } = await uploadCompensationReceipt(receiptFile);
      const result = await submitLiquidation(selectedSheet.id, { comprobante_pago_url: path });
      setConfirmReceipt(false);
      setSelectedSheet(current => current ? { ...current, compensation: result.compensation } : null);
      setSheets(current => current.map(sheet => sheet.id === selectedSheet.id ? { ...sheet, compensation: result.compensation } : sheet));
      setSuccessMsg(result.message || 'Liquidación registrada.');
      setReceiptFile(null);
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string } } };
      setErrorMsg(er.response?.data?.message || 'No se pudo registrar la liquidación.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const loadSheets = async () => {
    if (submittingRef.current) return;
    selectionVersion.current += 1;
    setErrorMsg(null);
    setSuccessMsg(null);
    setReceiptFile(null);
    setSelectedSheet(null);
    setCalc(null);
    setCalculating(false);
    try {
      setLoading(true);
      const data = await fetchTeacherPendingLiquidations();
      setSheets(data);
      setSelectedSheet(null);
      setCalc(null);
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg('Error al cargar comisiones de viaje pendientes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    fetchTeacherPendingLiquidations()
      .then((data) => {
        if (!ignore) {
          setSheets(data);
          setSelectedSheet(null);
          setCalc(null);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          console.error(err);
          setErrorMsg('Error al cargar comisiones de viaje pendientes.');
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
      selectionVersion.current += 1;
    };
  }, []);

  const handleSelectSheet = async (sheet: RouteSheetSummary) => {
    if (submittingRef.current) return;
    const version = ++selectionVersion.current;
    setReceipt('');
    setSelectedSheet(sheet);
    setCalc(null);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!canCalculate) {
      // Para docentes se visualiza el expediente de la comisión sin ejecutar el cálculo analítico exclusivo de Secretaría
      return;
    }

    setCalculating(true);
    try {
      const calculation = await calculateCompensation(sheet.id);
      if (selectionVersion.current === version) setCalc(calculation);
    } catch (err: unknown) {
      if (selectionVersion.current !== version) return;
      console.error(err);
      const er = err as { response?: { data?: { message?: string } } };
      setErrorMsg(
        er.response?.data?.message ||
          'Error al calcular los haberes de la comisión.'
      );
    } finally {
      if (selectionVersion.current === version) setCalculating(false);
    }
  };

  const sheetsPage = usePaged(sheets);

  return (
    <div
      className="wide-container mx-auto"
      style={{ textAlign: 'left' }}
    >
      <ConfirmModal isOpen={confirmReceipt} title="Revisar comprobante de liquidación"
        message={<><p>Hoja #{selectedSheet?.id} · Solicitud #{selectedSheet?.request.id} · {selectedSheet?.vehicle.plate}. Total calculado: ${Number(calc?.total_payout ?? 0).toFixed(2)}.</p><p className="break-all">Archivo: {receiptFile?.name}</p><p>Se registrará el comprobante para revisión. Esta acción no realiza una transferencia bancaria.</p>{errorMsg && <span role="alert">{errorMsg}</span>}</>}
        confirmLabel="Registrar comprobante" cancelLabel="Volver a revisar" isLoading={submitting}
        onConfirm={() => void registerReceipt()} onCancel={() => { if (!submittingRef.current) setConfirmReceipt(false); }} />
      {canCalculate && <p className="mb-4"><Link className="underline" to="/app/secretaria/economico">Ir a revisar y cerrar liquidaciones</Link></p>}
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <p className="text-muted mt-1">
            {canCalculate
              ? 'Seleccione un viaje con llegada registrada, revise el cálculo y adjunte el comprobante de pago. La aprobación y el cierre se realizan desde la revisión de compensaciones.'
              : 'Consulte sus comisiones pendientes de cierre. Secretaría registra y revisa las compensaciones.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => void loadSheets()}
          disabled={loading || submitting}
        >
          <RefreshCw size={16} aria-hidden /> Actualizar
        </button>
      </div>

      {successMsg && (
        <div key={successMsg} ref={revealOnMount} role="status" className="success-banner mb-6 flex items-start gap-3">
          <CheckCircle className="text-success flex-shrink-0 mt-0.5" size={18} />
          <p className="text-success-text text-sm font-medium">{successMsg}</p>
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
          headline="Liquidación Financiera de Comisión"
          author="Rendición de Cuentas, Viáticos, Facturas y Cierre de Hoja de Ruta"
          metricValue={sheets.length}
          metricLabel="Pendientes de cierre"
          gradientClass="from-slate-900 via-slate-900 to-slate-800"
        />
      </div>

      {/* Statistics Cards: solo con comisión seleccionada */}
      {selectedSheet && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatCard
          label="Comisión Seleccionada"
          value={selectedSheet ? `#${selectedSheet.id}` : 'Ninguna'}
          hint={selectedSheet ? selectedSheet.request.destination : 'Seleccione una'}
          icon={<FileText size={16} />}
          tone="info"
        />
        <StatCard
          label="Haberes Chofer"
          value={calc ? `$${calc.total_payout.toFixed(2)}` : '—'}
          icon={<DollarSign size={16} />}
          tone={calc ? 'ok' : 'neutral'}
        />
        <StatCard
          label="Estado de Trámite"
          value={selectedSheet ? 'En Expediente' : 'Al Día'}
          hint={selectedSheet ? 'Liquidación institucional' : 'Sin liquidaciones pendientes'}
          icon={<FileCheck size={16} />}
          tone={selectedSheet ? 'info' : 'ok'}
        />
      </div>
      )}

      {loading ? (
        <Skeleton label="Cargando tus comisiones pendientes de cierre…" rows={6} />
      ) : (
        <div className="flex flex-col gap-6">
          {/* Listado de viajes retornados (ancho completo) */}
          <div className="flex flex-col gap-6">
            <div className="sgv-dark-form-card p-6">
              <h2 className="section-title flex items-center gap-2 mb-2">
                <ClipboardList size={18} className="text-secondary" />
                Viajes Pendientes de Cierre
              </h2>
              <p className="text-slate-500 text-xs mb-4">
                {canCalculate
                  ? 'Seleccione un viaje con llegada registrada para calcular los haberes del conductor.'
                  : 'Esta cuenta puede consultar las comisiones. El cálculo corresponde a Secretaría.'}
              </p>

              {errorMsg && sheets.length === 0 ? (
                <p role="alert">No se pudo obtener el listado. Use Actualizar para volver a intentarlo.</p>
              ) : sheets.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center bg-slate-50/50">
                  <FileCheck className="text-slate-500 mb-2 mx-auto" size={32} />
                  <p className="font-semibold text-slate-600 text-xs">
                    Sin viajes por liquidar
                  </p>
                  <p className="text-slate-500 text-[10px] mt-1">
                    No hay comisiones pendientes disponibles para consulta.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 max-h-96 overflow-y-auto pr-1">
                  {sheetsPage.rows.map((sheet) => (
                    <button
                      key={sheet.id}
                      type="button"
                      disabled={submitting}
                      aria-pressed={selectedSheet?.id === sheet.id}
                      onClick={() => handleSelectSheet(sheet)}
                      aria-label={`${canCalculate ? 'Calcular' : 'Consultar'} comisión ${sheet.id}: ${sheet.request.destination}`}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedSheet?.id === sheet.id
                          ? 'border-primary bg-slate-50 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <span className="sgv-pill-capsule is-warn text-[10px]">
                          {sheet.compensation?.payment_status === 'en_disputa' ? 'EN DISPUTA · CORREGIR COMPROBANTE' : sheet.compensation?.payment_status === 'confirmado_conductor' ? 'CONFIRMADA · PENDIENTE DE CIERRE' : (COMPENSATION_STATUS_LABEL[sheet.compensation?.payment_status ?? ''] ?? 'RETORNADO')}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Hoja #{sheet.id} · Solicitud #{sheet.request.id}
                        </span>
                      </div>
                      <p className="font-bold text-slate-900 text-sm">
                        {sheet.request.origin} → {sheet.request.destination}
                      </p>
                      <p className="text-slate-500 text-xs mt-1">
                        Solicitante: {sheet.request.requester ? `${sheet.request.requester.first_name} ${sheet.request.requester.last_name}` : 'No registrado'}
                      </p>
                      <p className="text-slate-500 text-xs mt-1">
                        Conductor: {sheet.driver.user.first_name}{' '}
                        {sheet.driver.user.last_name}
                      </p>
                      <p className="text-slate-500 text-xs">
                        Vehículo: {sheet.vehicle.brand} ({sheet.vehicle.plate})
                      </p>
                    </button>
                  ))}
                </div>
              )}
              <Pagination meta={sheetsPage.meta} onPageChange={sheetsPage.setPage} />
            </div>
          </div>

          {/* Columna Derecha: Detalle de liquidación y carga de archivo */}
          <div>
            {!selectedSheet ? (
              canCalculate && <div className="h-full flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl p-12 text-center bg-slate-50/50">
                <Calculator className="text-slate-500 mb-4" size={48} />
                <p className="font-semibold text-slate-700">
                  Cálculo de haberes
                </p>
                <p className="text-slate-500 text-xs max-w-sm mt-1">
                  {canCalculate
                    ? 'Selecciona una comisión del listado para calcular viáticos y horas extras del conductor.'
                    : 'El cálculo de compensaciones está restringido a Secretaría.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {/* Desglose de Haberes del Conductor */}
                {(calc || canCalculate) && <div className="sgv-dark-form-card p-6 sm:p-8 relative">
                  <div className="sgv-dark-form-header">
                    <h2 className="sgv-dark-form-title flex items-center gap-2">
                      <Calculator size={22} className="text-secondary" />
                      Cálculo Analítico de Haberes (Conductor)
                    </h2>
                    <p className="sgv-dark-form-subtitle">
                      Cálculo automatizado de viáticos, subsistencias y recargos extraordinarios
                    </p>
                  </div>

                  {calculating ? (
                    <div className="flex flex-col items-center justify-center py-6">
                      <div
                        className="spinner mb-2"
                        style={{ width: '30px', height: '30px' }}
                      ></div>
                      <p className="text-slate-500 text-xs">
                        Computando viáticos y horas extras...
                      </p>
                    </div>
                  ) : calc ? (
                    <div className="flex flex-col gap-6">
                      {/* Tiempos de Viaje Reales */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-slate-50/80 border border-slate-200 p-4 rounded-xl ">
                        <div>
                          <p className="text-slate-500 font-medium flex items-center gap-1.5 mb-1">
                            <Calendar
                              size={14}
                              className="text-secondary"
                            />
                            Salida Registrada
                          </p>
                          <p className="font-bold text-slate-900 text-sm">
                            {formatDateTimeReadable(calc.departure_real?.replace(' ', 'T'))}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 font-medium flex items-center gap-1.5 mb-1">
                            <Clock size={14} className="text-secondary" />
                            Llegada Registrada
                          </p>
                          <p className="font-bold text-slate-900 text-sm">
                            {formatDateTimeReadable(calc.arrival_real?.replace(' ', 'T'))}
                          </p>
                        </div>
                      </div>

                      {/* Items breakdown */}
                      <div className="flex flex-col gap-3">
                        {/* Alojamiento */}
                        <div className="flex justify-between items-center p-3.5 bg-slate-50/60 border border-slate-200 rounded-xl">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              Alojamiento fuera de sede
                            </p>
                            <p className="text-slate-500 text-xs mt-0.5">
                              {calc.nights_outside} noches · ${calc.lodging_rate.toFixed(2)}/noche
                            </p>
                          </div>
                          <span className="font-bold text-emerald-600 text-base">
                            ${calc.lodging_amount.toFixed(2)}
                          </span>
                        </div>

                        {/* Alimentación */}
                        <div className="flex justify-between items-center p-3.5 bg-slate-50/60 border border-slate-200 rounded-xl">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              Alimentación
                            </p>
                            <p className="text-slate-500 text-xs mt-0.5">
                              {calc.commission_days} {calc.commission_days === 1 ? 'día' : 'días'} · ${calc.food_rate.toFixed(2)}/día
                            </p>
                          </div>
                          <span className="font-bold text-emerald-600 text-base">
                            ${calc.food_amount.toFixed(2)}
                          </span>
                        </div>

                        {/* Horas Suplementarias 50% */}
                        <div className="flex justify-between items-center p-3.5 bg-slate-50/60 border border-slate-200 rounded-xl">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              Horas Suplementarias (50%)
                            </p>
                            <p className="text-slate-500 text-xs mt-0.5">
                              {calc.overtime_50_hours} horas laboradas
                              post-jornada laboral (${calc.overtime_50_rate.toFixed(2)}/hr)
                            </p>
                          </div>
                          <span className="font-bold text-emerald-600 text-base">
                            ${calc.overtime_50_amount.toFixed(2)}
                          </span>
                        </div>

                        {/* Horas Extraordinarias 100% */}
                        <div className="flex justify-between items-center p-3.5 bg-slate-50/60 border border-slate-200 rounded-xl">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              Horas Extraordinarias (100%)
                            </p>
                            <p className="text-slate-500 text-xs mt-0.5">
                              {calc.overtime_100_hours} horas laboradas fin de
                              semana o feriado (${calc.overtime_100_rate.toFixed(2)}/hr)
                            </p>
                          </div>
                          <span className="font-bold text-emerald-600 text-base">
                            ${calc.overtime_100_amount.toFixed(2)}
                          </span>
                        </div>

                        {/* Total Pay */}
                        <div className="flex justify-between items-center p-4 bg-slate-100 border border-slate-200 rounded-xl mt-2">
                          <span className="font-bold text-slate-800 text-sm flex items-center gap-2">
                            <DollarSign size={18} className="text-secondary" />
                            Total Liquidación Conductor
                          </span>
                          <span className="font-bold text-slate-950 text-xl">
                            ${calc.total_payout.toFixed(2)}
                          </span>
                        </div>
                        {calc.total_payout === 0 && (
                          <div role="alert" className="flex items-start gap-2 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm">
                            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                            <span>
                              El total de esta liquidación es $0.00. Revise las horas de salida y llegada de la solicitud antes de registrar el pago.
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}

                  {(selectedSheet.compensation?.payment_dispute_reason || selectedSheet.compensation?.dispute_observation) && (
                    <p role="status" className="alert alert-warning mt-4">
                      Observación del conductor: {selectedSheet.compensation.payment_dispute_reason || selectedSheet.compensation.dispute_observation}
                    </p>
                  )}
                  {calc && canCalculate && !mayRegisterReceipt && <p role="status" className="mt-4">El conductor ya confirmó esta liquidación. El comprobante está protegido. <Link className="underline" to="/app/secretaria/economico">Continuar con la revisión y cierre</Link>.</p>}
                  {calc && canCalculate && mayRegisterReceipt && (
                    <form onSubmit={handleFormSubmit} className="flex flex-col gap-4 mt-6">
                      <div className="flex flex-col gap-2">
                        <span className="text-sm font-semibold text-gray-700">
                          Comprobante de pago (PDF o imagen, máximo 5 MB)
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-primary-brand px-4 py-2 text-sm font-semibold text-primary-brand hover:bg-primary-brand/5 focus-within:ring-2 focus-within:ring-primary-brand/40">
                            <Upload size={16} />
                            {receiptFile ? 'Cambiar archivo' : 'Subir comprobante'}
                            <input
                              type="file"
                              className="sr-only"
                              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                              onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                            />
                          </label>
                          <span className="text-sm text-gray-600" role="status">
                            {receiptFile ? receiptFile.name : 'Ningún archivo seleccionado'}
                          </span>
                        </div>
                      </div>
                      <Button type="submit" variant="dark-submit" fullWidth={false} isLoading={submitting}>
                        Registrar liquidación
                      </Button>
                    </form>
                  )}
                </div>}

                {calc && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs flex items-center gap-2 mt-4">
                    <Landmark size={16} className="text-secondary shrink-0" />
                    <span>
                      La liquidación de haberes y viáticos se consolida en el expediente de la comisión para trámite ante la Dirección Financiera institucional.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={zeroConfirmOpen}
        title="Liquidación en $0.00"
        message="La liquidación calculada es de $0.00. Si las horas o fechas de la comisión están mal registradas, corríjalas antes de continuar. ¿Desea registrar el pago de $0.00 de todos modos?"
        confirmLabel="Registrar de todos modos"
        variant="danger"
        isLoading={submitting}
        onConfirm={() => void registerReceipt()}
        onCancel={() => setZeroConfirmOpen(false)}
      />
    </div>
  );
};

export default TeacherLiquidationPage;
