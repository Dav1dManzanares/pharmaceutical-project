import { Router } from 'express';
import * as reportsController from '../controllers/reports.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas de reporte Top 10 de productos más consultados y exportación PDF/Excel (HU-20)
const router = Router();

router.get(
  '/top-products',
  requireAuth,
  requireRole(Rol.PROPIETARIO, Rol.ADMIN_SISTEMA),
  reportsController.getTopProducts,
);

router.get(
  '/top-products/export',
  requireAuth,
  requireRole(Rol.PROPIETARIO, Rol.ADMIN_SISTEMA),
  reportsController.exportTopProducts,
);

export default router;
