import { Router } from 'express';
import * as catalogController from '../controllers/catalog.controller.js';

// Rutas de catálogo público: sucursales, búsqueda, categorías, filtros, ofertas, detalle y favoritos (HU-04 a HU-15)
const router = Router();

// HU-04: ubicación y horarios de sucursales (no requiere iniciar sesión)
router.get('/branches', catalogController.getBranches);

// HU-05: catálogo con disponibilidad por sucursal (no requiere iniciar sesión)
router.get('/products', catalogController.getProducts);

export default router;
