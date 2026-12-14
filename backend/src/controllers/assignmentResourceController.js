import mongoose from 'mongoose';
import { Assignment } from '../models/Assignment.js';
import { Course } from '../models/Course.js';
import { Enrollment } from '../models/Enrollment.js';
import { storageService } from '../services/storage/storageService.js';
import {
  validateUploadFile,
  generateAssignmentResourceKey,
  getMaxSizeBytesForCategory,
} from '../services/storage/fileValidation.js';

const RESOURCE_STATUSES = ['PUBLISHED', 'DRAFT'];
const PREVIEWABLE_TEXT_EXTENSIONS = new Set([
  '.txt',
  '.py',
  '.js',
  '.ts',
  '.java',
  '.cpp',
  '.c',
  '.html',
  '.css',
  '.json',
]);

async function verifyTeacherAssignmentAccess(user, assignment) {
  if (user.role !== 'TEACHER') return true;
  const userId = (user._id || user.id).toString();
  if (assignment.createdBy && assignment.createdBy.toString() === userId) {
    return true;
  }
  const courseId = assignment.courseId?._id || assignment.courseId;
  if (!courseId) return false;
  const course = await Course.findById(courseId).select('instructors').lean();
  return Boolean(course?.instructors?.some((id) => id.toString() === userId));
}

async function loadAuthorizedAssignmentForTeacher(req) {
  const { assignmentId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
    const err = new Error('Invalid assignment id');
    err.statusCode = 400;
    throw err;
  }

  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    const err = new Error('Assignment not found');
    err.statusCode = 404;
    throw err;
  }

  const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
  if (req.user.role !== 'SUPER_ADMIN' && assignment.universityId.toString() !== userUni) {
    const err = new Error('Unauthorized assignment access');
    err.statusCode = 403;
    throw err;
  }

  const hasAccess = await verifyTeacherAssignmentAccess(req.user, assignment);
  if (!hasAccess) {
    const err = new Error('You are not assigned to this course or assignment');
    err.statusCode = 403;
    throw err;
  }

  return assignment;
}

