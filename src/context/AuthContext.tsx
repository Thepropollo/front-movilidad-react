import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import api from '../services/api';
import { normalizeRoles, type RoleId } from '../config/roles';

export interface RoleRef {
  id: number;
  name: string;
  description: string;
}

export interface User {
  id: number;
  national_id: string;
  first_name: string;
  last_name: string;
  email: string;
  faculty_institution: string;
  role_id: number | null;
  role?: RoleRef | null;
  roles?: RoleRef[];
  permissions?: string[];
  must_change_password?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  roleIds: RoleId[];
  login: (email: string, password: string) => Promise<User>;
  register: (data: Record<string, unknown>) => Promise<void>;
  logout: () => Promise<void>;
  fetchCurrentUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);

  const roleIds = normalizeRoles(user?.role, user?.roles);

  // Lets the 401 handler record whose page it saved (see services/api.ts).
  useEffect(() => {
    if (!user) return;
    try {
      sessionStorage.setItem('auth_user_id', String(user.id));
    } catch {
      // Without storage the saved page is simply not resumed.
    }
  }, [user]);

  const logoutState = useCallback(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_data');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const initializeAuth = async () => {
      const storedToken = localStorage.getItem('access_token');
      // Retire persisted profile data from previous versions of the app.
      localStorage.removeItem('user_data');
      if (!storedToken) {
        setLoading(false);
        return;
      }

      setToken(storedToken);

      try {
        // La fuente de verdad de roles es siempre /me (no localStorage).
        const response = await api.get('/me');
        const freshUser = response.data.data as User;
        setUser(freshUser);
      } catch (error: unknown) {
        const status = (error as { response?: { status?: number } }).response?.status;
        if (status === 401 || status === 403) logoutState();
        else setAuthError(true);
      }

      setLoading(false);
    };

    void initializeAuth();
  }, [logoutState]);

  const login = async (email: string, password: string): Promise<User> => {
    setLoading(true);
    try {
      const response = await api.post('/login', { email, password });
      const { access_token, user: loggedUser } = response.data.data;

      localStorage.setItem('access_token', access_token);

      setToken(access_token);
      setUser(loggedUser);
      return loggedUser as User;
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      throw new Error(
        err.response?.data?.message || 'Error al iniciar sesión',
        { cause: error }
      );
    } finally {
      setLoading(false);
    }
  };

  const register = async (data: Record<string, unknown>) => {
    setLoading(true);
    try {
      const response = await api.post('/register', data);
      const { access_token, user: registeredUser } = response.data.data;

      localStorage.setItem('access_token', access_token);

      setToken(access_token);
      setUser(registeredUser);
    } catch (error: unknown) {
      const err = error as {
        response?: {
          data?: { message?: string; errors?: Record<string, string[]> };
        };
      };
      const errors = err.response?.data?.errors;
      const message = err.response?.data?.message || 'Error en el registro';
      if (errors) {
        const errorList = Object.values(errors).flat().join(', ');
        throw new Error(`${message}: ${errorList}`, { cause: error });
      }
      throw new Error(message, { cause: error });
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await api.post('/logout');
    } catch {
      // ignore
    } finally {
      logoutState();
      setLoading(false);
    }
  };

  const fetchCurrentUser = async () => {
    try {
      const response = await api.get('/me');
      const currentUser = response.data.data;
      setUser(currentUser);
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 401 || status === 403) logoutState();
      else setAuthError(true);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        loading,
        roleIds,
        login,
        register,
        logout,
        fetchCurrentUser,
      }}
    >
      {authError ? (
        <main className="module-page p-6 max-w-2xl mx-auto">
          <h1>No se pudo comprobar su sesión</h1>
          <p role="alert">El servicio no responde. Sus datos se conservan y el acceso queda pendiente de verificación.</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reintentar conexión
          </button>
        </main>
      ) : children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- hooks are not components and share this context.
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
};
