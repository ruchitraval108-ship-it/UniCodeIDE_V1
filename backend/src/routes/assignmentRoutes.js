import { Router } from 'express';
import {
  getAssignments,
  getAssignmentById,
  createAssignment,
  updateAssignment,
  updateAssignmentStatus,
  deleteAssignment,
  getAssignmentLabProgress,
} from '../controllers/assignmentController.js';
import {
  saveDraft,
  submitSolution,
} from '../controllers/submissionController.js';
import {
  uploadAssignmentResourceFile,
  presignAssignmentResourceUpload,
  confirmAssignmentResourceUpload,
  updateAssignmentResourceMetadata,
  downloadAssignmentResource,
  getAssignmentResourceContent,
  deleteAssignmentResource,
} from '../controllers/assignmentResourceController.js';
import { uploadSingleResource } from '../middleware/uploadMiddleware.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/rbacMiddleware.js';

const router = Router();

router.use(authenticateToken);

// Read assignments
router.get('/', getAssignments);
router.get('/:id', getAssignmentById);
router.get('/:id/lab-progress', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), getAssignmentLabProgress);

// Author assignments (Teacher & Admins)
router.post('/', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), createAssignment);
router.put('/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), updateAssignment);
router.patch('/:id/status', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), updateAssignmentStatus);
router.delete('/:id', authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'), deleteAssignment);

// Student work & submissions for an assignment
router.put('/:assignmentId/draft', authorizeRoles('STUDENT'), saveDraft);
router.post('/:assignmentId/submissions', authorizeRoles('STUDENT'), submitSolution);

// Assignment Attachments (Teacher/Admin upload/manage, Authorized Student/Teacher read)
router.post(
  '/:assignmentId/resources/upload',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  uploadSingleResource,
  uploadAssignmentResourceFile
);
router.post(
  '/:assignmentId/resources/presign-upload',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  presignAssignmentResourceUpload
);
router.post(
  '/:assignmentId/resources/confirm-upload',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  confirmAssignmentResourceUpload
);
router.patch(
  '/:assignmentId/resources/:resourceId',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  updateAssignmentResourceMetadata
);
router.get('/:assignmentId/resources/:resourceId/download', downloadAssignmentResource);
router.get('/:assignmentId/resources/:resourceId/content', getAssignmentResourceContent);
router.delete(
  '/:assignmentId/resources/:resourceId',
  authorizeRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'TEACHER'),
  deleteAssignmentResource
);

export default router;
