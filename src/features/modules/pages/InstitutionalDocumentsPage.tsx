import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileUp, FileText, PenLine } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/services/api';
import { downloadApiFile, fetchApiBlob } from '@/services/download';
import { modulesApi } from '../api';
import Modal from '@/components/Modal';
import ResourceCard from '@/components/ResourceCard';
import { HeroMetricCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';
import { REQUEST_STATUS_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import Skeleton from '@/components/Skeleton';

type Catalog = Record<string, { code: string; label: string }>;

type SignatureSlot = {
  slot: string;
  label: string;
  signed: boolean;
  signer?: string | null;
  signed_at?: string | null;
  can_sign: boolean;
  valid?: boolean | null;
  fingerprint?: string | null;
};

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
  signature_slots?: SignatureSlot[];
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
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [genMsg, setGenMsg] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [attachMsg, setAttachMsg] = useState<string | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<DocRow | null>(null);
  const [mode, setMode] = useState<'view' | 'sign'>('view');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [signSlot, setSignSlot] = useState('');
  const [signOk, setSignOk] = useState(false);

  const isSecretaria = roleIds.includes('secretaria');
  const isMechanic = roleIds.includes('mecanico');
  const isDriver = roleIds.includes('conductor');

  const allowedTypes = useMemo(() => {
    const keys = Object.keys(catalog);
    if (isSecretaria) return keys;
    return keys.filter((key) => {
      if (['orden_movilizacion', 'hoja_ruta'].includes(key)) return true;
      if (['acta_entrega', 'orden_taller', 'provision_lubricantes', 'control_aceite'].includes(key))
        return isMechanic;
      if (key === 'libro_novedades') return isMechanic || isDriver;
      if (key === 'informe_mensual') return roleIds.includes('vicerrector');
      return false;
    });
  }, [catalog, isSecretaria, isMechanic, isDriver, roleIds]);

  const load = async () => {
    const [{ data: cat }, { data: list }, solicitudesRes] = await Promise.all([
      api.get('/documentos/catalogo'),
      api.get('/documentos'),
      modulesApi.listSolicitudes().catch(() => ({ data: { data: [] } })),
    ]);
    setCatalog(cat || {});
    setDocs(list || []);
    setSolicitudes(solicitudesRes.data.data || []);
    if (isMechanic || isSecretaria) {
      const { data: ot } = await modulesApi.workOrders().catch(() => ({ data: [] }));
      setOrders(ot || []);
      const { data: nov } = await modulesApi.listNovelties().catch(() => ({ data: { issues: [] } }));
      setIssues(nov?.issues || []);
    }
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/documentos/catalogo'),
      api.get('/documentos'),
      modulesApi.listSolicitudes().catch(() => ({ data: { data: [] } })),
    ])
      .then(async ([{ data: cat }, { data: list }, solicitudesRes]) => {
        if (ignore) return;
        setCatalog(cat || {});
        setDocs(list || []);
        setSolicitudes(solicitudesRes.data.data || []);
        if (isMechanic || isSecretaria) {
          const { data: ot } = await modulesApi.workOrders().catch(() => ({ data: [] }));
          if (ignore) return;
          setOrders(ot || []);
          const { data: nov } = await modulesApi.listNovelties().catch(() => ({ data: { issues: [] } }));
          if (ignore) return;
          setIssues(nov?.issues || []);
        }
      })
      .catch(() => {
        if (!ignore) setError('No se pudieron cargar documentos.');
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

  const fetchBlob = async (id: number) => {
    return fetchApiBlob(`/documentos/${id}/archivo`);
  };

  const openDocument = async (doc: DocRow, nextMode: 'view' | 'sign') => {
    if (!doc.can_download) return;
    setError(null);
    setBusy(true);
    try {
      const blob = await fetchApiBlob(`/documentos/${doc.id}/vista-previa`);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setActive(doc);
      setMode(nextMode);
      const first = (doc.signature_slots || []).find((s) => s.can_sign);
      setSignSlot(first?.slot || '');
      setSignOk(false);
    } catch (err: unknown) {
      // responseType blob: el mensaje JSON del backend (422) llega como Blob
      const data = (err as { response?: { data?: unknown } }).response?.data;
      let apiMessage: string | undefined;
      if (data instanceof Blob) {
        try {
          apiMessage = JSON.parse(await data.text()).message;
        } catch {
          apiMessage = undefined;
        }
      }
      setError(apiMessage || 'No se pudo visualizar el documento.');
    } finally {
      setBusy(false);
    }
  };

  const downloadById = async (id: number, filename: string) => {
    await downloadApiFile(`/documentos/${id}/archivo`, filename);
  };

  const shareById = async (id: number, filename: string) => {
    const blob = await fetchBlob(id);
    const file = new File([blob], filename, {
      type: blob.type || 'application/pdf',
    });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
    await downloadById(id, filename);
    setMsg('Documento descargado. Puede compartirlo desde su dispositivo.');
  };

  const generate = async () => {
    setBusy(true);
    setGenMsg(null);
    setGenError(null);
    try {
      const { data } = await api.post('/documentos/generar', {
        type,
        request_id: requestId || undefined,
        work_order_id: workOrderId || undefined,
        issue_log_id: issueLogId || undefined,
      });
      setGenMsg('Documento listo. Revíselo y firme encima si le corresponde.');
      await load();
      if (data.document) {
        const canSign = (data.document.signature_slots || []).some(
          (s: SignatureSlot) => s.can_sign
        );
        await openDocument(data.document, canSign ? 'sign' : 'view');
      }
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

  const upload = async () => {
    setAttachMsg(null);
    setAttachError(null);
    if (!file) {
      setAttachError('Seleccione el PDF o imagen escaneada.');
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append('type', type);
      body.append('file', file);
      if (requestId) body.append('request_id', String(requestId));
      if (workOrderId) body.append('work_order_id', String(workOrderId));
      if (issueLogId) body.append('issue_log_id', String(issueLogId));
      const { data } = await api.post('/documentos/adjuntar', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setAttachMsg(data.message);
      setFile(null);
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setAttachError(err.response?.data?.message || 'No se pudo adjuntar.');
    } finally {
      setBusy(false);
    }
  };

  const closePreview = () => {
    setActive(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const submitSign = async () => {
    if (!active) return;
    if (!signSlot) {
      setError('Seleccione el espacio de firma.');
      return;
    }
    if (!signOk) {
      setError('Debe aceptar que revisó el documento.');
      return;
    }
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      const { data } = await api.post(`/documentos/${active.id}/firmar`, {
        slot: signSlot,
        declaration: true,
      });
      setMsg(data.message);
      closePreview();
      await load();
    } catch (e: unknown) {
      const err = e as {
        response?: { data?: { message?: string; errors?: Record<string, string[]> } };
      };
      setError(
        err.response?.data?.message ||
          Object.values(err.response?.data?.errors || {}).flat()[0] ||
          'No se pudo firmar el documento.'
      );
    } finally {
      setBusy(false);
    }
  };

  const canSignActive = (active?.signature_slots || []).some((s) => s.can_sign);

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6" aria-labelledby="docs-title">
      <HeroMetricCard
        badge="Documentos"
        badgeVariant="indigo"
        title="Documentos oficiales y firmas"
        description="Elija un formato, genérelo con los datos de la solicitud y fírmelo. Los documentos firmados quedan registrados para verificación."
        metricValue={String(docs.length)}
        metricLabel="DOCUMENTOS ARCHIVADOS"
      />

      {msg && (
        <div className="alert alert-success" role="status">
          {msg}
        </div>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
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
            onClick={() => setType(key)}
          />
        ))}
      </div>

      <div className="module-panel report-filters">
        {catalog[type] && (
          <p className="font-semibold" style={{ flexBasis: '100%' }}>
            Formato: {catalog[type].label}
          </p>
        )}
        <label htmlFor="doc-request">
          Solicitud
          <p className="ops-muted text-xs">Opcional. Solo se usa si el formato lo necesita.</p>
          <SearchableSelect
            id="doc-request"
            value={requestId}
            placeholder="—"
            clearable
            filters={[
              { key: 'estado', label: 'Estado', options: requestStatusOptions, value: requestStatusFilter, onChange: setRequestStatusFilter },
              { key: 'destino', label: 'Destino', options: requestDestinationOptions, value: requestDestinationFilter, onChange: setRequestDestinationFilter },
            ]}
            onChange={setRequestId}
            options={solicitudes.map((s) => ({
              value: s.id,
              label: `#${s.id} · ${s.destination}`,
              filterValues: { estado: s.status, destino: s.destination },
            }))}
          />
        </label>
        {(isMechanic || isSecretaria) && (
          <>
            <label htmlFor="doc-ot">
              Orden de taller
              <p className="ops-muted text-xs">Opcional. Solo se usa si el formato lo necesita.</p>
              <SearchableSelect
                id="doc-ot"
                value={workOrderId}
                placeholder="—"
                clearable
                onChange={setWorkOrderId}
                options={orders.map((o) => ({
                  value: o.id,
                  label: `OT #${o.id}`,
                }))}
              />
            </label>
            <label htmlFor="doc-issue">
              Novedad
              <p className="ops-muted text-xs">Opcional. Solo se usa si el formato lo necesita.</p>
              <SearchableSelect
                id="doc-issue"
                value={issueLogId}
                placeholder="—"
                clearable
                onChange={setIssueLogId}
                options={issues.map((i) => ({
                  value: i.id,
                  label: `Nov. #${i.id}`,
                }))}
              />
            </label>
          </>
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
        <button type="button" className="btn btn-primary" onClick={() => void generate()} disabled={busy}>
          <FileText size={16} />{' '}
          {busy ? 'Generando…' : catalog[type] ? `Generar ${catalog[type].label}` : 'Generar y revisar'}
        </button>
      </div>

      <div className="module-panel" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginBottom: 8 }}>Adjuntar escaneado</h2>
        <p className="ops-muted" style={{ marginBottom: 12 }}>
          Si ya está firmado en papel o con certificado ULEAM, súbalo aquí.
        </p>
        <div className="report-filters">
          <label htmlFor="doc-scan">
            Archivo PDF o imagen
          </label>
          <input
            id="doc-scan"
            type="file"
            accept="application/pdf,image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {attachMsg && (
            <div className="alert alert-success" role="status" style={{ flexBasis: '100%' }}>
              {attachMsg}
            </div>
          )}
          {attachError && (
            <div className="alert alert-danger" role="alert" style={{ flexBasis: '100%' }}>
              {attachError}
            </div>
          )}
          <button type="button" className="btn btn-uleam-sso" onClick={() => void upload()} disabled={busy}>
            <FileUp size={16} /> Archivar
          </button>
        </div>
      </div>

      <div className="sgv-table-card" style={{ marginTop: 20 }}>
        {loading ? (
          <Skeleton label="Cargando documentos…" rows={5} />
        ) : docs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            Aún no hay documentos emitidos o archivados en el repositorio.
          </div>
        ) : (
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
                  <th scope="col">Firmas Digitales</th>
                  <th scope="col" className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => {
                  const slots = d.signature_slots || [];
                  const signedCount = slots.filter((s) => s.signed).length;
                  const canSign = slots.some((s) => s.can_sign);
                  return (
                    <tr key={d.id}>
                      <td className="font-semibold text-slate-800">#{d.id}</td>
                      <td>
                        <span className="font-semibold text-primary block">
                          {catalog[d.document_type]?.label || d.document_type}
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
                      <td>
                        {slots.length === 0 ? (
                          <span className="text-slate-500">—</span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-700">
                                {signedCount}/{slots.length}
                              </span>
                              <span
                                className={`sgv-badge ${
                                  signedCount === slots.length
                                    ? 'is-ok'
                                    : signedCount > 0
                                    ? 'is-gold'
                                    : 'is-warn'
                                }`}
                              >
                                {signedCount === slots.length
                                  ? 'Completado'
                                  : 'Firmas pendientes'}
                              </span>
                            </div>
                            <span className="text-xs text-slate-500 break-words">
                              {slots
                                .map((s) =>
                                  s.signed
                                    ? `${s.label}: ${s.signer ?? 'firmado'}${s.valid ? ' ✓' : ''}`
                                    : `${s.label}: pendiente`
                                )
                                .join(' · ')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {d.can_download && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`Ver ${d.original_filename}`}
                              onClick={() => void openDocument(d, 'view')}
                            >
                              <Eye size={13} aria-hidden /> Ver
                            </button>
                          )}
                          {canSign && (
                            <button
                              type="button"
                              className="btn btn-gold"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`Firmar ${d.original_filename}`}
                              onClick={() => void openDocument(d, 'sign')}
                            >
                              <PenLine size={13} aria-hidden /> Firmar
                            </button>
                          )}
                          {d.can_download && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`Descargar PDF de ${d.original_filename}`}
                              onClick={() =>
                                void downloadById(d.id, d.original_filename).catch(() =>
                                  setError('No se pudo descargar el documento.')
                                )
                              }
                            >
                              <Download size={13} aria-hidden /> PDF
                            </button>
                          )}
                          {d.can_download && (d.signature_slots || []).some((s) => s.signed) && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`Constancia de firmas de ${d.original_filename}`}
                              onClick={() =>
                                void downloadApiFile(
                                  `/documentos/${d.id}/constancia-firmas`,
                                  `constancia-firmas-${d.id}.pdf`
                                ).catch(() => setError('No se pudo descargar la constancia de firmas.'))
                              }
                            >
                              <Download size={13} aria-hidden /> Constancia de firmas
                            </button>
                          )}
                          {d.can_download && (d.signature_slots || []).some((s) => s.signed) && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13, width: 'auto' }}
                              aria-label={`PDF firmado para imprimir de ${d.original_filename}`}
                              onClick={() =>
                                void downloadApiFile(
                                  `/documentos/${d.id}/paquete-firmado`,
                                  `paquete-firmado-${d.id}.pdf`
                                ).catch(() => setError('No se pudo descargar el PDF firmado para imprimir.'))
                              }
                            >
                              <Download size={13} aria-hidden /> PDF firmado para imprimir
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
        )}
      </div>

      <Modal
        isOpen={!!active}
        onClose={closePreview}
        title={mode === 'sign' ? 'Revisar y firmar' : 'Vista del documento'}
        size="xl"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={closePreview}>
              Cerrar
            </button>
            {canSignActive && mode !== 'sign' && (
              <button type="button" className="btn btn-uleam-sso" onClick={() => setMode('sign')}>
                <PenLine size={16} /> Pasar a firmar
              </button>
            )}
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
                  <Download size={16} /> Descargar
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
            {mode === 'sign' && (
              <button type="button" className="btn btn-primary" onClick={() => void submitSign()} disabled={busy}>
                <PenLine size={16} /> Aceptar y firmar
              </button>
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
            <p className="ops-muted">
              {catalog[active?.document_type || '']?.label || 'Documento'} ·{' '}
              {active?.request?.destination || 'Sin solicitud'}
            </p>
            <ul className="sign-slots">
              {(active?.signature_slots || []).map((slot) => (
                <li key={slot.slot} className={slot.signed ? 'is-signed' : ''}>
                  <strong>{slot.label}</strong>
                  <span>{slot.signed ? slot.signer : 'Pendiente'}</span>
                </li>
              ))}
            </ul>
            {mode === 'sign' && (
              <>
                {error && (
                  <div className="alert alert-danger" role="alert">
                    {error}
                  </div>
                )}
                <label className="form-label" htmlFor="sign-slot">
                  Firmar como
                  <SearchableSelect
                    id="sign-slot"
                    value={signSlot}
                    placeholder="Seleccione…"
                    onChange={setSignSlot}
                    options={(active?.signature_slots || [])
                      .filter((s) => s.can_sign)
                      .map((s) => ({ value: s.slot, label: s.label }))}
                  />
                </label>
                <p className="ops-muted">
                  Al aceptar, el documento queda firmado con un código QR de esta cuenta.
                  No hace falta dibujar ni volver a escribir la contraseña.
                </p>
                <label className="sign-check">
                  <input
                    type="checkbox"
                    checked={signOk}
                    onChange={(e) => setSignOk(e.target.checked)}
                  />
                  Revisé el documento y acepto firmarlo con mi cuenta.
                </label>
              </>
            )}
          </aside>
        </div>
      </Modal>
    </section>
  );
}
