import mongoose from 'mongoose';
import { Module } from '../models/Module.js';
import { Lesson, RESOURCE_TYPES, RESOURCE_STATUSES } from '../models/Lesson.js';
import { Course } from '../models/Course.js';
import { LessonProgress } from '../models/LessonProgress.js';
import { Assignment } from '../models/Assignment.js';
import { Enrollment } from '../models/Enrollment.js';
import { evaluateAssignmentCompletion } from '../services/lms/labProgressService.js';
import { storageService } from '../services/storage/storageService.js';

async function verifyTeacherCourseAccess(user, courseId) {
  if (user.role !== 'TEACHER') return true;
  if (!courseId) return false;
  const userId = (user._id || user.id).toString();
  const course = await Course.findById(courseId).select('instructors').lean();
  return Boolean(course?.instructors?.some((id) => id.toString() === userId));
}

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return true;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeAndValidateResources(resources = []) {
  if (!Array.isArray(resources)) {
    const err = new Error('resources must be an array');
    err.statusCode = 400;
    throw err;
  }

  return resources.map((res, idx) => {
    const title = String(res?.title || '').trim();
    if (!title) {
      const err = new Error(`Resource #${idx + 1} title is required`);
      err.statusCode = 400;
      throw err;
    }

    const rawUrl = res?.url ? String(res.url).trim() : '';
    if (rawUrl && !isSafeHttpUrl(rawUrl)) {
      const err = new Error(`Resource "${title}" has an invalid or unsafe URL scheme. Only http:// and https:// URLs are permitted.`);
      err.statusCode = 400;
      throw err;
    }

    const type = RESOURCE_TYPES.includes(res?.type) ? res.type : 'LINK';
    const status = RESOURCE_STATUSES.includes(res?.status) ? res.status : 'PUBLISHED';

    return {
      ...(res?._id ? { _id: res._id } : {}),
      title,
      description: res?.description ? String(res.description).trim() : '',
      type,
      url: rawUrl,
      codeSnippet: res?.codeSnippet !== undefined ? String(res.codeSnippet) : '',
      language: res?.language ? String(res.language).trim().toLowerCase() : 'javascript',
      status,
      storageKey: res?.storageKey || null,
      mimeType: res?.mimeType || null,
      fileSize: typeof res?.fileSize === 'number' ? res.fileSize : null,
      originalName: res?.originalName || null,
      uploadedBy: res?.uploadedBy || null,
      uploadedAt: res?.uploadedAt || null,
    };
  });
}

function filterVisibleResourcesForStudent(resources = []) {
  return (resources || [])
    .filter((r) => !r?.status || r.status === 'PUBLISHED')
    .map((r) => {
      const obj = typeof r.toObject === 'function' ? r.toObject() : { ...r };
      const hasUploadedFile = Boolean(obj.storageKey);
      delete obj.storageKey;
      delete obj.uploadedBy;
      return {
        ...obj,
        hasUploadedFile,
      };
    });
}

function maskTestCasesList(testCases = []) {
  return (testCases || []).map((tc) => ({
    _id: tc._id,
    name: tc.name,
    points: tc.points,
    isHidden: tc.isHidden === true,
    input: tc.isHidden ? '[HIDDEN_TEST_CASE]' : tc.input,
    expectedOutput: tc.isHidden ? '[HIDDEN_TEST_CASE]' : tc.expectedOutput,
  }));
}

function sanitizeAssignmentForCurriculum(assignment, isStudent) {
  const obj = typeof assignment.toObject === 'function' ? assignment.toObject() : assignment;
  if (isStudent) {
    if (Array.isArray(obj.testCases)) {
      obj.testCases = maskTestCasesList(obj.testCases);
    }
    if (Array.isArray(obj.exercises) && obj.exercises.length > 0) {
      obj.exercises = obj.exercises.map((ex) => ({
        ...ex,
        testCases: maskTestCasesList(ex.testCases),
      }));
    }
  }
  return obj;
}

