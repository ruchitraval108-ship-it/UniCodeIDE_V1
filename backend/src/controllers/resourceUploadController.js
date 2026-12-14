import mongoose from 'mongoose';
import { Lesson, RESOURCE_STATUSES } from '../models/Lesson.js';
import { Course } from '../models/Course.js';
import { Enrollment } from '../models/Enrollment.js';
import { storageService } from '../services/storage/storageService.js';
import {
  validateUploadFile,
  generateLessonResourceKey,
  getMaxSizeBytesForCategory,
} from '../services/storage/fileValidation.js';

async function verifyTeacherCourseAccess(user, courseId) {
  if (user.role !== 'TEACHER') return true;
  if (!courseId) return false;
  const userId = (user._id || user.id).toString();
  const course = await Course.findById(courseId).select('instructors').lean();
  return Boolean(course?.instructors?.some((id) => id.toString() === userId));
}

async function loadAuthorizedLessonForTeacher(req) {
  const { lessonId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(lessonId)) {
    const err = new Error('Invalid lesson id');
    err.statusCode = 400;
    throw err;
  }

  const lesson = await Lesson.findById(lessonId);
  if (!lesson) {
    const err = new Error('Lesson not found');
    err.statusCode = 404;
    throw err;
  }

  const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
  if (req.user.role !== 'SUPER_ADMIN' && lesson.universityId.toString() !== userUni) {
    const err = new Error('Unauthorized lesson access');
    err.statusCode = 403;
    throw err;
  }

  const hasAccess = await verifyTeacherCourseAccess(req.user, lesson.courseId);
  if (!hasAccess) {
    const err = new Error('You are not assigned as an instructor for this course');
    err.statusCode = 403;
    throw err;
  }

  return lesson;
}

