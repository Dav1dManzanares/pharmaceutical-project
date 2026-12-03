import { Router } from 'express';
import * as inventoryController from '../controllers/inventory.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { uploadProductImages } from '../middlewares/upload.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas de productos, existencias, alertas de stock y promociones (HU-19, HU-21, HU-24, HU-25)
const router = Router();

// HU-21: Gestión y publicación de productos (solo Propietario)
router.get(
  '/products',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  inventoryController.getProducts,
);
router.post(
  '/products',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  uploadProductImages,
  inventoryController.createProduct,
);
router.put(
  '/products/:id',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  uploadProductImages,
  inventoryController.updateProduct,
);
router.patch(
  '/products/:id/status',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  inventoryController.updateProductStatus,
);

// HU-24: Entradas y ajustes de existencias por sucursal (solo Empleado)
router.get(
  '/stock',
  requireAuth,
  requireRole(Rol.EMPLEADO),
  inventoryController.getBranchStock,
);
router.post(
  '/stock/movements',
  requireAuth,
  requireRole(Rol.EMPLEADO),
  inventoryController.createStockMovement,
);
router.get(
  '/stock/movements',
  requireAuth,
  requireRole(Rol.EMPLEADO),
  inventoryController.getBranchStockMovements,
);

// HU-19: Alertas de stock bajo por sucursal (solo Empleado)
router.get(
  '/alerts',
  requireAuth,
  requireRole(Rol.EMPLEADO),
  inventoryController.getBranchStockAlerts,
);

// HU-25: Gestión de promociones (solo Propietario)
router.get(
  '/promotions',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  inventoryController.getPromotions,
);
router.post(
  '/promotions',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  inventoryController.createPromotion,
);
router.put(
  '/promotions/:id',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  inventoryController.updatePromotion,
);
router.patch(
  '/promotions/:id/deactivate',
  requireAuth,
  requireRole(Rol.PROPIETARIO),
  inventoryController.deactivatePromotion,
);

export default router;
