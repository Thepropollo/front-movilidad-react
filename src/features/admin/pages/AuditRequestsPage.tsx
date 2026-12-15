import { useEffect, useState, type FormEvent } from 'react';
import Button from '@/components/Button';
import Pagination from '@/components/Pagination';
import { HeroMetricCard } from '@/components/Cards';
import { formatDateTimeReadable } from '@/lib/datetime';
import { auditApi, EMPTY_AUDIT_FILTERS, type AuditFilters, type AuditRequestPage } from '../api';
import { adminErrorMessage } from '../errors';
import AuditRequestDetailModal from '../components/AuditRequestDetailModal';

const METHOD_PILL: Record<string, string> = {
  POST: 'is-info',
  PUT: 'is-warn',
  PATCH: 'is-warn',
  DELETE: 'is-danger',
};

const statusPill = (code: number) => (code >= 500 ? 'is-danger' : code >= 400 ? 'is-warn' : 'is-active');

export default function AuditRequestsPage() {
  const [draft, setDraft] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);
  const [applied, setApplied] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AuditRequestPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    auditApi.list(applied, page)
      .then(({ data }) => {
        if (!active) return;
        setResult(data);
        setError(null);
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
  }, [applied, page]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setApplied(draft);
    setPage(1);
  };

  const clear = () => {
    setLoading(true);
    setDraft(EMPTY_AUDIT_FILTERS);
    setApplied(EMPTY_AUDIT_FILTERS);
    setPage(1);
  };

  const changePage = (next: number) => {
    setLoading(true);
    setPage(next);
  };

  const rows = result?.data ?? [];

  return (
    <section className="module-page">
      <HeroMetricCard
        as="h1"
        badge="Administración"
        title="Auditoría de peticiones"
        description="Registro de peticiones que crean, editan o eliminan datos."
        metricValue={result ? result.total : '—'}
        metricLabel="REGISTROS"
      />

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="sgv-dark-table-card p-6">
        <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Peticiones registradas</h2>
            <p className="text-xs text-slate-500 mt-0.5">Quién cambió qué, cuándo y con qué resultado</p>
          </div>
        </div>

        <form onSubmit={submit} aria-label="Filtros de auditoría">
          <div className="filters-row" style={{ padding: 0, marginBottom: 16 }}>
            <label>
              Método
              <select className="form-select" value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value as AuditFilters['method'] })}>
                <option value="">Todos</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </label>
            <label style={{ flex: '1 1 180px' }}>
              Usuario
              <input type="search" className="form-input" placeholder="Nombre, correo o ID" value={draft.user} onChange={(e) => setDraft({ ...draft, user: e.target.value })} />
            </label>
            <label style={{ flex: '1 1 220px' }}>
              Ruta
              <input type="search" className="form-input" placeholder="Ej. hojas-ruta" value={draft.path} onChange={(e) => setDraft({ ...draft, path: e.target.value })} />
            </label>
            <label>
              Estado
              <select className="form-select" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as AuditFilters['status'] })}>
                <option value="">Todos</option>
                <option value="2xx">2xx</option>
                <option value="4xx">4xx</option>
                <option value="5xx">5xx</option>
              </select>
            </label>
            <label>
              Desde
              <input type="date" className="form-input" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
            </label>
            <label>
              Hasta
              <input type="date" className="form-input" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
            </label>
            <Button type="submit" fullWidth={false}>Buscar</Button>
            <Button type="button" variant="outline" fullWidth={false} onClick={clear}>Limpiar</Button>
          </div>
        </form>

        <div className="sgv-dark-table-wrapper relative">
          <table className="sgv-dark-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Método</th>
                <th>Ruta</th>
                <th>Estado</th>
                <th>IP</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !error && (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500 text-sm" role="status">
                    {loading ? 'Cargando registros…' : 'No hay registros con esos filtros.'}
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap">{formatDateTimeReadable(row.created_at)}</td>
                  <td><span className="font-bold text-slate-900">{row.user_name}</span></td>
                  <td><span className={`sgv-pill-capsule ${METHOD_PILL[row.method] ?? 'is-info'}`}>{row.method}</span></td>
                  <td className="break-all">{row.path}</td>
                  <td><span className={`sgv-pill-capsule ${statusPill(row.status_code)}`}>{row.status_code}</span></td>
                  <td className="text-slate-500">{row.ip_address ?? '—'}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2 justify-end">
                    <button
                      type="button"
                      className="btn-dark-cancel text-xs cursor-pointer whitespace-nowrap"
                      style={{ padding: '6px 12px' }}
                      onClick={() => setSelectedId(row.id)}
                    >
                      Ver<span className="sr-only"> petición {row.id}</span>
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={result} loading={loading} onPageChange={changePage} />
      </div>

      <AuditRequestDetailModal requestId={selectedId} onClose={() => setSelectedId(null)} />
    </section>
  );
}
