import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/rbacMiddleware.js';
import {
  getUniversityTeachers,
  createUniversityTeacher,
  updateUniversityTeacher,
  getUniversityStudents,
  createUniversityStudent,
  updateUniversityStudent,
  importUniversityStudentsCsv,
  getUniversityReports,
  getUniversitySettings,
  updateUniversitySettings,
} from '../controllers/universityController.js';

const router = Router();

router.use(authenticateToken);
router.use(authorizeRoles('UNIVERSITY_ADMIN', 'SUPER_ADMIN'));

// Teachers
router.get('/teachers', getUniversityTeachers);
router.post('/teachers', createUniversityTeacher);
router.patch('/teachers/:id', updateUniversityTeacher);

// Students
router.get('/students', getUniversityStudents);
router.post('/students', createUniversityStudent);
router.patch('/students/:id', updateUniversityStudent);
router.post('/students/import', importUniversityStudentsCsv);

// Reports & Settings
router.get('/reports', getUniversityReports);
router.get('/settings', getUniversitySettings);
router.patch('/settings', updateUniversitySettings);

export default router;
