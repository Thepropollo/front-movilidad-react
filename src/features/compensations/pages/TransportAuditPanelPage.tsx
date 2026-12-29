import { Link } from 'react-router-dom';
import ConfirmModal from '@/components/ConfirmModal';
import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  FileCheck,
  CheckCircle,
  AlertTriangle,
  DollarSign,
  Calendar,
  User,
  Car,
  FileText,
} from 'lucide-react';
import Button from '@/components/Button';
import ConfirmModal from '@/components/ConfirmModal';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import {
  fetchPendingLiquidations,
  approveLiquidation,
  downloadCompensationReceipt,
  type DriverCompensation,
} from '../../workshop/api/postTrip';
import { revealOnMount } from '@/lib/reveal';
import Skeleton from '@/components/Skeleton';
import StuckRouteSheetsSection from '../components/StuckRouteSheetsSection';

/** Tarifas congeladas al liquidar (snapshot). Solo presentación; el cálculo no cambia. */
type RateKey =
  | 'lodging_rate_applied'
  | 'food_rate_applied'
  | 'overtime_50_rate_applied'
  | 'overtime_100_rate_applied';

const RATE_ROWS: Array<[RateKey, string]> = [
  ['lodging_rate_applied', 'Tarifa alojamiento'],
  ['food_rate_applied', 'Tarifa alimentación'],
  ['overtime_50_rate_applied', 'Tarifa hora suplementaria (50%)'],
  ['overtime_100_rate_applied', 'Tarifa hora extraordinaria (100%)'],
];

const formatRate = (value: string | number | null | undefined): string =>
  value === null || value === undefined ? '—' : `$${Number(value).toFixed(2)}`;

