import { ROLE_ALIASES, ROLE_LABELS } from '@/config/roles';
import type { AdminRoleRecord } from '../api';

const PLATFORM_ORDER = Object.keys(ROLE_LABELS);

interface RoleCheckboxListProps {
  legend: string;
  roles: AdminRoleRecord[];
  selected: string[];
  onToggle: (name: string) => void;
  /** Devuelve una nota si el rol no se puede cambiar; la casilla queda deshabilitada. */
  lockedNote?: (name: string) => string | null;
}

export default function RoleCheckboxList({ legend, roles, selected, onToggle, lockedNote }: RoleCheckboxListProps) {
  // El backend convierte cada alias (chofer, rector…) en su rol base: solo se ofrece el rol base.
  const options = roles.filter((r) => !(r.name in ROLE_ALIASES));
  const platform = PLATFORM_ORDER.map((name) => options.find((r) => r.name === name)).filter(
    (r): r is AdminRoleRecord => r !== undefined,
  );
  const signers = options.filter((r) => !PLATFORM_ORDER.includes(r.name));

  const renderRole = (role: AdminRoleRecord) => {
    const note = lockedNote?.(role.name) ?? null;
    return (
      <label key={role.name} className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          className="w-4 h-4"
          checked={selected.includes(role.name)}
          disabled={note !== null}
          onChange={() => onToggle(role.name)}
        />
        {role.label}
        {note && <span className="text-xs text-slate-500">({note})</span>}
      </label>
    );
  };

  return (
    <>
      <fieldset className="form-group">
        <legend className="form-label">{legend}</legend>
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">{platform.map(renderRole)}</div>
      </fieldset>
      {signers.length > 0 && (
        <fieldset className="form-group">
          <legend className="form-label">Firmas de documentos</legend>
          <p className="text-xs text-slate-500 mt-0 mb-2">
            Solo habilitan la firma en documentos institucionales; no dan acceso a pantallas.
          </p>
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">{signers.map(renderRole)}</div>
        </fieldset>
      )}
    </>
  );
}
