import { Router } from 'express';
import * as cartController from '../controllers/cart.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas del carrito de compras por sucursal (HU-16, HU-09 y revalidación HU-05)
const router = Router();

router.use(requireAuth, requireRole(Rol.CLIENTE));

router.get('/', cartController.getCart);
router.post('/items', cartController.addCartItem);
router.patch('/items/:productId', cartController.updateCartItem);
router.delete('/items/:productId', cartController.removeCartItem);
router.post('/revalidate', cartController.revalidateCart);

export default router;
