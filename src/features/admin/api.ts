import type { PaginationMeta } from '@/components/Pagination';
import api from '@/services/api';

export interface AdminRoleRecord {
  id?: number;
  name: string;
  label: string;
  description?: string;
  permissions?: string[];
}

export interface AdminPermissionRecord {
  key: string;
  label: string;
  description: string;
  group: string;
}

export interface AdminUserRecord {
  id: number;
  name: string;
  email: string;
  national_id?: string | null;
  first_name: string;
  last_name: string;
  faculty_institution?: string | null;
  job_title?: string | null;
  is_active: boolean;
  roles: Array<{ name: string }>;
}

export interface AdminUserPayload {
  name: string;
  email: string;
  password: string;
  job_title: string;
  national_id?: string;
  faculty_institution?: string;
  roles: string[];
}

export interface AdminUserUpdatePayload {
  first_name?: string;
  last_name?: string;
  email?: string;
  national_id?: string;
  faculty_institution?: string;
  job_title?: string;
  is_active?: boolean;
  roles?: string[];
}

export const adminApi = {
  listUsers: (params: { page: number; search?: string; role?: string; status?: string }) =>
    api.get<
      PaginationMeta & { data: AdminUserRecord[]; summary: { total: number; activos: number } }
    >('/admin/usuarios', { params }),
  listRoles: () => api.get<AdminRoleRecord[]>('/admin/roles'),
  listPermissions: () => api.get<AdminPermissionRecord[]>('/admin/permisos'),
  createUser: (body: AdminUserPayload) =>
    api.post<{ message?: string; user?: AdminUserRecord }>('/admin/usuarios', body),
  updateUser: (id: number, body: AdminUserUpdatePayload) =>
    api.patch<{ message?: string; user?: AdminUserRecord }>(`/admin/usuarios/${id}`, body),
  resetPassword: (id: number) =>
    api.post<{ message?: string }>(`/admin/usuarios/${id}/restablecer-contrasena`),
  updateRolePermissions: (roleId: number, permissions: string[]) =>
    api.put<{ message?: string; role?: AdminRoleRecord }>(`/admin/roles/${roleId}/permisos`, {
      permissions,
    }),
};

export type AuditMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface AuditRequestRecord {
  id: number;
  user_id: number | null;
  user_name: string;
  user_email: string | null;
  method: AuditMethod;
  path: string;
  status_code: number;
  ip_address: string | null;
  user_agent: string | null;
  payload: Record<string, unknown> | null;
  duration_ms: number | null;
  created_at: string;
}

export interface AuditRequestPage extends PaginationMeta {
  data: AuditRequestRecord[];
}

export interface AuditFilters {
  method: AuditMethod | '';
  user: string;
  path: string;
  status: '' | '2xx' | '4xx' | '5xx';
  from: string;
  to: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  method: '',
  user: '',
  path: '',
  status: '',
  from: '',
  to: '',
};

export const auditApi = {
  list: (filters: AuditFilters, page: number) => {
    const params = Object.fromEntries(
      Object.entries({ ...filters, page }).filter(([, value]) => value !== ''),
    );
    return api.get<AuditRequestPage>('/auditoria/peticiones', { params });
  },
  detail: (id: number) => api.get<AuditRequestRecord>(`/auditoria/peticiones/${id}`),
};
