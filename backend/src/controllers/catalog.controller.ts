// Controlador HTTP de catálogo, sucursales, detalle y favoritos (HU-04 a HU-15)
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as catalogService from '../services/catalog.service.js';

// HU-04: GET /api/catalog/branches — consulta pública de sucursales activas
export const getBranches = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const sucursales = await catalogService.listBranches();
    res.status(200).json({ sucursales });
  } catch (error) {
    next(error);
  }
};

const productsQuerySchema = z.object({
  branchId: z
    .string({
      required_error: 'Selecciona una sucursal.',
      invalid_type_error: 'Selecciona una sucursal válida.',
    })
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Selecciona una sucursal válida.'),
  onlyAvailable: z
    .enum(['true', 'false'], { message: 'onlyAvailable debe ser true o false.' })
    .optional()
    .transform((valor) => valor === 'true'),
});

// HU-05: GET /api/catalog/products?branchId=&onlyAvailable= — catálogo con disponibilidad por sucursal
export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { branchId, onlyAvailable } = productsQuerySchema.parse(req.query);
    const resultado = await catalogService.listProductsByBranch(branchId, onlyAvailable);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};
