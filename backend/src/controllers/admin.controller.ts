import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware.js';
import * as adminService from '../services/admin.service.js';
import { EstadoCuenta, Rol } from '../types/enums.js';

const listUsersQuerySchema = z.object({
  rol: z.nativeEnum(Rol).optional(),
  estado: z.nativeEnum(EstadoCuenta).optional(),
});

const createInternalUserSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre es obligatorio (mínimo 2 caracteres).'),
  correo: z.string().trim().email('Ingresa un correo electrónico válido.'),
  telefono: z.string().trim().min(6, 'Ingresa un número de teléfono válido.'),
  contrasena: z
    .string()
    .min(8, 'La contraseña debe tener mínimo 8 caracteres.')
    .regex(/(?=.*[A-Za-z])(?=.*\d)/, 'La contraseña debe incluir al menos una letra y un número.'),
  rol: z.enum([Rol.EMPLEADO, Rol.PROPIETARIO], {
    errorMap: () => ({ message: 'El rol debe ser EMPLEADO o PROPIETARIO.' }),
  }),
  sucursalId: z.string().trim().nullable().optional(),
  codigoEmpleado: z.string().trim().nullable().optional(),
});

const updateUserStatusSchema = z.object({
  estado: z.enum([EstadoCuenta.ACTIVA, EstadoCuenta.DESACTIVADA], {
    errorMap: () => ({ message: 'El estado debe ser ACTIVA o DESACTIVADA.' }),
  }),
});

const optionalCoordSchema = z
  .union([z.number(), z.null(), z.undefined()])
  .refine((val) => val === null || val === undefined || Number.isFinite(val), {
    message: 'Coordenada numérica inválida.',
  });

const createBranchSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre de la sucursal es obligatorio.'),
  direccion: z.string().trim().min(4, 'La dirección exacta es obligatoria.'),
  municipio: z.string().trim().min(2, 'El municipio o zona es obligatorio.'),
  telefono: z.string().trim().min(6, 'El teléfono de contacto es obligatorio.'),
  horario: z.string().trim().min(4, 'El horario de atención es obligatorio.'),
  latitud: optionalCoordSchema.optional(),
  longitud: optionalCoordSchema.optional(),
  activa: z.boolean().optional(),
});

const updateBranchSchema = createBranchSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes proporcionar al menos un campo para actualizar.',
  });

export const getUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const filters = listUsersQuerySchema.parse(req.query);
    const users = await adminService.listUsers(filters);
    res.status(200).json({ users });
  } catch (error) {
    next(error);
  }
};

export const createUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = createInternalUserSchema.parse(req.body);
    const user = await adminService.createInternalUser(data);
    res.status(201).json({
      message: 'Cuenta interna creada correctamente.',
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Se requiere iniciar sesión.', 401);
    }

    const { estado } = updateUserStatusSchema.parse(req.body);
    const user = await adminService.updateUserStatus(req.params.id, estado, req.user.id);
    res.status(200).json({
      message:
        estado === EstadoCuenta.ACTIVA
          ? 'Cuenta activada correctamente.'
          : 'Cuenta desactivada y sesiones invalidadas.',
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const getBranches = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const branches = await adminService.listBranches();
    res.status(200).json({ branches });
  } catch (error) {
    next(error);
  }
};

export const createBranch = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = createBranchSchema.parse(req.body);
    const branch = await adminService.createBranch(data);
    res.status(201).json({
      message: 'Sucursal creada correctamente.',
      branch,
    });
  } catch (error) {
    next(error);
  }
};

export const updateBranch = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = updateBranchSchema.parse(req.body);
    const branch = await adminService.updateBranch(req.params.id, data);
    res.status(200).json({
      message: 'Sucursal actualizada correctamente.',
      branch,
    });
  } catch (error) {
    next(error);
  }
};
