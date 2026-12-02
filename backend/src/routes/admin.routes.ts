import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/roles.middleware.js';
import { Rol } from '../types/enums.js';

// Rutas de administración de usuarios internos y sucursales (HU-26)
const router = Router();

router.use(requireAuth, requireRole(Rol.ADMIN_SISTEMA));

router.get('/users', adminController.getUsers);
router.post('/users', adminController.createUser);
router.patch('/users/:id/status', adminController.updateUserStatus);

router.get('/branches', adminController.getBranches);
router.post('/branches', adminController.createBranch);
router.patch('/branches/:id', adminController.updateBranch);

export default router;
