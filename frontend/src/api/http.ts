import axios from 'axios';

export const AUTH_TOKEN_STORAGE_KEY = 'farmacia_auth_token';

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      window.dispatchEvent(new Event('auth:unauthorized'));
    }
    return Promise.reject(error);
  },
);

export const getApiErrorMessage = (error: unknown, fallback = 'Ocurrió un error inesperado.'): string => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    if (data?.errors) {
      const firstList = Object.values(data.errors)[0];
      if (firstList && firstList.length > 0) return firstList[0];
    }
    if (data?.message) return data.message;
  }
  return fallback;
};
