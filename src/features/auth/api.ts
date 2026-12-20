import api from '@/services/api';

export interface ChangePasswordPayload {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export const authApi = {
  changePassword: (body: ChangePasswordPayload) =>
    api.post<{ message?: string }>('/cambiar-contrasena', body),
};
