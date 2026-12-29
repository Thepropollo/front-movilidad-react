import Pagination from '@/components/Pagination';
import { usePaged } from '@/lib/usePaged';
import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileText } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/services/api';
import { downloadApiFile, fetchApiBlob } from '@/services/download';
import { modulesApi } from '../../shared/api';
import Modal from '@/components/Modal';
import ResourceCard from '@/components/ResourceCard';
import { HeroMetricCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';
import { REQUEST_STATUS_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import Skeleton from '@/components/Skeleton';
import { revealOnMount } from '@/lib/reveal';

type Catalog = Record<string, { code: string; label: string }>;

type DocRow = {
  id: number;
  document_type: string;
  source: string;
  request_id: number | null;
  work_order_id: number | null;
  issue_log_id: number | null;
  original_filename: string;
  created_at?: string;
  author?: { first_name: string; last_name: string };
  request?: { destination?: string };
  can_download?: boolean;
};

// Qué vínculo necesita cada formato (espejo de GenerateInstitutionalDocumentAction).
const VINCULOS_POR_FORMATO: Record<string, Array<'request' | 'work' | 'issue'>> = {
  orden_movilizacion: ['request'],
  hoja_ruta: ['request'],
  acta_entrega: ['request'],
  orden_taller: ['work'],
  provision_lubricantes: ['work'],
  libro_novedades: ['issue'],
  informe_mensual: [],
  control_aceite: [],
};

const ETIQUETA_VINCULO: Record<'request' | 'work' | 'issue', string> = {
  request: 'Solicitud',
  work: 'Orden de taller',
  issue: 'Novedad',
};

const DOCUMENT_HELP: Record<string, string> = {
  orden_movilizacion: 'Autoriza el viaje del conductor y del vehículo.',
  hoja_ruta: 'Registra el recorrido, kilometraje y paradas del viaje.',
  acta_entrega: 'Entrega y recepción del vehículo entre patio y chofer.',
  orden_taller: 'Orden de revisión mecánica del vehículo.',
  libro_novedades: 'Averías y novedades reportadas en el vehículo.',
  provision_lubricantes: 'Lubricantes y filtros descontados en una orden de taller.',
  informe_mensual: 'Resumen mensual de viajes para la Dirección.',
  control_aceite: 'Vehículos con cambio de aceite vencido o próximo.',
};

const INFORME_MENSUAL = 'informe_mensual';

const mesActual = () => {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
};

/** Primer y último día del mes (YYYY-MM) para el período del informe. Sin mes, no envía período. */
const periodoDeMes = (mes: string): { from?: string; to?: string } => {
  if (!mes) return {};
  const [anio, numeroMes] = mes.split('-').map(Number);
  const ultimoDia = new Date(anio, numeroMes, 0).getDate();
  return { from: `${mes}-01`, to: `${mes}-${String(ultimoDia).padStart(2, '0')}` };
};

// El backend devuelve PDF desde vista-previa; las imágenes conservan su formato.
const previewFilename = (name: string) =>
  /\.(jpe?g|png)$/i.test(name) ? name : `${name.replace(/\.[^.]+$/, '')}.pdf`;

// responseType blob: el mensaje JSON del backend llega como Blob
const blobErrorMessage = async (err: unknown): Promise<string | undefined> => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  if (!(data instanceof Blob)) return undefined;
  try {
    return JSON.parse(await data.text()).message;
  } catch {
    return undefined;
  }
};

function optionalResource<T>(fallback: T) {
  return (error: unknown): T => {
    if ((error as { response?: { status?: number } }).response?.status === 403) return fallback;
    throw error;
  };
}

export default function InstitutionalDocumentsPage() {
  const { roleIds } = useAuth();
  const [catalog, setCatalog] = useState<Catalog>({});
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [solicitudes, setSolicitudes] = useState<Array<{ id: number; destination: string; status?: string }>>([]);
  const [requestStatusFilter, setRequestStatusFilter] = useState('');
  const [requestDestinationFilter, setRequestDestinationFilter] = useState('');
  const requestStatusOptions = useMemo(
    () =>
      distinctFilterOptions(solicitudes, (s) => s.status, (v) =>
        labelOf(REQUEST_STATUS_LABEL, v)
      ),
    [solicitudes]
  );
  const requestDestinationOptions = useMemo(
    () => distinctFilterOptions(solicitudes, (s) => s.destination),
    [solicitudes]
  );
  const [orders, setOrders] = useState<Array<{ id: number }>>([]);
  const [issues, setIssues] = useState<Array<{ id: number }>>([]);
  const [type, setType] = useState('orden_movilizacion');
  const [requestId, setRequestId] = useState<number | ''>('');
  const [workOrderId, setWorkOrderId] = useState<number | ''>('');
  const [issueLogId, setIssueLogId] = useState<number | ''>('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [genMsg, setGenMsg] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<DocRow | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mes, setMes] = useState(mesActual);
  // Datos que el backend dice que faltan para el formato y vínculo elegidos.
  const [requisitos, setRequisitos] = useState<{ can_generate: boolean; missing: string[] } | null>(null);

  // Ids que el backend puede emitir con el formato elegido; los demás no se ofrecen.
  const [disponibles, setDisponibles] = useState<{ type: string; ids: number[] } | null>(null);

  const isSecretaria = roleIds.includes('secretaria');
  const isMechanic = roleIds.includes('mecanico');
  const isDriver = roleIds.includes('conductor');

  const vinculos = VINCULOS_POR_FORMATO[type] ?? [];
  const usaSolicitud = vinculos.includes('request');
  const usaOrdenTaller = vinculos.includes('work');
  const usaNovedad = vinculos.includes('issue');
  const usaPeriodo = type === INFORME_MENSUAL;

  const idsDisponibles = disponibles?.type === type ? disponibles.ids : [];
  const sinDisponibles = vinculos.length > 0 && disponibles?.type === type && disponibles.ids.length === 0;

  useEffect(() => {
    if ((VINCULOS_POR_FORMATO[type] ?? []).length === 0) return;
    let ignore = false;
    api
      .get('/documentos/disponibles', { params: { type } })
      .then(({ data }) => {
        if (!ignore) setDisponibles({ type, ids: data.ids });
      })
      .catch(() => {
        if (ignore) return;
        setDisponibles(null);
        setGenError('No se pudo consultar qué registros están disponibles. Vuelva a elegir el formato.');
      });
    return () => {
      ignore = true;
    };
  }, [type]);

  const elegirFormato = (key: string) => {
    if (key === type) return;
    setType(key);
    setRequestId('');
    setWorkOrderId('');
    setIssueLogId('');
    setGenMsg(null);
    setGenError(null);
  };

  const allowedTypes = useMemo(() => {
    const keys = Object.keys(catalog);
    if (isSecretaria) return keys;
    return keys.filter((key) => {
      if (['orden_movilizacion', 'hoja_ruta'].includes(key)) return true;
      if (['acta_entrega', 'orden_taller', 'provision_lubricantes', 'control_aceite'].includes(key))
        return isMechanic;
      if (key === 'libro_novedades') return isMechanic || isDriver;
      if (key === 'informe_mensual') return roleIds.includes('gerencia_administrativa');
      return false;
    });
  }, [catalog, isSecretaria, isMechanic, isDriver, roleIds]);

  const load = async () => {
    const [{ data: cat }, { data: list }, solicitudesRes] = await Promise.all([
      api.get('/documentos/catalogo'),
      api.get('/documentos'),
      modulesApi.allSolicitudes().catch(optionalResource({ data: { data: [] } })),
    ]);
    setCatalog(cat || {});
    setDocs(list || []);
    setSolicitudes(solicitudesRes.data.data || []);
    if (isMechanic || isSecretaria) {
      const { data: ot } = await modulesApi.workOrders().catch(optionalResource({ data: [] }));
      setOrders(ot || []);
      const { data: nov } = await modulesApi.listNovelties().catch(optionalResource({ data: { issues: [] } }));
      setIssues(nov?.issues || []);
    }
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/documentos/catalogo'),
      api.get('/documentos'),
      modulesApi.allSolicitudes().catch(optionalResource({ data: { data: [] } })),
    ])
      .then(async ([{ data: cat }, { data: list }, solicitudesRes]) => {
        if (ignore) return;
        setCatalog(cat || {});
        setDocs(list || []);
        setSolicitudes(solicitudesRes.data.data || []);
        if (isMechanic || isSecretaria) {
          const { data: ot } = await modulesApi.workOrders().catch(optionalResource({ data: [] }));
          if (ignore) return;
          setOrders(ot || []);
          const { data: nov } = await modulesApi.listNovelties().catch(optionalResource({ data: { issues: [] } }));
          if (ignore) return;
          setIssues(nov?.issues || []);
        }
      })
      .catch(() => {
        if (!ignore) {
          setLoadFailed(true);
          setError('No se pudieron cargar los documentos. Sus registros se conservan; vuelva a intentar.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [isMechanic, isSecretaria]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Vínculo obligatorio sin elegir: se avisa sin consultar al backend.
  const vinculoFaltante = (VINCULOS_POR_FORMATO[type] ?? []).find(
    (v) => ({ request: requestId, work: workOrderId, issue: issueLogId })[v] === ''
  );
  const requisitosVigentes = vinculoFaltante
    ? { can_generate: false, missing: [ETIQUETA_VINCULO[vinculoFaltante]] }
    : requisitos;

  useEffect(() => {
    if (vinculoFaltante) return;
    let ignore = false;
    const vinculosFormato = VINCULOS_POR_FORMATO[type] ?? [];
    api
      .get('/documentos/requisitos', {
        params: {
          type,
          request_id: vinculosFormato.includes('request') ? requestId || undefined : undefined,
          work_order_id: vinculosFormato.includes('work') ? workOrderId || undefined : undefined,
          issue_log_id: vinculosFormato.includes('issue') ? issueLogId || undefined : undefined,
          ...(type === INFORME_MENSUAL ? periodoDeMes(mes) : {}),
        },
      })
      .then(({ data }) => {
        if (!ignore) setRequisitos(data);
      })
      .catch((e: unknown) => {
        if (ignore) return;
        const message = (e as { response?: { data?: { message?: string } } }).response?.data?.message;
        setRequisitos({ can_generate: false, missing: [message || 'verificar el documento'] });
      });
    return () => {
      ignore = true;
    };
  }, [type, requestId, workOrderId, issueLogId, vinculoFaltante, mes]);

  const retryLoad = async () => {
    setLoading(true);
    setLoadFailed(false);
    setError(null);
    try {
      await load();
    } catch {
      setLoadFailed(true);
      setError('No se pudieron cargar los documentos. Sus registros se conservan; vuelva a intentar.');
    } finally {
      setLoading(false);
    }
  };

  const openDocument = async (doc: DocRow) => {
    if (!doc.can_download) return;
    setError(null);
    setBusy(true);
    try {
      const blob = await fetchApiBlob(`/documentos/${doc.id}/vista-previa`, 150_000);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setActive(doc);
    } catch (err: unknown) {
      setError((await blobErrorMessage(err)) || 'No se pudo visualizar el documento.');
    } finally {
      setBusy(false);
    }
  };

  const downloadById = async (id: number, filename: string) => {
    await downloadApiFile(`/documentos/${id}/archivo`, filename);
  };

  const downloadPdf = async (id: number, filename: string) => {
    setError(null);
    setBusy(true);
    try {
      await downloadApiFile(`/documentos/${id}/vista-previa`, previewFilename(filename), undefined, 150_000);
    } catch (err: unknown) {
      setError((await blobErrorMessage(err)) || 'No se pudo descargar el documento.');
    } finally {
      setBusy(false);
    }
  };

  const shareById = async (id: number, filename: string) => {
    const name = previewFilename(filename);
    const blob = await fetchApiBlob(`/documentos/${id}/vista-previa`, 150_000);
    const file = new File([blob], name, {
      type: blob.type || 'application/pdf',
    });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return;
    }
    await downloadApiFile(`/documentos/${id}/vista-previa`, name, undefined, 150_000);
    setMsg('Documento descargado. Puede compartirlo desde su dispositivo.');
  };

  const generate = async () => {
    setBusy(true);
    setGenMsg(null);
    setGenError(null);
    try {
      const { data } = await api.post('/documentos/generar', {
        type,
        request_id: usaSolicitud ? requestId || undefined : undefined,
        work_order_id: usaOrdenTaller ? workOrderId || undefined : undefined,
        issue_log_id: usaNovedad ? issueLogId || undefined : undefined,
        ...(usaPeriodo ? periodoDeMes(mes) : {}),
      });
      setGenMsg('Documento guardado. Puede descargar el original o abrir la vista en PDF.');
      try {
        await load();
      } catch {
        setError('El documento se guardó, pero no se pudo actualizar la lista. Recargue la página.');
      }
      if (data.document) await openDocument(data.document);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      setGenError(
        err.response?.data?.message ||
          Object.values(err.response?.data?.errors || {}).flat()[0] ||
          'No se pudo generar el PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const closePreview = () => {
    setActive(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const docsPage = usePaged(docs);

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6" aria-labelledby="docs-title">
      <HeroMetricCard
        as="h1"
        badge="Documentos"
        badgeVariant="indigo"
        title="Documentos oficiales"
        description="Elija un formato, genérelo con los datos de la solicitud y descárguelo. Los documentos generados quedan registrados para verificación."
        metricValue={loading || loadFailed ? '—' : String(docs.length)}
        metricLabel="DOCUMENTOS ARCHIVADOS"
      />

      {msg && (
        <div key={msg} ref={revealOnMount} className="alert alert-success" role="status">
          {msg}
        </div>
      )}
      {error && (
        <div key={error} ref={revealOnMount} className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {busy && (
        <p role="status" aria-live="polite" className="alert alert-info">
          Preparando documento… La conversión a PDF puede tardar hasta dos minutos.
        </p>
      )}

      {/* Formatos disponibles para su rol: una tarjeta por formato del catálogo */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 my-2">
        {allowedTypes.map((key) => (
          <ResourceCard
            key={key}
            title={catalog[key]?.label || key}
            subtitle={DOCUMENT_HELP[key] || 'Formato institucional'}
            icon={<FileText size={18} />}
            badge={catalog[key]?.code}
            className={type === key ? 'border-2 border-primary bg-primary/5 ring-1 ring-primary' : ''}
            onClick={() => elegirFormato(key)}
          />
        ))}
      </div>

      <div className="module-panel report-filters">
        {catalog[type] && (
          <p className="font-semibold" style={{ flexBasis: '100%' }}>
            Formato: {catalog[type].label}
          </p>
        )}
        <label htmlFor="doc-request" style={{ flex: '1 1 260px', maxWidth: 420 }}>
          Solicitud
          <p className="ops-muted text-xs">
            {usaSolicitud ? 'Requerida para este formato.' : 'No aplica a este formato.'}
          </p>
          <SearchableSelect
            id="doc-request"
            value={requestId}
            placeholder="—"
            clearable
            disabled={!usaSolicitud}
            filters={[
              { key: 'estado', label: 'Estado', options: requestStatusOptions, value: requestStatusFilter, onChange: setRequestStatusFilter },
              { key: 'destino', label: 'Destino', options: requestDestinationOptions, value: requestDestinationFilter, onChange: setRequestDestinationFilter },
            ]}
            onChange={setRequestId}
            options={solicitudes.filter((s) => idsDisponibles.includes(s.id)).map((s) => ({
              value: s.id,
              label: `#${s.id} · ${s.destination}`,
              filterValues: { estado: s.status, destino: s.destination },
            }))}
          />
        </label>
        {(isMechanic || isSecretaria) && (
          <>
            <label htmlFor="doc-ot" style={{ flex: '1 1 260px', maxWidth: 420 }}>
              Orden de taller
              <p className="ops-muted text-xs">
                {usaOrdenTaller ? 'Requerida para este formato.' : 'No aplica a este formato.'}
              </p>
              <SearchableSelect
                id="doc-ot"
                value={workOrderId}
                placeholder="—"
                clearable
                disabled={!usaOrdenTaller}
                onChange={setWorkOrderId}
                options={orders.filter((o) => idsDisponibles.includes(o.id)).map((o) => ({
                  value: o.id,
                  label: `OT #${o.id}`,
                }))}
              />
            </label>
            <label htmlFor="doc-issue" style={{ flex: '1 1 260px', maxWidth: 420 }}>
              Novedad
              <p className="ops-muted text-xs">
                {usaNovedad ? 'Requerida para este formato.' : 'No aplica a este formato.'}
              </p>
              <SearchableSelect
                id="doc-issue"
                value={issueLogId}
                placeholder="—"
                clearable
                disabled={!usaNovedad}
                onChange={setIssueLogId}
                options={issues.filter((i) => idsDisponibles.includes(i.id)).map((i) => ({
                  value: i.id,
                  label: `Nov. #${i.id}`,
                }))}
              />
            </label>
          </>
        )}
        {usaPeriodo && (
          <label htmlFor="doc-mes" style={{ flex: '1 1 200px', maxWidth: 260 }}>
            Mes del informe
            <p className="ops-muted text-xs">Viajes con salida en este mes.</p>
            <input
              id="doc-mes"
              type="month"
              className="form-input"
              value={mes}
              required
              onChange={(e) => setMes(e.target.value)}
            />
          </label>
        )}
        {genMsg && (
          <div className="alert alert-success" role="status" style={{ flexBasis: '100%' }}>
            {genMsg}
          </div>
        )}
        {genError && (
          <div className="alert alert-danger" role="alert" style={{ flexBasis: '100%' }}>
            {genError}
          </div>
        )}
        {sinDisponibles && (
          <div className="alert alert-info" role="status" style={{ flexBasis: '100%' }}>
            No hay registros con los datos completos para este formato.
          </div>
        )}
        {!sinDisponibles && requisitosVigentes && !requisitosVigentes.can_generate && (
          <div className="alert alert-danger" role="status" style={{ flexBasis: '100%' }}>
            No se puede generar este formato. Falta: {requisitosVigentes.missing.join(', ')}.
          </div>
        )}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void generate()}
          disabled={busy || loading || loadFailed || (requisitosVigentes !== null && !requisitosVigentes.can_generate)}
        >
          <FileText size={16} />{' '}
          {busy ? 'Generando…' : catalog[type] ? `Generar ${catalog[type].label}` : 'Generar y revisar'}
        </button>
      </div>

      <div className="sgv-table-card" style={{ marginTop: 20 }}>
        {loading ? (
          <Skeleton label="Cargando documentos…" rows={5} />
        ) : loadFailed ? (
          <div className="p-8 text-center text-slate-700 text-sm">
            <p>No fue posible consultar el archivo de documentos.</p>
            <button type="button" className="btn btn-secondary mt-3" onClick={() => void retryLoad()}>
              Reintentar carga
            </button>
          </div>
        ) : docs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            Aún no hay documentos emitidos o archivados en el repositorio.
          </div>
        ) : (
          <>
          <div className="table-scroll">
            <table className="sgv-table">
              <caption className="sr-only">
                Documentos institucionales emitidos o archivados
              </caption>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Formato Institucional</th>
                  <th scope="col">Solicitud Vinculada</th>
                  <th scope="col" className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {docsPage.rows.map((d) => {
                  return (
                    <tr key={d.id}>
                      <td className="font-semibold text-slate-800">#{d.id}</td>
                      <td>
                        <span className="font-semibold text-primary block">
                          {catalog[d.document_type]?.label || 'Formato institucional'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {catalog[d.document_type]?.code || 'DOC-ULEAM'}
                        </span>
                      </td>
                      <td>
                        {d.request_id ? (
                          <div>
                            <span className="font-medium text-slate-800">
                              #{d.request_id}
                            </span>
                            {d.request?.destination && (
                              <span className="text-xs text-slate-500 block">
                                {d.request.destination}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {!d.can_download && <span className="text-xs text-slate-500">Sin archivo disponible</span>}
                          {d.can_download && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              aria-label={`Descargar original de ${d.original_filename}`}
                              disabled={busy}
                              onClick={() => void downloadById(d.id, d.original_filename).catch(() =>
                                setError('No se pudo descargar el original. Intente nuevamente.')
                              )}
                            >
                              <Download size={13} aria-hidden /> Original
                            </button>
                          )}
                          {d.can_download && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`Ver ${d.original_filename}`}
                              disabled={busy}
                              onClick={() => void openDocument(d)}
                            >
                              <Eye size={13} aria-hidden /> Ver
                            </button>
                          )}
                          {d.can_download && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`Descargar PDF de ${d.original_filename}`}
                              disabled={busy}
                              onClick={() => void downloadPdf(d.id, d.original_filename)}
                            >
                              <Download size={13} aria-hidden /> PDF
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination meta={docsPage.meta} onPageChange={docsPage.setPage} />
          </>
        )}
      </div>

      <Modal
        isOpen={!!active}
        onClose={closePreview}
        title="Vista del documento"
        size="xl"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={closePreview}>
              Cerrar
            </button>
            {active && (
              <>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    void downloadById(active.id, active.original_filename).catch(() =>
                      setError('No se pudo descargar el documento.')
                    )
                  }
                >
                  <Download size={16} /> Descargar original
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => void downloadPdf(active.id, active.original_filename)}
                >
                  <Download size={16} /> Descargar PDF
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    void shareById(active.id, active.original_filename).catch(() =>
                      setError('No se pudo compartir el documento.')
                    )
                  }
                >
                  Compartir
                </button>
              </>
            )}
          </>
        }
      >
        <div className="sign-desk">
          <div className="sign-preview">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="Vista previa del documento"
                className="w-full h-full min-h-[520px] border-0"
              />
            ) : (
              <Skeleton label="Cargando documento…" rows={10} />
            )}
          </div>
          <aside className="sign-side">
            <p>Si la vista aparece en blanco, use Descargar para abrir el PDF en su lector de documentos.</p>
            <p className="ops-muted">
              {catalog[active?.document_type || '']?.label || 'Documento'} ·{' '}
              {active?.request_id ? `Solicitud #${active.request_id}${active.request?.destination ? ` · ${active.request.destination}` : ''}`
                : active?.work_order_id ? `Orden de taller #${active.work_order_id}`
                : active?.issue_log_id ? `Novedad #${active.issue_log_id}`
                : 'Documento general'}
            </p>
          </aside>
        </div>
      </Modal>
    </section>
  );
}
