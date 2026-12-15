import { useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import { formatDateTimeReadable } from '@/lib/datetime';
import { auditApi, type AuditRequestRecord } from '../api';
import { adminErrorMessage } from '../errors';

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

  if (loading) return <p role="status">Cargando detalle…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!detail) return null;

  return (
    <>
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px', margin: 0 }}>
        <dt>Método</dt>
        <dd>{detail.method}</dd>
        <dt>Ruta</dt>
        <dd>{detail.path}</dd>
        <dt>Estado</dt>
        <dd>{detail.status_code}</dd>
        <dt>Usuario</dt>
        <dd>{detail.user_name}</dd>
        <dt>Correo</dt>
        <dd>{detail.user_email ?? '—'}</dd>
        <dt>Fecha</dt>
        <dd>{formatDateTimeReadable(detail.created_at)}</dd>
        <dt>IP</dt>
        <dd>{detail.ip_address ?? '—'}</dd>
        <dt>User agent</dt>
        <dd>{detail.user_agent ?? '—'}</dd>
        <dt>Duración</dt>
        <dd>{detail.duration_ms !== null ? `${detail.duration_ms} ms` : '—'}</dd>
      </dl>
      <h3>Payload</h3>
      <pre
        tabIndex={0}
        aria-label="Payload de la petición"
        style={{ maxHeight: 320, overflow: 'auto', padding: 12, borderRadius: 8, fontSize: 12 }}
      >
        {JSON.stringify(detail.payload, null, 2)}
      </pre>
    </>
  );
}