const TransportAuditPanelPage: React.FC = () => {
  const [liquidations, setLiquidations] = useState<DriverCompensation[]>([]);
  const [selectedLiq, setSelectedLiq] = useState<DriverCompensation | null>(
    null
  );

  // UI states
  const [loading, setLoading] = useState<boolean>(true);
  const [approving, setApproving] = useState<boolean>(false);
  const approvingRef = useRef(false);
  const [pendingApproval, setPendingApproval] = useState<DriverCompensation | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);

  const loadLiquidations = async () => {
    setErrorMsg(null);
    try {
      setLoading(true);
      const data = await fetchPendingLiquidations();
      setLiquidations(data);
      setSelectedLiq(null);
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg('Error al cargar liquidaciones pendientes de auditoría.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    fetchPendingLiquidations()
      .then((data) => {
        if (!ignore) {
          setLiquidations(data);
          setSelectedLiq(null);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          console.error(err);
          setErrorMsg('Error al cargar liquidaciones pendientes de auditoría.');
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

  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{ url: string; isPdf: boolean; routeSheetId: number } | null>(null);

  // El comprobante es un archivo privado: se pide con la sesión y se muestra dentro de la pantalla.
  const handleViewReceipt = async (routeSheetId: number) => {
    setReceiptError(null);
    try {
      const blob = await downloadCompensationReceipt(routeSheetId);
      const url = URL.createObjectURL(blob);
      setReceiptPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url, isPdf: blob.type === 'application/pdf', routeSheetId };
      });
    } catch {
      setReceiptError('No se pudo cargar el comprobante.');
    }
  };

  useEffect(() => {
    return () => {
      setReceiptPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    };
  }, []);

  const handleApprove = async () => {
    if (!pendingApproval || approvingRef.current || pendingApproval.payment_status === 'en_disputa') return;
    const target = pendingApproval;
    approvingRef.current = true;

    setApproving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await approveLiquidation(target.route_sheet_id);
      setPendingApproval(null);
      setLiquidations(rows => rows.filter(row => row.id !== target.id));
      setSuccessMsg(
        `Comisión de viaje #${target.route_sheet_id} aprobada y cerrada financieramente. Chofer liberado.`
      );
      setSelectedLiq(null);
      // Reload
      await loadLiquidations();
    } catch (err: unknown) {
      console.error(err);
      const er = err as { response?: { data?: { message?: string } } };
      setErrorMsg(
        er.response?.data?.message || 'Error al aprobar la liquidación.'
      );
    } finally {
      approvingRef.current = false;
      setApproving(false);
    }
  };

  const liquidationsPage = usePaged(liquidations);

  return (
    <div
      className="glass-panel wide-container mx-auto"
      style={{ textAlign: 'left' }}
    >
      <ConfirmModal isOpen={pendingApproval !== null} title="Revisar cierre de la comisión"
        message={<><p>Hoja #{pendingApproval?.route_sheet_id} · {pendingApproval?.route_sheet.vehicle.plate} · {pendingApproval?.route_sheet.driver.user.first_name} {pendingApproval?.route_sheet.driver.user.last_name}.</p>
          <p>Total: ${Number(pendingApproval?.total_payout ?? 0).toFixed(2)}. Al confirmar se cierra el viaje y se liberan los recursos. El cierre guardado no se puede deshacer desde esta pantalla.</p>
          {errorMsg && <span role="alert">{errorMsg}</span>}</>}
        confirmLabel="Aprobar y cerrar" cancelLabel="Volver a revisar" isLoading={approving}
        onConfirm={() => void handleApprove()} onCancel={() => { if (!approvingRef.current) setPendingApproval(null); }} />
      <div className="mb-4 flex flex-wrap gap-4"><Link className="underline" to="/app/secretaria/liquidar">Registrar o corregir un comprobante</Link>
        <button type="button" className="btn btn-outline" disabled={loading || approving} onClick={() => void loadLiquidations()}>Actualizar liquidaciones</button></div>
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="title-primary flex items-center gap-3">
            <ShieldCheck className="text-secondary-brand" size={28} />
            Auditoría de Liquidaciones Post-Viaje
          </h1>
          <p className="text-muted mt-1">
            Valida las planillas de haberes del chofer y los comprobantes
            físicos antes de cerrar la comisión.
          </p>
        </div>
      </div>

      {successMsg && (
        <div role="status" className="success-banner mb-6 flex items-start gap-3">
          <CheckCircle
            className="text-success flex-shrink-0 mt-0.5"
            size={18}
          />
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

      <StuckRouteSheetsSection />

      {/* Hero Metric Banner Card */}
      <div className="mb-6">
        <HeroMetricCard
          headline="Viáticos por revisar"
          author="Revise y apruebe las liquidaciones de comisiones y los pagos de choferes"
          metricValue={liquidations.length}
          metricLabel="Por Auditar"
          gradientClass="from-slate-900 via-slate-900 to-slate-800"
        />
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <StatCard
          label="Monto por Auditar"
          value={
            liquidations.length === 0
              ? '—'
              : `$${liquidations.reduce((sum, l) => sum + (Number(l.total_payout) || 0), 0).toFixed(2)}`
          }
          hint="Total haberes pendientes"
          icon={<DollarSign size={16} />}
          tone="info"
        />
        <StatCard
          label="En disputa"
          value={liquidations.filter((l) => l.payment_status === 'en_disputa').length}
          icon={<AlertTriangle size={16} />}
          tone={liquidations.some((l) => l.payment_status === 'en_disputa') ? 'warn' : 'neutral'}
        />
      </div>


      {loading ? (
        <Skeleton label="Cargando liquidaciones pendientes de auditoría…" rows={6} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Columna Izquierda: Liquidaciones pendientes */}
          <div className="lg:col-span-1 flex flex-col gap-6">
            <div className="glass-panel p-6 bg-white/50">
              <h2 className="section-title flex items-center gap-2 mb-4">
                <FileCheck size={18} className="text-primary-brand" />
                Liquidaciones en Espera
              </h2>
              <p className="text-muted text-xs mb-4">
                Planillas con comprobante cargado que requieren verificación de
                movilidad.
              </p>

              {errorMsg && liquidations.length === 0 ? (<p role="alert">No se pudo obtener el listado. Use Actualizar liquidaciones para reintentar.</p>) : liquidations.length === 0 ? (
                <div className="border border-dashed border-gray-200 rounded-xl p-6 text-center bg-gray-50/50">
                  <ShieldCheck
                    className="text-gray-300 mb-2 mx-auto"
                    size={32}
                  />
                  <p className="font-semibold text-gray-500 text-xs">
                    Bandeja de Entrada Limpia
                  </p>
                  <p className="text-muted text-[10px] mt-1">
                    No hay liquidaciones post-viaje esperando auditoría en este
                    momento.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 max-h-96 overflow-y-auto pr-1">
                  {liquidationsPage.rows.map((liq) => (
                    <button
                      key={liq.id}
                      type="button"
                      disabled={approving}
                      aria-pressed={selectedLiq?.id === liq.id}
                      onClick={() => setSelectedLiq(liq)}
                      className={`p-4 rounded-2xl border text-left transition-all ${
                        selectedLiq?.id === liq.id
                          ? 'border-gold bg-gold/5 ring-1 ring-gold/20 shadow-xs'
                          : 'border-gray-150 hover:border-gray-250 bg-white'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <span className="text-[10px] text-gray-400 ">
                          Hoja #{liq.route_sheet_id} · {liq.payment_status === 'en_disputa' ? 'En disputa' : liq.payment_status === 'confirmado_conductor' ? 'Confirmada por conductor' : 'Pendiente de revisión'}
                        </span>
                      </div>
                      <p className="font-bold text-primary text-sm">
                        Destino: {liq.route_sheet.request.destination}
                      </p>
                      <p className="text-muted text-[11px] mt-1">
                        Chofer: {liq.route_sheet.driver.user.first_name}{' '}
                        {liq.route_sheet.driver.user.last_name}
                      </p>
                      <p className="font-bold text-gold-dark text-xs mt-2">
                        Total planilla: ${liq.total_payout.toFixed(2)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
              <Pagination meta={liquidationsPage.meta} onPageChange={liquidationsPage.setPage} />
            </div>
          </div>

          {/* Columna Derecha: Detalle de auditoría */}
          <div className="lg:col-span-2">
            {!selectedLiq ? (
              <div className="h-full flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-2xl p-12 text-center bg-gray-50/50">
                <ShieldCheck className="text-gray-300 mb-4" size={48} />
                <p className="font-semibold text-gray-500">
                  Módulo de Auditoría Financiera
                </p>
                <p className="text-muted text-sm max-w-sm mt-1">
                  Selecciona una planilla del listado de la izquierda para
                  previsualizar los montos, inspeccionar el comprobante y
                  archivar la comisión.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {/* Info Header */}
                <div className="glass-panel p-6 bg-white/50">
                  <h2 className="section-title flex items-center gap-2 mb-6">
                    <User size={18} className="text-primary-brand" />
                    Detalles Generales del Viaje
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-xs flex items-center gap-3">
                      <User className="text-primary-brand" size={16} />
                      <div>
                        <p className="text-gray-400">Conductor</p>
                        <p className="font-bold text-primary">
                          {selectedLiq.route_sheet.driver.user.first_name}{' '}
                          {selectedLiq.route_sheet.driver.user.last_name}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-xs flex items-center gap-3">
                      <Car className="text-primary-brand" size={16} />
                      <div>
                        <p className="text-gray-400">Vehículo Utilizado</p>
                        <p className="font-bold text-primary">
                          {selectedLiq.route_sheet.vehicle.brand} (
                          {selectedLiq.route_sheet.vehicle.plate})
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-xs flex items-center gap-3">
                      <Calendar className="text-primary-brand" size={16} />
                      <div>
                        <p className="text-gray-400">Ruta y Comisión</p>
                        <p className="font-bold text-primary">
                          {selectedLiq.route_sheet.request.origin || '—'} → {selectedLiq.route_sheet.request.destination}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-xs flex items-center gap-3">
                      <DollarSign className="text-primary-brand" size={16} />
                      <div>
                        <p className="text-gray-400">Docente Solicitante</p>
                        <p className="font-bold text-primary">
                          {selectedLiq.route_sheet.request.requester.first_name}{' '}
                          {selectedLiq.route_sheet.request.requester.last_name}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Planilla de Haberes */}
                <div className="glass-panel p-6 bg-white/50">
                  <h2 className="section-title flex items-center gap-2 mb-6">
                    <DollarSign size={18} className="text-primary-brand" />
                    Liquidación Computada
                  </h2>

                  <div className="flex flex-col gap-3 text-sm">
                    {RATE_ROWS.map(([key, label]) => (
                      <div key={key} className="flex justify-between py-2 border-b border-gray-100">
                        <span className="text-gray-500">{label}</span>
                        <span className="font-semibold text-gray-700">
                          {formatRate(selectedLiq[key])}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between py-2 border-b border-gray-100">
                      <span className="text-gray-500">
                        Viáticos de Comisión Exterior
                      </span>
                      <span className="font-bold text-primary ">
                        ${selectedLiq.allowances_amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-gray-100">
                      <span className="text-gray-500">
                        Horas Suplementarias (50%)
                      </span>
                      <span className="font-bold text-primary ">
                        ${selectedLiq.overtime_50_amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-gray-100">
                      <span className="text-gray-500">
                        Horas Extraordinarias (100%)
                      </span>
                      <span className="font-bold text-primary ">
                        ${selectedLiq.overtime_100_amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between py-3 bg-gold/10 px-3 rounded-xl mt-2">
                      <span className="font-bold text-primary">
                        Total Liquidación Conductor
                      </span>
                      <span className="font-black text-gold-dark ">
                        ${selectedLiq.total_payout.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Referencia del comprobante registrada por el backend */}
                <div className="glass-panel p-6 bg-white/50">
                  <h2 className="section-title flex items-center gap-2 mb-4">
                    <FileText size={18} className="text-primary-brand" />
                    Comprobante y observaciones
                  </h2>

                  <div className="border border-gray-200 rounded-2xl p-6 bg-gray-50/50">
                    {(selectedLiq.payment_dispute_reason || selectedLiq.dispute_observation) && (
                      <p className="mb-4 text-sm text-amber-900" role="status">
                        Observación del conductor: {selectedLiq.payment_dispute_reason || selectedLiq.dispute_observation}
                      </p>
                    )}
                    {selectedLiq.payment_receipt_url?.startsWith('DISPUTA:') ? (
                      <p className="text-sm text-amber-900" role="status">
                        Observación del conductor:{' '}
                        {selectedLiq.payment_receipt_url.slice('DISPUTA:'.length).trim()}
                      </p>
                    ) : null}
                    {selectedLiq.payment_receipt_url?.startsWith('comprobantes-compensacion/') ? (
                      <div className="flex flex-col gap-3">
                        <p className="text-sm text-primary">Comprobante de pago adjunto.</p>
                        <Button
                          variant="outline"
                          fullWidth={false}
                          onClick={() => void handleViewReceipt(selectedLiq.route_sheet_id)}
                        >
                          Ver comprobante
                        </Button>
                        {receiptError && (
                          <p className="text-xs text-red-600" role="alert">{receiptError}</p>
                        )}
                        {receiptPreview && receiptPreview.routeSheetId === selectedLiq.route_sheet_id && (
                          receiptPreview.isPdf ? (
                            <iframe
                              title="Comprobante de pago"
                              src={receiptPreview.url}
                              className="w-full h-[480px] rounded-xl border border-gray-200 bg-white"
                            />
                          ) : (
                            <img
                              src={receiptPreview.url}
                              alt="Comprobante de pago"
                              className="max-h-[480px] rounded-xl border border-gray-200 bg-white object-contain"
                            />
                          )
                        )}
                      </div>
                    ) : selectedLiq.payment_receipt_url ? (
                      <p className="text-sm text-primary break-all">
                        Referencia registrada (sin archivo):{' '}
                        {selectedLiq.payment_receipt_url}
                      </p>
                    ) : (
                      <p className="text-sm text-muted" role="status">
                        No hay comprobante registrado.
                      </p>
                    )}
                  </div>
                </div>

                {selectedLiq.payment_status === 'en_disputa' && <p role="status" className="alert alert-warning">Esta liquidación requiere corregir el comprobante antes del cierre. <Link className="underline" to="/app/secretaria/liquidar">Ir a registrar o corregir comprobante</Link>.</p>}
                {/* Acciones de Auditoría */}
                <div className="p-6 rounded-2xl border border-gray-200 bg-white shadow-xs">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <p className="text-xs text-gray-500">
                      Al aprobar la comisión, el estado del viaje pasará a
                      'finalizado', se cerrará el asiento financiero y el
                      conductor quedará disponible para nuevas comisiones.
                    </p>

                    <Button
                      type="button"
                      variant="success"
                      isLoading={approving}
                      fullWidth={false}
                      disabled={selectedLiq.payment_status === 'en_disputa'}
                      onClick={() => { setErrorMsg(null); setPendingApproval(selectedLiq); }}
                      icon={<ShieldCheck size={18} />}
                      className="px-6 py-3 whitespace-nowrap bg-green-600 hover:bg-green-700"
                    >
                      Aprobar y Cerrar Comisión Financiera
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TransportAuditPanelPage;
