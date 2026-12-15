import type { RoleId } from '@/config/roles';
import { normalizeSearchText } from '@/lib/search';
import type { AdminUserRecord } from './api';

export type UserStatusFilter = 'todos' | 'activos' | 'bloqueados';

export interface UserFilters {
  /** Texto libre: busca en nombre, correo y cédula (si viene en la respuesta). */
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

/**
 * Filtra usuarios en el cliente (la API devuelve la lista completa sin paginar).
 * La búsqueda ignora mayúsculas y tildes; cada palabra del texto debe aparecer
 * en algún campo (nombre, correo o cédula).
 */
export function filterUsers(users: AdminUserRecord[], filters: UserFilters): AdminUserRecord[] {
  const terms = normalizeSearchText(filters.search).trim().split(/\s+/).filter(Boolean);

  return users.filter((user) => {
    if (filters.status === 'activos' && !user.is_active) return false;
    if (filters.status === 'bloqueados' && user.is_active) return false;
    if (filters.role !== 'todos' && !user.roles.some((r) => r.name === filters.role)) return false;
    if (terms.length === 0) return true;

    const fields = [user.name, user.email, user.national_id ?? ''].map(normalizeSearchText);
    return terms.every((term) => fields.some((field) => field.includes(term)));
  });
}
