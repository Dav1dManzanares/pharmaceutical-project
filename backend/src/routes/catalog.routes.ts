import { Router } from 'express';
import * as catalogController from '../controllers/catalog.controller.js';

// Rutas de catálogo público: sucursales, búsqueda, categorías, filtros, ofertas, detalle y favoritos (HU-04 a HU-15)
const router = Router();

// HU-04: ubicación y horarios de sucursales (no requiere iniciar sesión)
router.get('/branches', catalogController.getBranches);

// HU-06: sugerencias de búsqueda (se declara antes de /products para que no la capture otra ruta)
router.get('/products/suggestions', catalogController.getSuggestions);

// HU-05 y HU-06: catálogo con disponibilidad por sucursal y búsqueda opcional (no requiere iniciar sesión)
router.get('/products', catalogController.getProducts);

export default router;
