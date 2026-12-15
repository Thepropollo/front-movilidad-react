import Button from '@/components/Button';
import { ROLE_LABELS, type RoleId } from '@/config/roles';
import type { UserFilters, UserStatusFilter } from '../userFilters';

interface UserFiltersBarProps {
  filters: UserFilters;
  onChange: (next: UserFilters) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
  visibleCount: number;
  totalCount: number;
}

const ROLE_OPTIONS = Object.keys(ROLE_LABELS) as RoleId[];

export default function UserFiltersBar({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
  visibleCount,
  totalCount,
}: UserFiltersBarProps) {
  return (
    <div className="module-panel">
      {/* padding propio del panel; evita doble margen y que el botón haga wrap en 1280px */}
      <div className="filters-row" style={{ padding: 0, marginBottom: 0 }}>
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
        <p role="status" aria-live="polite" style={{ margin: 0, alignSelf: 'center', fontSize: 13 }}>
          Mostrando {visibleCount} de {totalCount} {totalCount === 1 ? 'usuario' : 'usuarios'}
        </p>
        {hasActiveFilters && (
          <Button variant="outline" type="button" fullWidth={false} onClick={onClear}>
            Limpiar filtros
          </Button>
        )}
      </div>
    </div>
  );
}
