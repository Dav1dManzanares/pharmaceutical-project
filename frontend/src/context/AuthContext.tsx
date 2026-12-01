import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  getMeRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
  type LoginPayload,
  type RegisterPayload,
  type RegisterResponse,
} from '../api/auth.api';
import { AUTH_TOKEN_STORAGE_KEY } from '../api/http';
import { Rol, type UserDTO } from '../types';

export const getHomeRouteByRole = (rol: Rol): string => {
  switch (rol) {
    case Rol.ADMIN_SISTEMA:
      return '/panel/usuarios';
    case Rol.PROPIETARIO:
      return '/panel/productos';
    case Rol.EMPLEADO:
      return '/panel/pedidos';
    case Rol.CLIENTE:
    default:
      return '/';
  }
};

interface AuthContextValue {
  user: UserDTO | null;
  token: string | null;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<UserDTO>;
  register: (payload: RegisterPayload) => Promise<RegisterResponse>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(AUTH_TOKEN_STORAGE_KEY),
  );
  const [loading, setLoading] = useState<boolean>(Boolean(token));

  const refreshUser = useCallback(async () => {
    const savedToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (!savedToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const { user: currentUser } = await getMeRequest();
      setUser(currentUser);
      setToken(savedToken);
    } catch {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setToken(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const login = async (payload: LoginPayload): Promise<UserDTO> => {
    const response = await loginRequest(payload);
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, response.token);
    setToken(response.token);
    setUser(response.user);
    return response.user;
  };

  const register = async (payload: RegisterPayload): Promise<RegisterResponse> => {
    return registerRequest(payload);
  };

  const logout = async (): Promise<void> => {
    try {
      if (localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)) {
        await logoutRequest();
      }
    } catch {
      // Aunque el token ya haya expirado, limpiamos sesión localmente
    } finally {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
};
