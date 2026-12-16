import { useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import { formatDateTimeReadable } from '@/lib/datetime';
import { auditApi, type AuditRequestRecord } from '../api';
import { adminErrorMessage } from '../errors';
import { METHOD_PILL, statusPill } from '../auditPills';
import Skeleton from '@/components/Skeleton';

interface AuditRequestDetailModalProps {
  requestId: number | null;
  onClose: () => void;
}

export default function AuditRequestDetailModal({ requestId, onClose }: AuditRequestDetailModalProps) {
  return (
    <Modal isOpen={requestId !== null} onClose={onClose} title="Detalle de la petición" size="lg">
      {requestId !== null && <AuditRequestDetail key={requestId} requestId={requestId} />}
    </Modal>
  );
}

/** Se monta con key=id, así cada petición empieza con estado limpio. */
function AuditRequestDetail({ requestId }: { requestId: number }) {
  const [detail, setDetail] = useState<AuditRequestRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    auditApi
      .detail(requestId)
      .then(({ data }) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) setError(adminErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestId]);

  if (loading) return <Skeleton label="Cargando detalle…" rows={6} />;
  if (error) return <div className="alert alert-danger" role="alert">{error}</div>;
  if (!detail) return null;

  const fields: [string, React.ReactNode][] = [
    ['Método', <span className={`sgv-pill-capsule ${METHOD_PILL[detail.method] ?? 'is-info'}`}>{detail.method}</span>],
    ['Estado', <span className={`sgv-pill-capsule ${statusPill(detail.status_code)}`}>{detail.status_code}</span>],
    ['Usuario', detail.user_name],
    ['Correo', detail.user_email ?? '—'],
    ['Fecha', formatDateTimeReadable(detail.created_at)],
    ['Duración', detail.duration_ms !== null ? `${detail.duration_ms} ms` : '—'],
    ['IP', detail.ip_address ?? '—'],
  ];

  return (
    <>
      <dl className="trace-meta-grid">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div style={{ gridColumn: '1 / -1' }}>
          <dt>Ruta</dt>
          <dd className="break-all">{detail.path}</dd>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <dt>Navegador (user agent)</dt>
          <dd className="break-all text-sm" style={{ fontWeight: 400 }}>{detail.user_agent ?? '—'}</dd>
        </div>
      </dl>
      <h3 className="text-sm font-bold text-slate-900 mt-6 mb-2">Datos enviados</h3>
      <pre
        tabIndex={0}
        aria-label="Datos enviados en la petición"
        className="bg-slate-50 border border-slate-200 text-slate-800"
        style={{ maxHeight: 320, overflow: 'auto', padding: 12, borderRadius: 8, fontSize: 12, margin: 0 }}
      >
        {JSON.stringify(detail.payload, null, 2)}
      </pre>
    </>
  );
}
