import type { AdminUserRecord, AdminUserUpdatePayload } from './api';

export interface UserProfileForm {
  first_name: string;
  last_name: string;
  email: string;
  national_id: string;
  job_title: string;
  faculty_institution: string;
}

/** Envía únicamente los campos editables modificados y conserva el identificador provisional si queda vacío. */
export function userProfileChanges(user: AdminUserRecord, form: UserProfileForm): AdminUserUpdatePayload {
  const payload: AdminUserUpdatePayload = {};
  for (const key of ['first_name', 'last_name', 'email', 'national_id', 'job_title', 'faculty_institution'] as const) {
    const value = form[key].trim();
    if (value !== (user[key] || '') && !(key === 'national_id' && !value)) payload[key] = value;
  }
  return payload;
}
