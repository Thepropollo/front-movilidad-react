import axios from 'axios';

const FALLBACK = 'No se pudo completar la operación. Intente nuevamente.';

/** Extrae un mensaje en español desde la respuesta de error del backend. */
export function adminErrorMessage(err: unknown): string {
  if (!axios.isAxiosError(err)) return FALLBACK;
  const data = err.response?.data as
    | { message?: string; errors?: Record<string, string[]> }
    | undefined;
  const firstFieldError = data?.errors
    ? Object.values(data.errors).flat()[0]
    : undefined;
  if (firstFieldError) return firstFieldError;
  if (data?.message) return data.message;
  if (err.response?.status === 403) return 'No tiene permiso para realizar esta acción.';
  if (err.response?.status === 404) return 'El usuario no existe o fue eliminado.';
  if (err.response?.status === 422) return 'Revise los datos ingresados.';
  return FALLBACK;
}
