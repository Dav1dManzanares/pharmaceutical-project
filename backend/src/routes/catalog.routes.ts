import { Router } from 'express';
import * as catalogController from '../controllers/catalog.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas de catálogo público: sucursales, búsqueda, categorías, filtros, ofertas, detalle y favoritos (HU-04 a HU-15)
const router = Router();

// HU-04: ubicación y horarios de sucursales (no requiere iniciar sesión)
router.get('/branches', catalogController.getBranches);

// HU-15: sucursales ordenadas por cercanía (GPS o zona manual) y disponibilidad de producto
router.get('/branches/nearest', catalogController.getNearestBranches);

// HU-07: árbol de categorías y subcategorías activas (no requiere iniciar sesión)
router.get('/categories', catalogController.getCategories);

// HU-11: productos con promociones vigentes a la fecha actual (no requiere iniciar sesión)
router.get('/offers', catalogController.getOffers);

// HU-06: sugerencias de búsqueda (se declara antes de /products/:id para que no la capture otra ruta)
router.get('/products/suggestions', catalogController.getSuggestions);

// HU-12: productos similares por componente activo o categoría (hasta 5, priorizando stock)
router.get('/products/:id/related', catalogController.getRelatedProducts);

// HU-08 y HU-09: ficha técnica detallada del producto por sucursal + EventoConsulta (no requiere sesión)
router.get('/products/:id', catalogController.getProductDetail);

// HU-05, HU-06, HU-07 y HU-10: catálogo por sucursal con búsqueda, categoría, rango de precios y ordenamiento
router.get('/products', catalogController.getProducts);

// HU-13: favoritos del cliente autenticado (persistentes en MongoDB)
router.get('/favorites', requireAuth, requireRole(Rol.CLIENTE), catalogController.getFavorites);
router.post(
  '/favorites/:productId',
  requireAuth,
  requireRole(Rol.CLIENTE),
  catalogController.addFavorite,
);
router.delete(
  '/favorites/:productId',
  requireAuth,
  requireRole(Rol.CLIENTE),
  catalogController.removeFavorite,
);

export default router;
