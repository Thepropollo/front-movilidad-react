import type { RoleId } from '@/config/roles';

export type UserStatusFilter = 'todos' | 'activos' | 'bloqueados';

export interface UserFilters {
  /** Texto libre: busca en nombre, correo y cédula */
  search: string;
  role: RoleId | 'todos';
  status: UserStatusFilter;
}

export const EMPTY_USER_FILTERS: UserFilters = {
  search: '',
  role: 'todos',
  status: 'todos',
};

export function hasActiveUserFilters(filters: UserFilters): boolean {
  return filters.search.trim() !== '' || filters.role !== 'todos' || filters.status !== 'todos';
}
