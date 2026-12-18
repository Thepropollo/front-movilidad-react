import { useEffect, useState } from 'react';
import { PlusCircle, Save } from 'lucide-react';
import { modulesApi, type ConsumptionCategory } from '../../shared/api';
import { adminErrorMessage } from '../errors';
import Skeleton from '@/components/Skeleton';

type Draft = { name: string; km_per_gallon: string };

const EMPTY_DRAFT: Draft = { name: '', km_per_gallon: '' };

export default function ConsumptionCategories() {
  const [categories, setCategories] = useState<ConsumptionCategory[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [newCategory, setNewCategory] = useState(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toDraft = (c: ConsumptionCategory): Draft => ({ name: c.name, km_per_gallon: String(c.km_per_gallon) });

  useEffect(() => {
    let ignore = false;
    modulesApi
      .consumptionCategories()
      .then(({ data }) => {
        if (ignore) return;
        setCategories(data);
        setDrafts(Object.fromEntries(data.map((c) => [c.id, toDraft(c)])));
      })
      .catch((err: unknown) => {
        if (!ignore) setError(adminErrorMessage(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  /** Sin id crea la categoría; con id la actualiza. */
  const save = async (draft: Draft, id?: number) => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const body = { name: draft.name.trim(), km_per_gallon: Number(draft.km_per_gallon) };
      const { data } = id
        ? await modulesApi.updateConsumptionCategory(id, body)
        : await modulesApi.createConsumptionCategory(body);
      setCategories((current) =>
        id ? current.map((c) => (c.id === id ? data.category : c)) : [...current, data.category],
      );
      setDrafts((current) => ({ ...current, [data.category.id]: toDraft(data.category) }));
      if (!id) setNewCategory(EMPTY_DRAFT);
      setMessage(data.message);
    } catch (err: unknown) {
      setError(adminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const row = (key: string, draft: Draft, onChange: (draft: Draft) => void, id?: number) => (
    <form
      key={key}
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save(draft, id);
      }}
    >
      <label className="flex-1 min-w-40 text-xs font-semibold text-slate-700">
        {id ? 'Categoría' : 'Nueva categoría'}
        <input
          className="form-input text-xs w-full mt-1"
          value={draft.name}
          maxLength={60}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          required
        />
      </label>
      <label className="w-32 text-xs font-semibold text-slate-700">
        km por galón
        <input
          className="form-input text-xs w-full mt-1"
          type="number"
          min="1"
          max="200"
          step="0.01"
          value={draft.km_per_gallon}
          onChange={(event) => onChange({ ...draft, km_per_gallon: event.target.value })}
          required
        />
      </label>
      <button
        type="submit"
        className="btn btn-primary text-xs uppercase tracking-wider px-3 py-2 flex items-center gap-1.5"
        disabled={saving}
      >
        {id ? <Save size={14} aria-hidden /> : <PlusCircle size={14} aria-hidden />}
        <span>{id ? 'Guardar' : 'Agregar'}</span>
        {id && <span className="sr-only"> {draft.name}</span>}
      </button>
    </form>
  );

  return (
    <div className="module-panel shadow-sm border border-slate-200 rounded-xl p-5">
      <div className="mb-4 border-b border-slate-100 pb-3">
        <p className="text-xs uppercase tracking-wider font-semibold text-slate-500 m-0">Abastecimiento</p>
        <h2 className="text-lg font-bold text-slate-900 m-0 mt-0.5">Categorías de Consumo</h2>
        <p className="ops-muted text-xs mt-1 m-0">
          Kilómetros por galón de cada tipo de vehículo. Se usan para calcular los vales de combustible.
        </p>
      </div>
      {message && <div className="alert alert-success" role="status">{message}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {loading ? (
        <Skeleton label="Cargando categorías…" rows={4} />
      ) : (
        <div className="flex flex-col gap-3">
          {categories.map((c) =>
            row(String(c.id), drafts[c.id] ?? toDraft(c), (draft) => setDrafts((current) => ({ ...current, [c.id]: draft })), c.id),
          )}
          {row('new', newCategory, setNewCategory)}
        </div>
      )}
    </div>
  );
}
