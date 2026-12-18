import { useEffect, useState } from 'react';
import { modulesApi, type SupplyInventoryRecord, type SupplyMovement } from '../../shared/api';
import { adminErrorMessage } from '../../admin/errors';
import Input from '@/components/Input';
import Modal from '@/components/Modal';
import Pagination, { type PaginationMeta } from '@/components/Pagination';
import Skeleton from '@/components/Skeleton';
import { formatDateTime } from '../stock';

export default function SupplyMovementsModal({ supply, onClose }: { supply: SupplyInventoryRecord; onClose: () => void }) {
  const [filters, setFilters] = useState({ type: '', from: '', to: '', page: 1 });
  const [result, setResult] = useState<(PaginationMeta & { data: SupplyMovement[] }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filtered = !!(filters.type || filters.from || filters.to);

  useEffect(() => {
    let ignore = false;
    const { type, from, to, page } = filters;
    modulesApi
      .supplyMovements(supply.id, { type: type || undefined, from: from || undefined, to: to || undefined, page })
      .then(({ data }) => {
        if (ignore) return;
        setResult(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(adminErrorMessage(err));
      });
    return () => {
      ignore = true;
    };
  }, [supply.id, filters]);

  const change = (next: Partial<typeof filters>) => setFilters((f) => ({ ...f, page: 1, ...next }));
  const rows = result?.data;

  return (
    <Modal isOpen onClose={onClose} title={supply.supply_name} size="lg">
      <p className="text-sm text-slate-700 mt-0">
        En stock: <strong>{supply.current_stock}</strong> {supply.measurement_unit}
      </p>
      <div className="grid gap-x-3 sm:grid-cols-3">
        <div className="form-group">
          <label className="form-label" htmlFor="movement-type">Movimiento</label>
          <select
            id="movement-type"
            className="form-input"
            value={filters.type}
            onChange={(event) => change({ type: event.target.value })}
          >
            <option value="">Todos</option>
            <option value="ingreso">Ingresos</option>
            <option value="salida">Salidas</option>
          </select>
        </div>
        <Input
          label="Desde"
          type="date"
          max={filters.to || undefined}
          value={filters.from}
          onChange={(event) => change({ from: event.target.value })}
        />
        <Input
          label="Hasta"
          type="date"
          min={filters.from || undefined}
          value={filters.to}
          onChange={(event) => change({ to: event.target.value })}
        />
      </div>
      {error ? (
        <div className="alert alert-danger" role="alert">{error}</div>
      ) : !rows ? (
        <Skeleton label="Cargando movimientos…" rows={4} />
      ) : rows.length === 0 ? (
        <p className="text-slate-500 text-sm m-0">
          {filtered ? 'Nada con ese filtro.' : 'Todavía no hay ingresos ni salidas registrados.'}
        </p>
      ) : (
        <div className="sgv-dark-table-wrapper" role="region" aria-label="Movimientos del material" tabIndex={0}>
          <table className="sgv-dark-table">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Movimiento</th>
                <th scope="col" className="text-right">Cantidad</th>
                <th scope="col">Quién</th>
                <th scope="col">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  <td>{formatDateTime(row.date)}</td>
                  <td>
                    <span className={`sgv-pill-capsule ${row.type === 'ingreso' ? 'is-active' : 'is-info'}`}>
                      {row.type === 'ingreso' ? 'Ingreso' : 'Salida'}
                    </span>
                  </td>
                  <td className="text-right font-bold">
                    {row.type === 'ingreso' ? '+' : '−'}
                    {row.quantity}
                  </td>
                  <td>{row.person || '—'}</td>
                  <td>{row.detail || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!error && <Pagination meta={result} onPageChange={(page) => change({ page })} />}
    </Modal>
  );
}
