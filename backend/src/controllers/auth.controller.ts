import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { BUSINESS_CONSTANTS } from '../config/env.js';
import * as authService from '../services/auth.service.js';

const passwordSchema = z
  .string()
  .min(
    BUSINESS_CONSTANTS.PASSWORD_MIN_LENGTH,
    `La contraseña debe tener al menos ${BUSINESS_CONSTANTS.PASSWORD_MIN_LENGTH} caracteres.`,
  )
  .regex(/[A-Za-z]/, 'La contraseña debe contener al menos una letra.')
  .regex(/\d/, 'La contraseña debe contener al menos un número.');

const registerSchema = z.object({
  nombre: z.string().trim().min(2, 'Ingresa tu nombre completo.'),
  correo: z.string().trim().email('Ingresa un correo electrónico válido.'),
  telefono: z.string().trim().min(7, 'Ingresa un número de teléfono válido.'),
  contrasena: passwordSchema,
});

const loginSchema = z.object({
  correo: z.string().trim().email('Ingresa un correo electrónico válido.'),
  contrasena: z.string().min(1, 'Ingresa tu contraseña.'),
  mantenerSesion: z.boolean().optional().default(false),
});

const resendSchema = z.object({
  correo: z.string().trim().email('Ingresa un correo electrónico válido.'),
});

const forgotPasswordSchema = z.object({
  correo: z.string().trim().email('Ingresa un correo electrónico válido.'),
});

const resetPasswordSchema = z.object({
  correo: z.string().trim().email('Ingresa un correo electrónico válido.'),
  codigo: z
    .string()
    .trim()
    .regex(
      new RegExp(`^\\d{${BUSINESS_CONSTANTS.RECOVERY_CODE_LENGTH}}$`),
      `Ingresa el código de ${BUSINESS_CONSTANTS.RECOVERY_CODE_LENGTH} dígitos.`,
    ),
  nuevaContrasena: passwordSchema,
});

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const data = registerSchema.parse(req.body);
    const result = await authService.registerClient(data);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const token = String(req.params.token || '');
    const result = await authService.verifyEmailToken(token);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const resendVerification = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { correo } = resendSchema.parse(req.body);
    const result = await authService.resendVerificationEmail(correo);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const data = loginSchema.parse(req.body);
    const result = await authService.loginUser(data);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await authService.logoutUser(req.user!.id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await authService.getCurrentUser(req.user!.id);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { correo } = forgotPasswordSchema.parse(req.body);
    const result = await authService.requestPasswordReset(correo);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = resetPasswordSchema.parse(req.body);
    const result = await authService.resetPassword(data);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
