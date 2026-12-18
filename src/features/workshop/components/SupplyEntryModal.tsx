import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PlusCircle, Trash2 } from 'lucide-react';
import { modulesApi, type SupplyEntryLine, type SupplyInventoryRecord } from '../../shared/api';
import { adminErrorMessage } from '../../admin/errors';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Modal from '@/components/Modal';

const UNITS = ['Unidad', 'Litro', 'Galón', 'Juego', 'Libra'];

interface Row {
  key: number;
  name: string;
  unit: string;
  quantity: string;
}

interface Props {
  /** Material con el que arranca la tanda (botón "Ingresar" de la tabla). */
  initial: SupplyInventoryRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Una tanda de ingreso: varias líneas, de materiales existentes o nuevos. */
export default function SupplyEntryModal({ initial, onClose, onSaved }: Props) {
  const nextKey = useRef(1);
  const [rows, setRows] = useState<Row[]>([{ key: 0, name: initial?.supply_name ?? '', unit: '', quantity: '' }]);
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Coincidencias ya consultadas; se pide al servidor solo lo que se va escribiendo.
  const [matches, setMatches] = useState<SupplyInventoryRecord[]>(initial ? [initial] : []);
  const [typed, setTyped] = useState('');
  const search = async (name: string) => {
    const { data } = await modulesApi.supplies({ q: name, per_page: 100 });
    setMatches((current) => [...new Map([...current, ...data.data].map((s) => [s.id, s])).values()]);
    return data.data;
  };
  useEffect(() => {
    if (typed.trim().length < 2) return;
    const timer = setTimeout(() => void search(typed.trim()).catch(() => undefined), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  // El Modal enfoca su primer control (cerrar); esto corre después y lleva el cursor al primer dato que falta.
  const firstField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => firstField.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const find = (name: string, list = matches) =>
    list.find((s) => s.supply_name.toLowerCase() === name.trim().toLowerCase());
  const update = (key: number, change: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const names = rows.map((row) => row.name.trim().toLowerCase());
    const repeated = rows.find((_, i) => names.indexOf(names[i]) !== i);
    if (repeated) {
      setError(`"${repeated.name.trim()}" está dos veces en la lista; junte las cantidades.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // Se confirma contra el servidor, por si se envía antes de que llegue la búsqueda.
      const found = (await Promise.all(rows.map((row) => search(row.name.trim())))).flat();
      const items: SupplyEntryLine[] = rows.map((row) => {
        const existing = find(row.name, found);
        const quantity = Number(row.quantity);
        return existing
          ? { supply_id: existing.id, quantity }
          : { supply_name: row.name.trim(), measurement_unit: row.unit.trim(), quantity };
      });
      const { data } = await modulesApi.createSupplyEntry({ reference: reference.trim() || undefined, items });
      onSaved(data.message);
    } catch (err: unknown) {
      setError(adminErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Registrar ingreso de materiales"
      size="xl"
      footer={
        <>
          <Button variant="secondary" type="button" fullWidth={false} onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="supply-entry-form" fullWidth={false} disabled={saving}>
            {rows.length === 1 ? 'Registrar ingreso' : `Registrar ${rows.length} materiales`}
          </Button>
        </>
      }
    >
      <form id="supply-entry-form" onSubmit={(event) => void submit(event)}>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <Input
          label="Proveedor o factura (opcional)"
          placeholder="Ej. Factura 001-234, Lubricantes Manta"
          maxLength={100}
          value={reference}
          onChange={(event) => setReference(event.target.value)}
        />

        <ul className="list-none m-0 p-0 divide-y divide-slate-200 border-y border-slate-200">
          {rows.map((row, index) => {
            const existing = find(row.name);
            const quantity = Number(row.quantity);
            const hint = !row.name.trim()
              ? 'Elija de la lista o escriba uno nuevo.'
              : existing
                ? `Hay ${existing.current_stock} ${existing.measurement_unit}${quantity > 0 ? `, quedará en ${existing.current_stock + quantity}` : ''}.`
                : 'Material nuevo: indique su unidad.';
            return (
              <li key={row.key} className="py-3">
                <div className="grid gap-x-3 sm:grid-cols-[minmax(0,1fr)_8rem_9rem_auto] items-end">
                  <Input
                    ref={index === 0 && !initial ? firstField : undefined}
                    label={`Material ${index + 1}`}
                    list="supply-names"
                    autoComplete="off"
                    maxLength={100}
                    value={row.name}
                    onChange={(event) => {
                      update(row.key, { name: event.target.value });
                      setTyped(event.target.value);
                    }}
                    required
                  />
                  <Input
                    ref={index === 0 && initial ? firstField : undefined}
                    label="Cantidad"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100000}
                    value={row.quantity}
                    onChange={(event) => update(row.key, { quantity: event.target.value })}
                    required
                  />
                  <Input
                    label="Unidad"
                    list="supply-units"
                    maxLength={20}
                    value={existing?.measurement_unit ?? row.unit}
                    onChange={(event) => update(row.key, { unit: event.target.value })}
                    disabled={!!existing}
                    required
                  />
                  <button
                    type="button"
                    className="btn-dark-cancel cursor-pointer mb-4 disabled:opacity-40"
                    style={{ padding: '10px 12px' }}
                    aria-label={`Quitar material ${index + 1}`}
                    disabled={rows.length === 1}
                    onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </div>
                <p className="text-xs text-slate-500 m-0" aria-live="polite">{hint}</p>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          className="btn-dark-cancel text-xs cursor-pointer mt-3 inline-flex items-center gap-1.5"
          style={{ padding: '8px 12px' }}
          disabled={rows.length >= 50}
          onClick={() =>
            setRows((current) => [...current, { key: nextKey.current++, name: '', unit: '', quantity: '' }])
          }
        >
          <PlusCircle size={14} aria-hidden /> Agregar otro material
        </button>

        <datalist id="supply-names">
          {matches.map((s) => (
            <option key={s.id} value={s.supply_name} />
          ))}
        </datalist>
        <datalist id="supply-units">
          {UNITS.map((unit) => (
            <option key={unit} value={unit} />
          ))}
        </datalist>
      </form>
    </Modal>
  );
}
