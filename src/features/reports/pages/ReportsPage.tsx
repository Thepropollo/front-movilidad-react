import { useMemo, useState } from 'react';
import { Download, FileBarChart2, FileText } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/services/api';
import { downloadApiFile } from '@/services/download';
import { REQUEST_STATUS_FILTER_OPTIONS, REQUEST_STATUS_LABEL, TRIP_STATUS_LABEL, DRIVER_RESPONSE_LABEL, labelOf } from '@/lib/labels';
import HeroMetricCard from '@/components/HeroMetricCard';
import ResourceCard from '@/components/ResourceCard';
import Modal from '@/components/Modal';
import { formatDateReadable, formatDateTimeReadable } from '@/lib/datetime';

type ReportKind = 'solicitudes' | 'viajes' | 'flota' | 'mensual' | 'aceite' | 'novedades';

type ReportResponse = {
  total?: number;
  generated_at?: string;
  rows?: Array<Record<string, unknown>>;
  summary?: {
    costo_total?: number | string;
    mantenimiento_vencido?: number;
    vencidos?: number;
    km_total?: number;
    por_estado?: Record<string, number>;
  };
  headers?: Array<{ key: string; label: string }>;
};

const ISO_DATE_CELL = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

// Celdas de fecha de las filas del informe: se muestran en formato legible.
function formatCellValue(value: unknown, key?: string): string {
  if (typeof value === 'string' && key === 'estado_viaje') return labelOf(TRIP_STATUS_LABEL, value);
  if (typeof value === 'string' && key === 'respuesta_conductor') return labelOf(DRIVER_RESPONSE_LABEL, value);
  if (typeof value === 'string' && ISO_DATE_CELL.test(value)) {
    return value.length > 10
      ? formatDateTimeReadable(value.replace(' ', 'T'))
      : formatDateReadable(value);
  }
  return String(value ?? '—');
}

// Respaldo si el backend no envía headers: evita mostrar claves crudas como "km_inicio".
const COLUMN_LABELS: Record<string, string> = {
  id: 'No.', fecha: 'Fecha', hora: 'Hora', estado: 'Estado', estado_viaje: 'Estado',
  respuesta_conductor: 'Respuesta', solicitante: 'Solicitante', destino: 'Destino',
  origen: 'Origen', conductor: 'Conductor', placa: 'Placa', matricula: 'Matrícula',
  vehiculo: 'Placa', unidad: 'Unidad', tipo: 'Tipo', facultad: 'Facultad',
  km_inicio: 'Km inicio', km_inicial: 'Km ini', km_fin: 'Km fin', km_final: 'Km fin',
  km_recorrido: 'Km recorrido', km_actual: 'Km actual', proximo_aceite: 'Próximo aceite',
  proximo_cambio: 'Próximo cambio', costo_proyectado: 'Costo', combustible: 'Combustible',
  descripcion: 'Novedades', detalle: 'Detalle', reporta: 'Reporta', autorizado_por: 'Autorizado por',
};

const KIND_META: Record<ReportKind, { code: string; title: string; help: string }> = {
  solicitudes: {
    code: 'PST-01-RPT-SOL',
    title: 'Solicitudes de movilización',
    help: 'Todas las solicitudes y su estado actual.',
  },
  viajes: {
    code: 'PST-01-F-006-RPT',
    title: 'Viajes y hojas de ruta',
    help: 'Viajes realizados con vehículo, chofer y kilometraje.',
  },
  flota: {
    code: 'FLOTA-RPT',
    title: 'Estado de la flota',
    help: 'Vehículos, kilometraje y próximos mantenimientos.',
  },
  mensual: {
    code: 'PAM-04-F-007',
    title: 'Informe mensual de viajes',
    help: 'Resumen mensual para entregar a Dirección.',
  },
  aceite: {
    code: 'CTRL-ACEITE',
    title: 'Cambio de aceite',
    help: 'Vehículos con cambio de aceite vencido o próximo.',
  },
  novedades: {
    code: 'LIBRO-NOVEDADES',
    title: 'Libro de novedades',
    help: 'Averías y novedades reportadas en taller.',
  },
};

async function downloadReport(kind: ReportKind, format: 'csv' | 'pdf', params: URLSearchParams) {
  const next = Object.fromEntries(params.entries());
  await downloadApiFile(`/reportes/${kind}`, `${KIND_META[kind].code}.${format}`, {
    ...next,
    format,
  });
}

