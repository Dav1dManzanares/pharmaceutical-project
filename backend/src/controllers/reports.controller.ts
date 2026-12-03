import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middlewares/error.middleware.js';
import * as reportsService from '../services/reports.service.js';

export const getTopProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;

    const report = await reportsService.getTopConsultedProductsReport({
      branchId,
      from,
      to,
    });

    res.status(200).json(report);
  } catch (error) {
    next(error);
  }
};

export const exportTopProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const rawFormat = typeof req.query.format === 'string' ? req.query.format.trim().toLowerCase() : '';

    if (rawFormat !== 'pdf' && rawFormat !== 'xlsx') {
      throw new AppError('Formato de exportación inválido. Usa pdf o xlsx.', 400);
    }

    const exported = await reportsService.exportTopConsultedProductsReport({
      branchId,
      from,
      to,
      format: rawFormat,
    });

    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.fileName}"`);
    res.status(200).send(exported.buffer);
  } catch (error) {
    next(error);
  }
};
