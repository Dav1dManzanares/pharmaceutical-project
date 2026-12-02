import type { AuthResponseDTO, UserDTO } from '../types';
import { http } from './http';

export interface RegisterPayload {
  nombre: string;
  correo: string;
  telefono: string;
  contrasena: string;
}

export interface RegisterResponse {
  message: string;
  user: UserDTO;
  devVerificationLink?: string;
}

export interface LoginPayload {
  correo: string;
  contrasena: string;
  mantenerSesion?: boolean;
}

export const registerRequest = async (payload: RegisterPayload): Promise<RegisterResponse> => {
  const { data } = await http.post<RegisterResponse>('/auth/register', payload);
  return data;
};

export const verifyEmailRequest = async (token: string): Promise<{ message: string }> => {
  const { data } = await http.get<{ message: string }>(`/auth/verify-email/${token}`);
  return data;
};

export const resendVerificationRequest = async (
  correo: string,
): Promise<{ message: string; devVerificationLink?: string }> => {
  const { data } = await http.post<{ message: string; devVerificationLink?: string }>(
    '/auth/resend-verification',
    { correo },
  );
  return data;
};

export const loginRequest = async (payload: LoginPayload): Promise<AuthResponseDTO> => {
  const { data } = await http.post<AuthResponseDTO>('/auth/login', payload);
  return data;
};

export const logoutRequest = async (): Promise<{ message: string }> => {
  const { data } = await http.post<{ message: string }>('/auth/logout');
  return data;
};

export const getMeRequest = async (): Promise<{ user: UserDTO }> => {
  const { data } = await http.get<{ user: UserDTO }>('/auth/me');
  return data;
};

export interface ForgotPasswordResponse {
  message: string;
}

export interface ResetPasswordPayload {
  correo: string;
  codigo: string;
  nuevaContrasena: string;
}

export const forgotPasswordRequest = async (correo: string): Promise<ForgotPasswordResponse> => {
  const { data } = await http.post<ForgotPasswordResponse>('/auth/forgot-password', { correo });
  return data;
};

export const resetPasswordRequest = async (
  payload: ResetPasswordPayload,
): Promise<{ message: string }> => {
  const { data } = await http.post<{ message: string }>('/auth/reset-password', payload);
  return data;
};
