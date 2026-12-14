import { Router } from 'express';
import {
  getLessonById,
  updateLesson,
  deleteLesson,
} from '../controllers/moduleLessonController.js';
import {
  toggleLessonProgress,
} from '../controllers/enrollmentProgressController.js';
import {
  uploadLessonResourceFile,
  presignLessonResourceUpload,
  confirmLessonResourceUpload,
  downloadLessonResource,
  getLessonResourceContent,
  deleteLessonResource,
} from '../controllers/resourceUploadController.js';
import { uploadSingleResource } from '../middleware/uploadMiddleware.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/rbacMiddleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/:id', getLessonById);
router.put('/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), updateLesson);
router.delete('/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), deleteLesson);

// Student progress toggle
router.patch('/:lessonId/progress', authorizeRoles('STUDENT'), toggleLessonProgress);

// Lesson Resource File Upload, Retrieval & Deletion
router.post(
  '/:lessonId/resources/upload',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  uploadSingleResource,
  uploadLessonResourceFile
);
router.post(
  '/:lessonId/resources/presign-upload',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  presignLessonResourceUpload
);
router.post(
  '/:lessonId/resources/confirm-upload',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  confirmLessonResourceUpload
);
router.get('/:lessonId/resources/:resourceId/download', downloadLessonResource);
router.get('/:lessonId/resources/:resourceId/content', getLessonResourceContent);
router.delete(
  '/:lessonId/resources/:resourceId',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  deleteLessonResource
);

export default router;
