import axios from 'axios';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** Consulta de fondo: un 403 no debe mostrar el aviso global de permisos. */
    silentForbidden?: boolean;
  }
}

const baseURL = import.meta.env.VITE_API_BASE_URL?.trim();

if (!baseURL) {
  throw new Error(
    'VITE_API_BASE_URL debe configurarse antes de iniciar la aplicación.'
  );
}

const api = axios.create({
  baseURL,
  timeout: 20_000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    // A 401 only means "session expired" for a request that carried a session;
    // on /login or /register it means wrong credentials, and the form shows that.
    const url = String(error?.config?.url ?? '');
    const hadSession =
      Boolean(error?.config?.headers?.Authorization) &&
      !['/login', '/register'].includes(url);
    if (status === 401 && hadSession && typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('user_data');
      if (!window.location.pathname.startsWith('/login')) {
        try {
          sessionStorage.setItem(
            'auth_redirect_to',
            window.location.pathname.startsWith('/') &&
              !window.location.pathname.startsWith('//')
              ? window.location.pathname
              : '/app'
          );
          // Only the same account may resume this page; another user starts at their own home.
          sessionStorage.setItem('auth_redirect_owner', sessionStorage.getItem('auth_user_id') ?? '');
          sessionStorage.setItem(
            'auth_notice',
            'Tu sesión venció. Inicia sesión para continuar.'
          );
        } catch {
          // Continue to login even when browser storage is unavailable.
        }
        window.location.assign('/login');
      }
    } else if (
      status === 403 &&
      !error.config?.silentForbidden &&
      typeof window !== 'undefined' &&
      error.response?.data?.code !== 'password_change_required'
    ) {
      window.dispatchEvent(new CustomEvent('app:forbidden'));
    }
    return Promise.reject(error);
  }
);

export default api;
