import { Router } from 'express';
import * as ordersController from '../controllers/orders.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas de pedidos, comprobante, gestión en sucursal y notificaciones (HU-17, HU-18, HU-22, HU-23)
const router = Router();

// HU-18: historial de pedidos del cliente autenticado (se declara antes de las rutas con /:id)
router.get('/my', requireAuth, requireRole(Rol.CLIENTE), ordersController.getMyOrders);

// HU-23: notificaciones de pedidos del cliente autenticado
router.get(
  '/notifications',
  requireAuth,
  requireRole(Rol.CLIENTE),
  ordersController.getMyNotifications,
);
router.patch(
  '/notifications/:id/read',
  requireAuth,
  requireRole(Rol.CLIENTE),
  ordersController.markNotificationRead,
);

// HU-17: listado de pedidos de la sucursal asignada al empleado (orden de llegada)
router.get('/branch', requireAuth, requireRole(Rol.EMPLEADO), ordersController.getBranchOrders);

// HU-22: confirmar pedido desde carrito, reservar stock y emitir comprobante
router.post('/', requireAuth, requireRole(Rol.CLIENTE), ordersController.createOrder);

// HU-18: comprobante de un pedido propio; un pedido ajeno responde «Pedido no encontrado.»
router.get('/:id/receipt', requireAuth, requireRole(Rol.CLIENTE), ordersController.getReceipt);

// HU-22: cancelar pedido propio (Pendiente, En preparación o Listo para retiro) y liberar reserva
router.post('/:id/cancel', requireAuth, requireRole(Rol.CLIENTE), ordersController.cancelOrder);

// HU-17: cambiar estado de un pedido de la sucursal del empleado validando transiciones
router.patch(
  '/:id/status',
  requireAuth,
  requireRole(Rol.EMPLEADO),
  ordersController.updateOrderStatus,
);

export default router;