export default function ReportsPage() {
  const { user } = useAuth();
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [data, setData] = useState<ReportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const available = useMemo(() => {
    // Reglas espejo de los permisos que exige el backend
    const permissions = user?.permissions ?? [];
    const has = (p: string) => permissions.includes(p);
    const items: Array<{ id: ReportKind; label: string }> = [];
    if (has('informes.ver')) {
      items.push({ id: 'solicitudes', label: KIND_META.solicitudes.title });
      items.push({ id: 'viajes', label: KIND_META.viajes.title });
    }
    if (has('informes.mensual') && has('informes.mensual_oficial')) {
      items.push({ id: 'mensual', label: KIND_META.mensual.title });
    }
    if (has('talleres.gestionar')) {
      items.push({ id: 'aceite', label: KIND_META.aceite.title });
    }
    if (has('talleres.gestionar') || has('conductor.operar')) {
      const label = has('talleres.gestionar') ? KIND_META.novedades.title : 'Mis novedades';
      items.push({ id: 'novedades', label });
    }
    if (has('informes.flota')) {
      items.push({ id: 'flota', label: KIND_META.flota.title });
    }
    // Sin duplicados por seguridad (cada informe aparece una sola vez)
    return items.filter((item, i, arr) => arr.findIndex((x) => x.id === item.id) === i);
  }, [user?.permissions]);

  const current = kind ? KIND_META[kind] : null;

  const selectReport = (id: ReportKind) => {
    if (id !== kind) {
      setKind(id);
      setData(null);
      setError(null);
      setStatus('');
    }
  };

  const load = async () => {
    if (!kind) return;
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await api.get(`/reportes/${kind}`, {
        params: {
          from: from || undefined,
          to: to || undefined,
          status: status || undefined,
        },
      });
      setData(res);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'No se pudo generar el informe.');
    } finally {
      setLoading(false);
    }
  };

  const filterParams = () => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (status) params.set('status', status);
    return params;
  };

  const exportFile = async (format: 'csv' | 'pdf') => {
    if (!kind || exporting) return;
    setExporting(format);
    try {
      await downloadReport(kind, format, filterParams());
    } catch {
      setError(`No se pudo descargar el archivo ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  };

  const rows = data?.rows || [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const columnLabel = (key: string) => data?.headers?.find((header) => header.key === key)?.label
    ?? COLUMN_LABELS[key] ?? key.replaceAll('_', ' ');
  const statusSummary = data?.summary?.por_estado
    ? Object.entries(data.summary.por_estado as Record<string, number>)
    : [];
  const maxStatus = Math.max(1, ...statusSummary.map(([, n]) => Number(n)));

  return (
    <section className="module-page flex flex-col gap-5 p-4 md:p-6 max-w-7xl mx-auto">
      <HeroMetricCard
        as="h1"
        headline="Informes"
        author="Elija un informe, ajuste el período y consulte o descargue el resultado"
        tag={
          current
            ? { icon: <FileBarChart2 size={13} />, label: current.title }
            : { icon: <FileBarChart2 size={13} />, label: 'Seleccione un informe' }
        }
        metricValue={data?.total ?? '—'}
        metricLabel="Registros"
        gradientClass="from-slate-900 via-slate-900 to-slate-800"
      />

      {/* Paso 1: elegir informe */}
      <div className="module-panel">
        <h2 style={{ fontSize: 15, marginBottom: 10 }}>1. Elija un informe</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {available.map((a) => (
            <ResourceCard
              key={a.id}
              title={a.label}
              subtitle={KIND_META[a.id].help}
              icon={<FileText size={18} />}
              badge={kind === a.id ? 'Seleccionado' : undefined}
              className={kind === a.id ? 'border-primary bg-slate-50/70 ring-1 ring-primary' : ''}
              onClick={() => selectReport(a.id)}
            />
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs " role="alert">
          {error}
        </div>
      )}

      {/* Paso 2: período y acciones */}
      {kind && (
        <div className="module-panel report-filters">
          <h2 style={{ fontSize: 15, width: '100%', marginBottom: 4 }}>2. Ajuste el período</h2>
          <label>
            Desde
            <input
              type="date"
              className="form-input"
              value={from}
              onChange={(e) => { setFrom(e.target.value); setData(null); }}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              className="form-input"
              value={to}
              onChange={(e) => { setTo(e.target.value); setData(null); }}
            />
          </label>
          {kind === 'solicitudes' && (
            <label>
              Estado
              <select
                className="form-select"
                value={status}
                onChange={(e) => { setStatus(e.target.value); setData(null); }}
              >
                <option value="">Todos los estados</option>
                {REQUEST_STATUS_FILTER_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void load()}
            disabled={loading}
          >
            <FileBarChart2 size={16} aria-hidden /> {loading ? 'Consultando…' : 'Ver informe'}
          </button>
        </div>
      )}

      {/* Paso 3: resultado y descargas */}
      {kind && data && (
        <div className="module-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 style={{ fontSize: 15 }}>3. Resultado: {data.total ?? rows.length} registro(s)</h2>
            <div className="flex gap-2">
              <button type="button" className="btn btn-outline" onClick={() => setPreviewOpen(true)}>
                <FileText size={16} aria-hidden /> Vista previa
              </button>
              <button type="button" className="btn btn-uleam-sso" onClick={() => void exportFile('pdf')} disabled={exporting !== null}>
                <FileText size={16} aria-hidden /> {exporting === 'pdf' ? 'Generando PDF…' : 'Descargar PDF'}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => void exportFile('csv')} disabled={exporting !== null}>
                <Download size={16} aria-hidden /> {exporting === 'csv' ? 'Generando CSV…' : 'Descargar Excel (CSV)'}
              </button>
            </div>
          </div>

          {data.summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              {data.summary.costo_total != null && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Costo proyectado</span>
                  <strong className="block text-xl">${Number(data.summary.costo_total).toFixed(2)}</strong>
                </div>
              )}
              {data.summary.mantenimiento_vencido != null && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl">
                  <span className="text-xs font-semibold text-amber-600 uppercase">Mantenimiento vencido</span>
                  <strong className="block text-xl">{data.summary.mantenimiento_vencido}</strong>
                </div>
              )}
              {data.summary.vencidos != null && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl">
                  <span className="text-xs font-semibold text-rose-600 uppercase">Aceite vencido</span>
                  <strong className="block text-xl">{data.summary.vencidos}</strong>
                </div>
              )}
              {data.summary.km_total != null && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl">
                  <span className="text-xs font-semibold text-sky-600 uppercase">Km recorridos</span>
                  <strong className="block text-xl">{data.summary.km_total}</strong>
                </div>
              )}
            </div>
          )}

          {statusSummary.length > 0 && (
            <div className="ops-bars" style={{ marginBottom: 16 }}>
              {statusSummary.map(([label, value]) => (
                <div key={label} className="ops-bar-row">
                  <span>{labelOf(REQUEST_STATUS_LABEL, label)}</span>
                  <div className="ops-bar-track">
                    <div
                      className="ops-bar-fill"
                      style={{ width: `${Math.max(6, (Number(value) / maxStatus) * 100)}%` }}
                    />
                  </div>
                  <strong>{String(value)}</strong>
                </div>
              ))}
            </div>
          )}

          {rows.length === 0 ? (
            <p className="ops-muted">No hay registros para el período seleccionado.</p>
          ) : (
            <div className="table-scroll">
              <table className="ops-table">
                <thead>
                  <tr>
                    {columns.map((k) => (
                      <th key={k} scope="col">{columnLabel(k)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      {columns.map((k) => (
                        <td key={k}>{formatCellValue(r[k], k)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!kind && (
        <p className="ops-muted">Seleccione un informe para comenzar.</p>
      )}

      {kind && data && (
        <Modal
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title="Vista previa del informe"
          size="xl"
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setPreviewOpen(false)}>
                Cerrar
              </button>
              <button type="button" className="btn btn-outline" onClick={() => void exportFile('csv')}>
                <Download size={16} aria-hidden /> Descargar Excel (CSV)
              </button>
              <button type="button" className="btn btn-uleam-sso" onClick={() => void exportFile('pdf')}>
                <FileText size={16} aria-hidden /> Descargar PDF
              </button>
            </>
          }
        >
          <div className="report-preview">
            <header className="report-preview-head">
              <div>
                <strong>ULEAM · {current?.title}</strong>
                <div className="ops-muted">Código {current?.code}</div>
              </div>
              <div className="ops-muted">
                {from || to ? `Período: ${formatDateReadable(from)} a ${formatDateReadable(to)}` : 'Todo el período'}
                {status ? ` · Estado: ${labelOf(REQUEST_STATUS_LABEL, status)}` : ''}
              </div>
            </header>

            <p className="ops-muted" style={{ margin: '8px 0' }}>
              Registros: <strong>{data.total ?? rows.length}</strong>
              {data.generated_at ? ` · Generado: ${formatDateTimeReadable(data.generated_at)}` : ''}
            </p>

            {rows.length === 0 ? (
              <p className="ops-muted">No hay registros para el período seleccionado.</p>
            ) : (
              <div className="table-scroll" style={{ overflowY: 'auto', maxHeight: '60vh' }}>
                <table className="ops-table">
                  <thead>
                    <tr>
                      {columns.map((k) => (
                        <th key={k} scope="col">{columnLabel(k)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        {columns.map((k) => (
                          <td key={k}>{formatCellValue(r[k], k)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="ops-muted" style={{ marginTop: 10, fontSize: 12 }}>
              La vista previa muestra los datos del informe. El PDF y el CSV contienen los mismos registros.
            </p>
          </div>
        </Modal>
      )}
    </section>
  );
}