export const uploadLessonResourceFile = async (req, res) => {
  let uploadedKey = null;
  try {
    const lesson = await loadAuthorizedLessonForTeacher(req);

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

    const storageKey = generateLessonResourceKey({
      universityId: lesson.universityId,
      courseId: lesson.courseId,
      lessonId: lesson._id,
      ext: validated.ext,
    });

    await storageService.uploadObject({
      key: storageKey,
      buffer: req.file.buffer,
      contentType: validated.normalizedMime,
      metadata: {
        universityId: lesson.universityId.toString(),
        courseId: lesson.courseId.toString(),
        lessonId: lesson._id.toString(),
      },
    });
    uploadedKey = storageKey;

    const userId = req.user._id || req.user.id;
    const status = RESOURCE_STATUSES.includes(req.body.status) ? req.body.status : 'PUBLISHED';
    const title = String(req.body.title || validated.safeOriginalName).trim();
    const description = req.body.description ? String(req.body.description).trim() : '';

    let codeSnippet = '';
    if (validated.category === 'CODE') {
      codeSnippet = req.file.buffer.toString('utf8');
    }

    let targetResource = null;
    let previousStorageKey = null;

    if (req.body.resourceId && mongoose.Types.ObjectId.isValid(req.body.resourceId)) {
      targetResource = lesson.resources.id(req.body.resourceId);
    }

    if (targetResource) {
      previousStorageKey = targetResource.storageKey || null;
      targetResource.title = title;
      targetResource.description = description;
      targetResource.type = validated.resourceType;
      targetResource.status = status;
      targetResource.storageKey = storageKey;
      targetResource.mimeType = validated.normalizedMime;
      targetResource.fileSize = req.file.size;
      targetResource.originalName = validated.safeOriginalName;
      targetResource.uploadedBy = userId;
      targetResource.uploadedAt = new Date();
      if (validated.language) targetResource.language = validated.language;
      if (codeSnippet) targetResource.codeSnippet = codeSnippet;
    } else {
      lesson.resources.push({
        title,
        description,
        type: validated.resourceType,
        url: '',
        codeSnippet,
        language: validated.language || 'javascript',
        status,
        storageKey,
        mimeType: validated.normalizedMime,
        fileSize: req.file.size,
        originalName: validated.safeOriginalName,
        uploadedBy: userId,
        uploadedAt: new Date(),
      });
      targetResource = lesson.resources[lesson.resources.length - 1];
    }

    await lesson.save();

    if (previousStorageKey && previousStorageKey !== storageKey) {
      await storageService.deleteObject({ key: previousStorageKey }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      message: 'Resource file uploaded successfully',
      resource: targetResource,
      lesson,
    });
  } catch (err) {
    // Compensating cleanup: never leave an unmanaged object if DB persistence failed
    if (uploadedKey) {
      await storageService.deleteObject({ key: uploadedKey }).catch(() => {});
    }
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const presignLessonResourceUpload = async (req, res) => {
  try {
    const lesson = await loadAuthorizedLessonForTeacher(req);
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

    const storageKey = generateLessonResourceKey({
      universityId: lesson.universityId,
      courseId: lesson.courseId,
      lessonId: lesson._id,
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

export const confirmLessonResourceUpload = async (req, res) => {
  let confirmedKey = null;
  try {
    const lesson = await loadAuthorizedLessonForTeacher(req);
    const { storageKey, originalName, mimeType, title, description, status } = req.body;

    if (!storageKey || typeof storageKey !== 'string') {
      return res.status(400).json({ success: false, message: 'storageKey is required' });
    }

    const expectedPrefix = `universities/${lesson.universityId}/courses/${lesson.courseId}/lessons/${lesson._id}/`;
    if (!storageKey.startsWith(expectedPrefix) || storageKey.includes('..')) {
      return res.status(403).json({
        success: false,
        message: 'Invalid storage key scope for this lesson',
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
    lesson.resources.push({
      title: String(title || validated.safeOriginalName).trim(),
      description: description ? String(description).trim() : '',
      type: validated.resourceType,
      url: '',
      codeSnippet: '',
      language: validated.language || 'javascript',
      status: RESOURCE_STATUSES.includes(status) ? status : 'PUBLISHED',
      storageKey,
      mimeType: validated.normalizedMime,
      fileSize: head.contentLength,
      originalName: validated.safeOriginalName,
      uploadedBy: userId,
      uploadedAt: new Date(),
    });

    await lesson.save();
    const createdResource = lesson.resources[lesson.resources.length - 1];

    res.status(201).json({
      success: true,
      message: 'Resource upload confirmed',
      resource: createdResource,
      lesson,
    });
  } catch (err) {
    if (confirmedKey) {
      await storageService.deleteObject({ key: confirmedKey }).catch(() => {});
    }
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

async function loadAuthorizedLessonResourceForRead(req) {
  const { lessonId, resourceId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(lessonId) || !mongoose.Types.ObjectId.isValid(resourceId)) {
    const err = new Error('Invalid lessonId or resourceId');
    err.statusCode = 400;
    throw err;
  }

  const lesson = await Lesson.findById(lessonId);
  if (!lesson) {
    const err = new Error('Lesson not found');
    err.statusCode = 404;
    throw err;
  }

  const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
  if (req.user.role !== 'SUPER_ADMIN' && lesson.universityId.toString() !== userUni) {
    const err = new Error('Unauthorized resource access');
    err.statusCode = 403;
    throw err;
  }

  const resource = lesson.resources.id(resourceId);
  if (!resource) {
    const err = new Error('Resource not found');
    err.statusCode = 404;
    throw err;
  }

  if (req.user.role === 'STUDENT') {
    if (lesson.status !== 'PUBLISHED') {
      const err = new Error('Lesson is not published');
      err.statusCode = 403;
      throw err;
    }
    if (resource.status === 'DRAFT') {
      const err = new Error('Resource is not published');
      err.statusCode = 403;
      throw err;
    }
    const studentId = req.user._id || req.user.id;
    const enrollment = await Enrollment.findOne({
      studentId,
      courseId: lesson.courseId,
      status: 'ACTIVE',
    }).lean();
    if (!enrollment) {
      const err = new Error('Must be actively enrolled in the course to access this resource');
      err.statusCode = 403;
      throw err;
    }
  } else {
    const hasAccess = await verifyTeacherCourseAccess(req.user, lesson.courseId);
    if (!hasAccess) {
      const err = new Error('You are not assigned as an instructor for this course');
      err.statusCode = 403;
      throw err;
    }
  }

  if (!resource.storageKey) {
    const err = new Error('This resource does not have an uploaded file in storage');
    err.statusCode = 404;
    throw err;
  }

  if (!storageService.isConfigured()) {
    const err = new Error('Object storage is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  return { lesson, resource };
}

export const downloadLessonResource = async (req, res) => {
  try {
    const { resource } = await loadAuthorizedLessonResourceForRead(req);

    const head = await storageService.headObject({ key: resource.storageKey });
    if (!head.exists) {
      return res.status(404).json({
        success: false,
        message: 'Resource file not found in object storage',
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

export const getLessonResourceContent = async (req, res) => {
  try {
    const { resource } = await loadAuthorizedLessonResourceForRead(req);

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
        message: 'Resource file not found in object storage',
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
      language: resource.language || 'plaintext',
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

export const deleteLessonResource = async (req, res) => {
  try {
    const lesson = await loadAuthorizedLessonForTeacher(req);
    const { resourceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(resourceId)) {
      return res.status(400).json({ success: false, message: 'Invalid resourceId' });
    }

    const resource = lesson.resources.id(resourceId);
    if (!resource) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }

    // Delete from object storage FIRST so storage failures do not silently drop DB metadata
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
    await lesson.save();

    res.json({
      success: true,
      message: 'Resource deleted successfully',
      lesson,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};
