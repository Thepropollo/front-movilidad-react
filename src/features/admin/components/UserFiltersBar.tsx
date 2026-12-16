import Button from '@/components/Button';
import { ROLE_LABELS, type RoleId } from '@/config/roles';
import type { UserFilters, UserStatusFilter } from '../userFilters';

interface UserFiltersBarProps {
  filters: UserFilters;
  onChange: (next: UserFilters) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
}

const ROLE_OPTIONS = Object.keys(ROLE_LABELS) as RoleId[];

export default function UserFiltersBar({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
}: UserFiltersBarProps) {
  return (
    <div className="filters-row" style={{ padding: 0, marginBottom: 16 }}>
        <label style={{ flex: '1 1 220px' }}>
          Buscar
          <input
            type="search"
            className="form-input"
            placeholder="Nombre, correo o cédula"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
          />
        </label>
        <label>
          Rol
          <select
            className="form-select"
            value={filters.role}
            onChange={(e) => onChange({ ...filters, role: e.target.value as UserFilters['role'] })}
          >
            <option value="todos">Todos</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Estado
          <select
            className="form-select"
            value={filters.status}
            onChange={(e) => onChange({ ...filters, status: e.target.value as UserStatusFilter })}
          >
            <option value="todos">Todos</option>
            <option value="activos">Activos</option>
            <option value="bloqueados">Bloqueados</option>
          </select>
        </label>
        {hasActiveFilters && (
          <Button variant="outline" type="button" fullWidth={false} onClick={onClear}>
            Limpiar filtros
          </Button>
        )}
    </div>
  );
}
