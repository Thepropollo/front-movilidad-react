import api from '@/services/api';
import { collectPages } from './collectPages';

export async function getAllRequestPages<T>(params: Record<string, string> = {}) {
  const data = await collectPages<T>(async (page) => {
    const response = await api.get<{ data: T[]; last_page: number }>('/solicitudes', { params: { ...params, per_page: 100, page } });
    return response.data;
  });
  return { data: { data } };
}
