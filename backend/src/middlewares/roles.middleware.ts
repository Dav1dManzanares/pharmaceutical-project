import type { NextFunction, Request, Response } from 'express';
import type { Rol } from '../types/enums.js';
import { AppError } from './error.middleware.js';

export const requireRole = (...rolesPermitidos: Rol[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Se requiere iniciar sesión.', 401));
      return;
    }

    if (!rolesPermitidos.includes(req.user.rol)) {
      next(new AppError('No tienes permisos para realizar esta acción.', 403));
      return;
    }

    next();
  };
};
