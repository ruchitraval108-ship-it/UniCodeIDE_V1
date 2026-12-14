import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/rbacMiddleware.js';
import {
  getAcademicSessions,
  createAcademicSession,
  updateAcademicSession,
  getSemesters,
  createSemester,
  updateSemester,
  getSubjects,
  createSubject,
  updateSubject,
  getBatches,
  createBatch,
  updateBatch,
  getBatchStudents,
} from '../controllers/academicController.js';

const router = Router();

router.use(authenticateToken);

// Academic Sessions
router.get('/sessions', getAcademicSessions);
router.post('/sessions', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), createAcademicSession);
router.patch('/sessions/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), updateAcademicSession);

// Semesters
router.get('/semesters', getSemesters);
router.post('/semesters', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), createSemester);
router.patch('/semesters/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), updateSemester);

// Subjects
router.get('/subjects', getSubjects);
router.post('/subjects', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), createSubject);
router.patch('/subjects/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), updateSubject);

// Batches
router.get('/batches', getBatches);
router.post('/batches', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), createBatch);
router.patch('/batches/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), updateBatch);
router.get('/batches/:id/students', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), getBatchStudents);

export default router;