async function loadAuthorizedAssignmentResourceForRead(req) {
  const { assignmentId, resourceId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(assignmentId) || !mongoose.Types.ObjectId.isValid(resourceId)) {
    const err = new Error('Invalid assignmentId or resourceId');
    err.statusCode = 400;
    throw err;
  }

  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    const err = new Error('Assignment not found');
    err.statusCode = 404;
    throw err;
  }

  const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
  if (req.user.role !== 'SUPER_ADMIN' && assignment.universityId.toString() !== userUni) {
    const err = new Error('Unauthorized assignment access');
    err.statusCode = 403;
    throw err;
  }

  const resource = assignment.resources.id(resourceId);
  if (!resource) {
    const err = new Error('Attachment not found');
    err.statusCode = 404;
    throw err;
  }

  if (req.user.role === 'STUDENT') {
    const studentId = req.user._id || req.user.id;
    const enrollment = await Enrollment.findOne({
      studentId,
      courseId: assignment.courseId,
      status: 'ACTIVE',
    }).lean();
    if (!enrollment) {
      const err = new Error('Must be actively enrolled in the course to access this attachment');
      err.statusCode = 403;
      throw err;
    }

    if (assignment.status !== 'PUBLISHED') {
      const err = new Error('Assignment is not currently published');
      err.statusCode = 403;
      throw err;
    }

    if (resource.status === 'DRAFT') {
      const err = new Error('Attachment is not published');
      err.statusCode = 403;
      throw err;
    }
  } else {
    const hasAccess = await verifyTeacherAssignmentAccess(req.user, assignment);
    if (!hasAccess) {
      const err = new Error('You are not assigned to this course or assignment');
      err.statusCode = 403;
      throw err;
    }
  }

  if (!resource.storageKey) {
    const err = new Error('This attachment does not have an uploaded file in storage');
    err.statusCode = 404;
    throw err;
  }

  if (!storageService.isConfigured()) {
    const err = new Error('Object storage is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  return { assignment, resource };
}

export const uploadAssignmentResourceFile = async (req, res) => {
  let uploadedKey = null;
  try {
    const assignment = await loadAuthorizedAssignmentForTeacher(req);

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file provided in "file" field.' });
    }

    const validated = validateUploadFile({
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      buffer: req.file.buffer,
    });

    if (!storageService.isConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Object storage is not configured on the server.',
      });
    }

    const storageKey = generateAssignmentResourceKey({
      universityId: assignment.universityId,
      courseId: assignment.courseId,
      assignmentId: assignment._id,
      ext: validated.ext,
    });

    await storageService.uploadObject({
      key: storageKey,
      buffer: req.file.buffer,
      contentType: validated.normalizedMime,
      metadata: {
        universityId: assignment.universityId.toString(),
        courseId: assignment.courseId.toString(),
        assignmentId: assignment._id.toString(),
      },
    });
    uploadedKey = storageKey;

    const { title, description, status, resourceId } = req.body;
    const cleanTitle = String(title || validated.safeOriginalName).trim();
    const cleanDesc = description ? String(description).trim() : '';
    const cleanStatus = RESOURCE_STATUSES.includes(status) ? status : 'PUBLISHED';
    const userId = req.user._id || req.user.id;

    let savedResource;
    let previousKeyToDelete = null;

    if (resourceId && mongoose.Types.ObjectId.isValid(resourceId)) {
      const existing = assignment.resources.id(resourceId);
      if (existing) {
        previousKeyToDelete = existing.storageKey || null;
        existing.title = cleanTitle;
        existing.description = cleanDesc;
        existing.type = validated.resourceType;
        existing.url = '';
        existing.status = cleanStatus;
        existing.storageKey = storageKey;
        existing.mimeType = validated.normalizedMime;
        existing.fileSize = req.file.size;
        existing.originalName = validated.safeOriginalName;
        existing.uploadedBy = userId;
        existing.uploadedAt = new Date();
        savedResource = existing;
      }
    }

    if (!savedResource) {
      assignment.resources.push({
        title: cleanTitle,
        description: cleanDesc,
        type: validated.resourceType,
        url: '',
        status: cleanStatus,
        storageKey,
        mimeType: validated.normalizedMime,
        fileSize: req.file.size,
        originalName: validated.safeOriginalName,
        uploadedBy: userId,
        uploadedAt: new Date(),
      });
      savedResource = assignment.resources[assignment.resources.length - 1];
    }

    await assignment.save();
    uploadedKey = null;

    if (previousKeyToDelete && previousKeyToDelete !== storageKey) {
      storageService.deleteObject({ key: previousKeyToDelete }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      message: 'Assignment attachment uploaded successfully',
      resource: savedResource,
      assignment,
    });
  } catch (err) {
    if (uploadedKey) {
      await storageService.deleteObject({ key: uploadedKey }).catch(() => {});
    }
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const presignAssignmentResourceUpload = async (req, res) => {
  try {
    const assignment = await loadAuthorizedAssignmentForTeacher(req);
    const { originalName, mimeType, fileSize } = req.body;

    const validated = validateUploadFile({
      originalName,
      mimeType,
      sizeBytes: Number(fileSize),
      buffer: null,
    });

    if (!storageService.isConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Object storage is not configured on the server.',
      });
    }

    const storageKey = generateAssignmentResourceKey({
      universityId: assignment.universityId,
      courseId: assignment.courseId,
      assignmentId: assignment._id,
      ext: validated.ext,
    });

    const presigned = await storageService.createPresignedUploadUrl({
      key: storageKey,
      contentType: validated.normalizedMime,
      contentLength: Number(fileSize),
      expiresIn: 300,
    });

    res.json({
      success: true,
      ...presigned,
      validated: {
        safeOriginalName: validated.safeOriginalName,
        mimeType: validated.normalizedMime,
        resourceType: validated.resourceType,
        category: validated.category,
        language: validated.language,
      },
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const confirmAssignmentResourceUpload = async (req, res) => {
  let confirmedKey = null;
  try {
    const assignment = await loadAuthorizedAssignmentForTeacher(req);
    const { storageKey, originalName, mimeType, title, description, status } = req.body;

    if (!storageKey || typeof storageKey !== 'string') {
      return res.status(400).json({ success: false, message: 'storageKey is required' });
    }

    const expectedPrefix = `universities/${assignment.universityId}/courses/${assignment.courseId}/assignments/${assignment._id}/`;
    if (!storageKey.startsWith(expectedPrefix) || storageKey.includes('..')) {
      return res.status(403).json({
        success: false,
        message: 'Invalid storage key scope for this assignment',
      });
    }

    if (!storageService.isConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Object storage is not configured on the server.',
      });
    }

    const head = await storageService.headObject({ key: storageKey });
    if (!head.exists) {
      return res.status(404).json({
        success: false,
        message: 'Uploaded object not found in storage',
      });
    }

    const validated = validateUploadFile({
      originalName,
      mimeType: head.contentType || mimeType,
      sizeBytes: Number(head.contentLength),
      buffer: null,
    });

    const maxBytes = getMaxSizeBytesForCategory(validated.category);
    if (head.contentLength > maxBytes) {
      await storageService.deleteObject({ key: storageKey }).catch(() => {});
      return res.status(400).json({
        success: false,
        message: 'Uploaded file exceeds category size limit',
      });
    }

    confirmedKey = storageKey;
    const userId = req.user._id || req.user.id;
    assignment.resources.push({
      title: String(title || validated.safeOriginalName).trim(),
      description: description ? String(description).trim() : '',
      type: validated.resourceType,
      url: '',
      status: RESOURCE_STATUSES.includes(status) ? status : 'PUBLISHED',
      storageKey,
      mimeType: validated.normalizedMime,
      fileSize: head.contentLength,
      originalName: validated.safeOriginalName,
      uploadedBy: userId,
      uploadedAt: new Date(),
    });

    await assignment.save();
    confirmedKey = null;
    const createdResource = assignment.resources[assignment.resources.length - 1];

    res.status(201).json({
      success: true,
      message: 'Assignment attachment upload confirmed',
      resource: createdResource,
      assignment,
    });
  } catch (err) {
    if (confirmedKey) {
      await storageService.deleteObject({ key: confirmedKey }).catch(() => {});
    }
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const updateAssignmentResourceMetadata = async (req, res) => {
  try {
    const assignment = await loadAuthorizedAssignmentForTeacher(req);
    const { resourceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(resourceId)) {
      return res.status(400).json({ success: false, message: 'Invalid resourceId' });
    }

    const resource = assignment.resources.id(resourceId);
    if (!resource) {
      return res.status(404).json({ success: false, message: 'Attachment not found' });
    }

    const { title, description, status } = req.body;
    if (title !== undefined) {
      const cleanTitle = String(title).trim();
      if (!cleanTitle) {
        return res.status(400).json({ success: false, message: 'Attachment title cannot be empty' });
      }
      resource.title = cleanTitle;
    }
    if (description !== undefined) {
      resource.description = String(description).trim();
    }
    if (status !== undefined) {
      if (!RESOURCE_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid attachment status' });
      }
      resource.status = status;
    }

    await assignment.save();
    res.json({
      success: true,
      message: 'Attachment metadata updated',
      resource,
      assignment,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const downloadAssignmentResource = async (req, res) => {
  try {
    const { resource } = await loadAuthorizedAssignmentResourceForRead(req);

    const head = await storageService.headObject({ key: resource.storageKey });
    if (!head.exists) {
      return res.status(404).json({
        success: false,
        message: 'Attachment file not found in object storage',
      });
    }

    const inline = req.query.inline === 'true';
    const { downloadUrl, expiresIn } = await storageService.createPresignedDownloadUrl({
      key: resource.storageKey,
      filename: resource.originalName || resource.title,
      inline,
    });

    res.json({
      success: true,
      downloadUrl,
      expiresIn,
      originalName: resource.originalName,
      mimeType: resource.mimeType,
      fileSize: resource.fileSize,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const getAssignmentResourceContent = async (req, res) => {
  try {
    const { resource } = await loadAuthorizedAssignmentResourceForRead(req);

    const name = String(resource.originalName || '').toLowerCase();
    const dotIdx = name.lastIndexOf('.');
    const ext = dotIdx >= 0 ? name.slice(dotIdx) : '';
    if (!PREVIEWABLE_TEXT_EXTENSIONS.has(ext)) {
      return res.status(400).json({
        success: false,
        message: 'Inline text preview is only supported for programming example and text files.',
      });
    }

    const maxPreviewBytes = 2 * 1024 * 1024;
    if (resource.fileSize && resource.fileSize > maxPreviewBytes) {
      return res.status(400).json({
        success: false,
        message: 'File is too large for inline preview. Please download it instead.',
      });
    }

    const head = await storageService.headObject({ key: resource.storageKey });
    if (!head.exists) {
      return res.status(404).json({
        success: false,
        message: 'Attachment file not found in object storage',
      });
    }

    const { buffer } = await storageService.getObjectBuffer({ key: resource.storageKey });
    if (buffer.includes(0)) {
      return res.status(400).json({
        success: false,
        message: 'Binary file cannot be previewed as source text.',
      });
    }

    res.json({
      success: true,
      content: buffer.toString('utf8'),
      originalName: resource.originalName,
      mimeType: resource.mimeType,
      fileSize: resource.fileSize,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const deleteAssignmentResource = async (req, res) => {
  try {
    const assignment = await loadAuthorizedAssignmentForTeacher(req);
    const { resourceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(resourceId)) {
      return res.status(400).json({ success: false, message: 'Invalid resourceId' });
    }

    const resource = assignment.resources.id(resourceId);
    if (!resource) {
      return res.status(404).json({ success: false, message: 'Attachment not found' });
    }

    if (resource.storageKey) {
      try {
        await storageService.deleteObject({ key: resource.storageKey });
      } catch (storageErr) {
        return res.status(502).json({
          success: false,
          message: `Failed to delete object from storage: ${storageErr.message}`,
        });
      }
    }

    resource.deleteOne();
    await assignment.save();

    res.json({
      success: true,
      message: 'Assignment attachment deleted successfully',
      assignment,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};
