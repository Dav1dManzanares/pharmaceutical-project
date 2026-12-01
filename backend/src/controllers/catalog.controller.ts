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

const searchSchema = z
  .string({
    required_error: 'Ingresa al menos 3 caracteres para buscar.',
    invalid_type_error: 'La búsqueda debe ser un texto.',
  })
  .trim()
  .min(
    catalogService.LONGITUD_MINIMA_BUSQUEDA,
    `La búsqueda requiere al menos ${catalogService.LONGITUD_MINIMA_BUSQUEDA} caracteres.`,
  )
  .max(
    catalogService.LONGITUD_MAXIMA_BUSQUEDA,
    `La búsqueda admite como máximo ${catalogService.LONGITUD_MAXIMA_BUSQUEDA} caracteres.`,
  );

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
  search: searchSchema.optional(),
});

// HU-05 y HU-06: GET /api/catalog/products?branchId=&onlyAvailable=&search=
// Catálogo con disponibilidad por sucursal, con búsqueda opcional por nombre o componente activo
export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { branchId, onlyAvailable, search } = productsQuerySchema.parse(req.query);
    const resultado = await catalogService.listProductsByBranch(branchId, onlyAvailable, search);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

const suggestionsQuerySchema = z.object({
  search: searchSchema,
});

// HU-06: GET /api/catalog/products/suggestions?search= — autocompletado (hasta 8 sugerencias)
export const getSuggestions = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { search } = suggestionsQuerySchema.parse(req.query);
    const sugerencias = await catalogService.suggestProducts(search);
    res.status(200).json({ sugerencias });
  } catch (error) {
    next(error);
  }
};
