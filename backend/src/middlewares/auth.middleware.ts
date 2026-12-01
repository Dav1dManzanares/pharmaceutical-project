import type { NextFunction, Request, Response } from 'express';
import { Usuario } from '../models/Usuario.model.js';
import { EstadoCuenta, type Rol } from '../types/enums.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { AppError } from './error.middleware.js';

export interface AuthenticatedUser {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: Rol;
  estado: EstadoCuenta;
  sucursalId: string | null;
  codigoEmpleado: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Se requiere iniciar sesión para realizar esta acción.', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Token de sesión ausente.', 401);
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch {
      throw new AppError('Sesión inválida o expirada. Inicia sesión nuevamente.', 401);
    }

    const usuario = await Usuario.findById(payload.sub);
    if (!usuario) {
      throw new AppError('Usuario no encontrado.', 401);
    }

    if (usuario.tokenVersion !== payload.tokenVersion) {
      throw new AppError('La sesión fue cerrada o invalidada. Inicia sesión nuevamente.', 401);
    }

    if (usuario.estado !== EstadoCuenta.ACTIVA) {
      throw new AppError('Tu cuenta no está activa para realizar esta operación.', 403);
    }

    req.user = {
      id: usuario._id.toString(),
      nombre: usuario.nombre,
      correo: usuario.correo,
      telefono: usuario.telefono,
      rol: usuario.rol,
      estado: usuario.estado,
      sucursalId: usuario.sucursalId ? usuario.sucursalId.toString() : null,
      codigoEmpleado: usuario.codigoEmpleado,
    };

    next();
  } catch (error) {
    next(error);
  }
};