export const getCourseCurriculum = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ success: false, message: 'Invalid courseId' });
    }
    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && course.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized course access' });
    }

    const isStudent = req.user.role === 'STUDENT';
    if (isStudent) {
      const studentId = req.user._id || req.user.id;
      const enrollment = await Enrollment.findOne({
        studentId,
        courseId,
        status: 'ACTIVE',
      }).lean();
      if (!enrollment) {
        return res.status(403).json({
          success: false,
          message: 'Must be actively enrolled in this course to view curriculum',
        });
      }
    }

    const [modules, lessons, rawCodingAssignments] = await Promise.all([
      Module.find({ courseId }).sort({ order: 1 }),
      Lesson.find({
        courseId,
        ...(isStudent ? { status: 'PUBLISHED' } : {}),
      }).sort({ order: 1 }),
      Assignment.find({
        universityId: course.universityId,
        courseId,
        $or: [{ type: 'CODING' }, { type: { $exists: false } }, { type: null }],
        ...(isStudent ? { status: 'PUBLISHED' } : {}),
      }).sort({ createdAt: 1 }),
    ]);

    const studentId = isStudent ? req.user._id || req.user.id : null;
    const codingAssignments = await Promise.all(
      rawCodingAssignments.map(async (a) => {
        const sanitized = sanitizeAssignmentForCurriculum(a, isStudent);
        if (isStudent && studentId) {
          sanitized.labProgress = await evaluateAssignmentCompletion(a, studentId);
        }
        return sanitized;
      })
    );
    const seenAssignmentIds = new Set();

    let progressMap = {};
    if (isStudent) {
      const studentId = req.user._id || req.user.id;
      const progressDocs = await LessonProgress.find({ studentId, courseId });
      progressDocs.forEach((p) => {
        progressMap[p.lessonId.toString()] = {
          completed: p.completed,
          completedAt: p.completedAt,
          lastOpenedAt: p.lastOpenedAt,
        };
      });
    }

    const curriculum = modules.map((mod) => {
      const modIdStr = mod._id.toString();
      const moduleLessons = lessons
        .filter((l) => l.moduleId.toString() === modIdStr)
        .map((l) => {
          const lObj = l.toObject();
          const lIdStr = l._id.toString();
          const prog = progressMap[lIdStr];
          const lessonActivities = codingAssignments.filter((a) => {
            const aId = a._id.toString();
            if (seenAssignmentIds.has(aId)) return false;
            if (a.lessonId && a.lessonId.toString() === lIdStr) {
              seenAssignmentIds.add(aId);
              return true;
            }
            return false;
          });
          return {
            ...lObj,
            ...(isStudent ? { resources: filterVisibleResourcesForStudent(lObj.resources) } : {}),
            isCompleted: prog ? prog.completed : false,
            lastOpenedAt: prog ? prog.lastOpenedAt : null,
            codingActivities: lessonActivities,
          };
        });

      const moduleActivities = codingAssignments.filter((a) => {
        const aId = a._id.toString();
        if (seenAssignmentIds.has(aId)) return false;
        if (a.moduleId && a.moduleId.toString() === modIdStr) {
          seenAssignmentIds.add(aId);
          return true;
        }
        return false;
      });

      return {
        ...mod.toObject(),
        lessons: moduleLessons,
        lessonsCount: moduleLessons.length,
        durationMinutes: moduleLessons.reduce((acc, curr) => acc + (curr.duration || 0), 0),
        codingActivities: moduleActivities,
      };
    });

    const courseCodingActivities = codingAssignments.filter((a) => !seenAssignmentIds.has(a._id.toString()));

    const totalLessons = lessons.length;
    const completedLessons = Object.values(progressMap).filter((p) => p.completed).length;
    const progressPercentage = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

    res.json({
      success: true,
      courseId,
      totalModules: modules.length,
      totalLessons,
      completedLessons,
      progressPercentage,
      curriculum,
      courseCodingActivities,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createModule = async (req, res) => {
  try {
    const { courseId } = req.params;
    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && course.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized course access' });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, course._id);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    const { title, description, order } = req.body;

    const moduleCount = await Module.countDocuments({ courseId });
    const moduleOrder = order !== undefined ? order : moduleCount;

    const newModule = await Module.create({
      courseId,
      universityId: course.universityId,
      title: title.trim(),
      description: description || '',
      order: moduleOrder,
      status: 'ACTIVE',
    });

    res.status(201).json({
      success: true,
      message: 'Module created successfully',
      module: {
        ...newModule.toObject(),
        lessons: [],
        lessonsCount: 0,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateModule = async (req, res) => {
  try {
    const module = await Module.findById(req.params.id);
    if (!module) {
      return res.status(404).json({ success: false, message: 'Module not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && module.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized module access' });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, module.courseId);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    const { title, description, order, status } = req.body;
    if (title) module.title = title.trim();
    if (description !== undefined) module.description = description;
    if (order !== undefined) module.order = order;
    if (status) module.status = status;

    await module.save();

    res.json({
      success: true,
      message: 'Module updated successfully',
      module,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteModule = async (req, res) => {
  try {
    const module = await Module.findById(req.params.id);
    if (!module) {
      return res.status(404).json({ success: false, message: 'Module not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && module.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized module access' });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, module.courseId);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    const moduleLessons = await Lesson.find({ moduleId: module._id }).select('resources.storageKey').lean();
    const keysToDelete = [];
    moduleLessons.forEach((l) => {
      (l.resources || []).forEach((r) => {
        if (r.storageKey) keysToDelete.push(r.storageKey);
      });
    });

    // Cascade delete lessons and progress
    await Promise.all([
      Lesson.deleteMany({ moduleId: module._id }),
      LessonProgress.deleteMany({ moduleId: module._id }),
      module.deleteOne(),
    ]);

    if (storageService.isConfigured() && keysToDelete.length > 0) {
      await Promise.allSettled(keysToDelete.map((key) => storageService.deleteObject({ key })));
    }

    res.json({
      success: true,
      message: 'Module and related lessons deleted successfully',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createLesson = async (req, res) => {
  try {
    const { moduleId } = req.params;
    const module = await Module.findById(moduleId);

    if (!module) {
      return res.status(404).json({ success: false, message: 'Module not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && module.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, module.courseId);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    const {
      title,
      description,
      content,
      type,
      resources,
      duration,
      order,
      status,
    } = req.body;

    const validatedResources = resources !== undefined ? normalizeAndValidateResources(resources) : [];

    const lessonCount = await Lesson.countDocuments({ moduleId });
    const lessonOrder = order !== undefined ? order : lessonCount;

    const lesson = await Lesson.create({
      courseId: module.courseId,
      moduleId,
      universityId: module.universityId,
      title: title.trim(),
      description: description || '',
      content: content || '',
      type: type || 'ARTICLE',
      resources: validatedResources,
      duration: duration || 15,
      order: lessonOrder,
      status: status || 'PUBLISHED',
      createdBy: req.user._id || req.user.id,
    });

    res.status(201).json({
      success: true,
      message: 'Lesson created successfully',
      lesson,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

export const getLessonById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lesson id' });
    }

    const lesson = await Lesson.findById(req.params.id)
      .populate('courseId', 'title code status')
      .populate('moduleId', 'title order');

    if (!lesson) {
      return res.status(404).json({ success: false, message: 'Lesson not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && lesson.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized lesson access' });
    }

    let progress = null;
    if (req.user.role === 'STUDENT') {
      if (lesson.status !== 'PUBLISHED') {
        return res.status(403).json({ success: false, message: 'Lesson is not published' });
      }

      const courseIdRef = lesson.courseId?._id || lesson.courseId;
      if (!courseIdRef) {
        return res.status(404).json({ success: false, message: 'Parent course not found' });
      }

      const studentId = req.user._id || req.user.id;
      const enrollment = await Enrollment.findOne({
        studentId,
        courseId: courseIdRef,
        status: 'ACTIVE',
      }).lean();
      if (!enrollment) {
        return res.status(403).json({
          success: false,
          message: 'Must be actively enrolled in the course to access this lesson',
        });
      }

      // Upsert progress document to track lastOpenedAt
      progress = await LessonProgress.findOneAndUpdate(
        { studentId, lessonId: lesson._id },
        {
          $setOnInsert: {
            universityId: lesson.universityId,
            courseId: courseIdRef,
            moduleId: lesson.moduleId._id || lesson.moduleId,
            completed: false,
          },
          $set: { lastOpenedAt: new Date() },
        },
        { upsert: true, new: true }
      );

      const lessonObj = lesson.toObject();
      lessonObj.resources = filterVisibleResourcesForStudent(lessonObj.resources);
      return res.json({
        success: true,
        lesson: lessonObj,
        progress,
      });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, lesson.courseId?._id || lesson.courseId);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    res.json({
      success: true,
      lesson,
      progress,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateLesson = async (req, res) => {
  try {
    const lesson = await Lesson.findById(req.params.id);
    if (!lesson) {
      return res.status(404).json({ success: false, message: 'Lesson not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && lesson.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized lesson access' });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, lesson.courseId);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    const fields = ['title', 'description', 'content', 'type', 'resources', 'duration', 'order', 'status', 'moduleId'];
    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        lesson[field] =
          field === 'resources' ? normalizeAndValidateResources(req.body.resources) : req.body[field];
      }
    });

    await lesson.save();

    res.json({
      success: true,
      message: 'Lesson updated successfully',
      lesson,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

export const deleteLesson = async (req, res) => {
  try {
    const lesson = await Lesson.findById(req.params.id);
    if (!lesson) {
      return res.status(404).json({ success: false, message: 'Lesson not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && lesson.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized lesson access' });
    }

    const hasTeacherAccess = await verifyTeacherCourseAccess(req.user, lesson.courseId);
    if (!hasTeacherAccess) {
      return res.status(403).json({ success: false, message: 'You are not assigned as an instructor for this course' });
    }

    const keysToDelete = (lesson.resources || [])
      .map((r) => r.storageKey)
      .filter(Boolean);

    await Promise.all([
      LessonProgress.deleteMany({ lessonId: lesson._id }),
      lesson.deleteOne(),
    ]);

    if (storageService.isConfigured() && keysToDelete.length > 0) {
      await Promise.allSettled(keysToDelete.map((key) => storageService.deleteObject({ key })));
    }

    res.json({
      success: true,
      message: 'Lesson deleted successfully',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
