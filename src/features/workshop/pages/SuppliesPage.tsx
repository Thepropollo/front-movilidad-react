import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { modulesApi, type SupplyInventoryRecord, type SupplyPage } from '../../shared/api';
import { adminErrorMessage } from '../../admin/errors';
import HeroMetricCard from '@/components/HeroMetricCard';
import Input from '@/components/Input';
import Pagination from '@/components/Pagination';
import Skeleton from '@/components/Skeleton';
import SupplyEntryModal from '../components/SupplyEntryModal';
import SupplyMovementsModal from '../components/SupplyMovementsModal';
import { formatDateTime, stockStatus } from '../stock';

export default function SuppliesPage() {
  const [result, setResult] = useState<SupplyPage | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ q: '', page: 1 });
  /** null = cerrado; { initial } = tanda abierta. */
  const [entry, setEntry] = useState<{ initial: SupplyInventoryRecord | null } | null>(null);
  const [detail, setDetail] = useState<SupplyInventoryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return modulesApi
      .supplies({ q: query.q || undefined, page: query.page })
      .then(({ data }) => { setError(null); setResult(data); })
      .catch((err: unknown) => setError(adminErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  // Espera a que se deje de escribir antes de consultar.
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim();
      setQuery((current) => (current.q === q ? current : { q, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const open = (initial: SupplyInventoryRecord | null) => {
    setMessage(null);
    setEntry({ initial });
  };

  const supplies = result?.data ?? [];
  const summary = result?.summary ?? { total: 0, agotados: 0, bajos: 0 };

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <HeroMetricCard
        as="h1"
        badge="Taller"
        title="Materiales de taller"
        description="Registre cada tanda que llega al taller y revise cuándo entró y salió cada material."
        metricValue={loading ? '—' : summary.total}
        metricLabel="MATERIALES"
        metricHint={summary.agotados + summary.bajos > 0 ? `${summary.agotados} agotados · ${summary.bajos} con stock bajo` : undefined}
        actionLabel="Registrar ingreso"
        onAction={() => open(null)}
      />

      {message && <div className="alert alert-success" role="status">{message}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="sgv-dark-table-card p-6">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-4">Inventario</h2>
        <Input
          label="Buscar material"
          type="search"
          placeholder="Ej. filtro, aceite"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          icon={<Search size={18} aria-hidden="true" />}
          containerStyle={{ marginBottom: 16 }}
        />
        {loading ? (
          <Skeleton label="Cargando materiales…" rows={5} />
        ) : supplies.length === 0 ? (
          <p className="text-center py-8 text-slate-500 text-sm m-0">
            {search.trim() ? 'No se encontraron materiales con esa búsqueda.' : 'No hay materiales registrados.'}
          </p>
        ) : (
          <div className="sgv-dark-table-wrapper" role="region" aria-label="Inventario de materiales" tabIndex={0}>
            <table className="sgv-dark-table">
              <thead>
                <tr>
                  <th scope="col">Material</th>
                  <th scope="col">Stock</th>
                  <th scope="col">Último ingreso</th>
                  <th scope="col" className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {supplies.map((s) => (
                  <tr key={s.id}>
                    <td className="font-bold text-slate-900">{s.supply_name}</td>
                    <td>
                      {stockStatus(s.current_stock) === 'agotado' ? (
                        <span className="sgv-pill-capsule is-danger">Agotado</span>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-slate-700">
                          <span><strong>{s.current_stock}</strong> {s.measurement_unit}</span>
                          {stockStatus(s.current_stock) === 'bajo' && (
                            <span className="sgv-pill-capsule is-warn">Stock bajo</span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="text-slate-600">{formatDateTime(s.last_entry_at)}</td>
                    <td className="text-right">
                      <div className="inline-flex gap-2 justify-end">
                        <button
                          type="button"
                          className="btn-dark-cancel text-xs cursor-pointer"
                          style={{ padding: '6px 12px' }}
                          onClick={() => setDetail(s)}
                        >
                          Detalle<span className="sr-only"> de {s.supply_name}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-dark-cancel text-xs cursor-pointer"
                          style={{ padding: '6px 12px' }}
                          onClick={() => open(s)}
                        >
                          Ingresar<span className="sr-only"> {s.supply_name}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={result} onPageChange={(page) => setQuery((current) => ({ ...current, page }))} />
      </div>

      {entry && (
        <SupplyEntryModal
          initial={entry.initial}
          onClose={() => setEntry(null)}
          onSaved={(saved) => {
            setEntry(null);
            setMessage(saved);
            void load();
          }}
        />
      )}
      {detail && <SupplyMovementsModal supply={detail} onClose={() => setDetail(null)} />}
    </section>
  );
}
