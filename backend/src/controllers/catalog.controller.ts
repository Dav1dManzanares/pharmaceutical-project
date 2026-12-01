// Controlador HTTP de catálogo, sucursales, detalle y favoritos (HU-04 a HU-15)
import type { NextFunction, Request, Response } from 'express';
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
