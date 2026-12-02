import { Router } from 'express';
import * as ordersController from '../controllers/orders.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas de pedidos, comprobante, gestión en sucursal y notificaciones (HU-17, HU-18, HU-22, HU-23)
const router = Router();

// HU-18: historial de pedidos del cliente autenticado (se declara antes de las rutas con /:id)
router.get('/my', requireAuth, requireRole(Rol.CLIENTE), ordersController.getMyOrders);

// HU-18: comprobante de un pedido propio; un pedido ajeno responde «Pedido no encontrado.»
router.get('/:id/receipt', requireAuth, requireRole(Rol.CLIENTE), ordersController.getReceipt);

export default router;
