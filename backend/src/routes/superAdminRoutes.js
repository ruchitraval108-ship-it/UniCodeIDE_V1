import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/rbacMiddleware.js';
import {
  getUniversities,
  createUniversity,
  getUniversityById,
  updateUniversity,
  updateUniversityStatus,
  getPlatformUsers,
  createPlatformUser,
  getPlatformUserById,
  updatePlatformUser,
  updatePlatformUserStatus,
  getPlatformAnalytics,
  getPlatformHealth,
  getPlatformSettings,
} from '../controllers/superAdminController.js';

const router = Router();

// All Super Admin routes require authentication + SUPER_ADMIN role
router.use(authenticateToken);
router.use(authorizeRoles('SUPER_ADMIN'));

// Universities
router.get('/universities', getUniversities);
router.post('/universities', createUniversity);
router.get('/universities/:id', getUniversityById);
router.patch('/universities/:id', updateUniversity);
router.patch('/universities/:id/status', updateUniversityStatus);

// Platform Users
router.get('/users', getPlatformUsers);
router.post('/users', createPlatformUser);
router.get('/users/:id', getPlatformUserById);
router.patch('/users/:id', updatePlatformUser);
router.patch('/users/:id/status', updatePlatformUserStatus);

// Platform Analytics, Health & Settings
router.get('/analytics', getPlatformAnalytics);
router.get('/health', getPlatformHealth);
router.get('/settings', getPlatformSettings);

export default router;
