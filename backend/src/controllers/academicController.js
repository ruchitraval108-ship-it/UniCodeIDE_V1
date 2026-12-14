import mongoose from 'mongoose';
import { AcademicSession } from '../models/AcademicSession.js';
import { Semester } from '../models/Semester.js';
import { Subject } from '../models/Subject.js';
import { Batch } from '../models/Batch.js';
import { Department } from '../models/Department.js';
import { User, USER_ROLES } from '../models/User.js';
import { sendSuccess, sendError } from '../utils/response.js';

export function resolveTenantUniversityId(req) {
  if (req.user.role === USER_ROLES.SUPER_ADMIN) {
    return req.query.universityId || req.body.universityId || null;
  }
  const raw = req.user.universityId?._id?.toString() || req.user.universityId?.toString() || null;
  if (raw && !mongoose.Types.ObjectId.isValid(raw)) {
    return null;
  }
  return raw;
}

async function verifySameTenantRef(Model, id, universityId, label) {
  if (!id) return null;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error(`Invalid ${label} ID`);
    err.statusCode = 400;
    throw err;
  }
  const doc = await Model.findById(id);
  if (!doc || doc.universityId.toString() !== universityId.toString()) {
    const err = new Error(`${label} not found in your university`);
    err.statusCode = 404;
    throw err;
  }
  return doc;
}

// ==========================================
// ACADEMIC SESSIONS
// ==========================================

export const getAcademicSessions = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const filter = { universityId };
    if (req.query.status) filter.status = req.query.status;

    const sessions = await AcademicSession.find(filter).sort({ startDate: -1 });
    return sendSuccess(res, { sessions });
  } catch (error) {
    next(error);
  }
};

export const createAcademicSession = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { name, code, startDate, endDate, status = 'UPCOMING', isActive = false } = req.body;
    if (!name || !code || !startDate || !endDate) {
      return sendError(res, 'Session name, code, startDate, and endDate are required', 400);
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return sendError(res, 'endDate must be a valid date after startDate', 400);
    }

    const normalizedCode = code.trim().toUpperCase();
    const existing = await AcademicSession.findOne({ universityId, code: normalizedCode });
    if (existing) {
      return sendError(res, `Academic session '${normalizedCode}' already exists`, 409);
    }

    if (isActive || status === 'ACTIVE') {
      await AcademicSession.updateMany(
        { universityId, isActive: true },
        { $set: { isActive: false } }
      );
    }

    const session = await AcademicSession.create({
      universityId,
      name: name.trim(),
      code: normalizedCode,
      startDate: start,
      endDate: end,
      isActive: Boolean(isActive || status === 'ACTIVE'),
      status: isActive ? 'ACTIVE' : status,
    });

    return sendSuccess(res, { session }, 'Academic session created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const updateAcademicSession = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const session = await verifySameTenantRef(AcademicSession, req.params.id, universityId, 'Academic session');

    const { name, code, startDate, endDate, status, isActive } = req.body;
    if (code !== undefined && code.trim().toUpperCase() !== session.code) {
      const normalizedCode = code.trim().toUpperCase();
      const dup = await AcademicSession.findOne({ universityId, code: normalizedCode, _id: { $ne: session._id } });
      if (dup) return sendError(res, `Academic session code '${normalizedCode}' already exists`, 409);
      session.code = normalizedCode;
    }

    if (name !== undefined && name.trim()) session.name = name.trim();
    if (startDate !== undefined) session.startDate = new Date(startDate);
    if (endDate !== undefined) session.endDate = new Date(endDate);
    if (session.endDate <= session.startDate) {
      return sendError(res, 'endDate must be after startDate', 400);
    }

    if (isActive === true || status === 'ACTIVE') {
      await AcademicSession.updateMany(
        { universityId, _id: { $ne: session._id }, isActive: true },
        { $set: { isActive: false } }
      );
      session.isActive = true;
      session.status = 'ACTIVE';
    } else if (status !== undefined) {
      session.status = status;
      if (status === 'CLOSED') session.isActive = false;
    }

    await session.save();
    return sendSuccess(res, { session }, 'Academic session updated successfully');
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

// ==========================================
// SEMESTERS
// ==========================================

export const getSemesters = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const filter = { universityId };
    if (req.query.academicSessionId && mongoose.Types.ObjectId.isValid(req.query.academicSessionId)) {
      filter.academicSessionId = req.query.academicSessionId;
    }
    if (req.query.status) filter.status = req.query.status;

    const semesters = await Semester.find(filter)
      .populate('academicSessionId', 'name code status')
      .sort({ number: 1, startDate: 1 });

    return sendSuccess(res, { semesters });
  } catch (error) {
    next(error);
  }
};

export const createSemester = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { academicSessionId, name, number, startDate, endDate, status = 'UPCOMING' } = req.body;
    if (!academicSessionId || !name || number === undefined || !startDate || !endDate) {
      return sendError(res, 'academicSessionId, name, number, startDate, and endDate are required', 400);
    }

    await verifySameTenantRef(AcademicSession, academicSessionId, universityId, 'Academic session');

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return sendError(res, 'endDate must be after startDate', 400);
    }

    const dup = await Semester.findOne({ universityId, academicSessionId, number: Number(number) });
    if (dup) {
      return sendError(res, `Semester number ${number} already exists in this academic session`, 409);
    }

    const semester = await Semester.create({
      universityId,
      academicSessionId,
      name: name.trim(),
      number: Number(number),
      startDate: start,
      endDate: end,
      status,
    });

    const populated = await Semester.findById(semester._id).populate('academicSessionId', 'name code status');
    return sendSuccess(res, { semester: populated }, 'Semester created successfully', 201);
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

export const updateSemester = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const semester = await verifySameTenantRef(Semester, req.params.id, universityId, 'Semester');

    const { name, number, startDate, endDate, status, academicSessionId } = req.body;
    if (academicSessionId) {
      await verifySameTenantRef(AcademicSession, academicSessionId, universityId, 'Academic session');
      semester.academicSessionId = academicSessionId;
    }
    if (name !== undefined && name.trim()) semester.name = name.trim();
    if (number !== undefined) semester.number = Number(number);
    if (startDate !== undefined) semester.startDate = new Date(startDate);
    if (endDate !== undefined) semester.endDate = new Date(endDate);
    if (semester.endDate <= semester.startDate) {
      return sendError(res, 'endDate must be after startDate', 400);
    }
    if (status !== undefined) semester.status = status;

    await semester.save();
    const populated = await Semester.findById(semester._id).populate('academicSessionId', 'name code status');
    return sendSuccess(res, { semester: populated }, 'Semester updated successfully');
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

// ==========================================
// SUBJECTS
// ==========================================

export const getSubjects = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const filter = { universityId };
    if (req.query.departmentId && mongoose.Types.ObjectId.isValid(req.query.departmentId)) {
      filter.departmentId = req.query.departmentId;
    }
    if (req.query.semesterId && mongoose.Types.ObjectId.isValid(req.query.semesterId)) {
      filter.semesterId = req.query.semesterId;
    }
    if (req.query.status) filter.status = req.query.status;

    const subjects = await Subject.find(filter)
      .populate('departmentId', 'name code')
      .populate('semesterId', 'name number')
      .sort({ code: 1 });

    return sendSuccess(res, { subjects });
  } catch (error) {
    next(error);
  }
};

export const createSubject = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { departmentId, semesterId = null, name, code, credits = 3, description = '' } = req.body;
    if (!departmentId || !name || !code) {
      return sendError(res, 'departmentId, subject name, and subject code are required', 400);
    }

    await verifySameTenantRef(Department, departmentId, universityId, 'Department');
    if (semesterId) {
      await verifySameTenantRef(Semester, semesterId, universityId, 'Semester');
    }

    const normalizedCode = code.trim().toUpperCase();
    const dup = await Subject.findOne({ universityId, code: normalizedCode });
    if (dup) {
      return sendError(res, `Subject code '${normalizedCode}' already exists in this university`, 409);
    }

    const subject = await Subject.create({
      universityId,
      departmentId,
      semesterId: semesterId || null,
      name: name.trim(),
      code: normalizedCode,
      credits: Number(credits) || 3,
      description: description.trim(),
    });

    const populated = await Subject.findById(subject._id)
      .populate('departmentId', 'name code')
      .populate('semesterId', 'name number');

    return sendSuccess(res, { subject: populated }, 'Subject created successfully', 201);
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

export const updateSubject = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const subject = await verifySameTenantRef(Subject, req.params.id, universityId, 'Subject');

    const { departmentId, semesterId, name, code, credits, description, status } = req.body;
    if (departmentId) {
      await verifySameTenantRef(Department, departmentId, universityId, 'Department');
      subject.departmentId = departmentId;
    }
    if (semesterId !== undefined) {
      if (semesterId) await verifySameTenantRef(Semester, semesterId, universityId, 'Semester');
      subject.semesterId = semesterId || null;
    }
    if (code !== undefined && code.trim().toUpperCase() !== subject.code) {
      const normalizedCode = code.trim().toUpperCase();
      const dup = await Subject.findOne({ universityId, code: normalizedCode, _id: { $ne: subject._id } });
      if (dup) return sendError(res, `Subject code '${normalizedCode}' already exists`, 409);
      subject.code = normalizedCode;
    }
    if (name !== undefined && name.trim()) subject.name = name.trim();
    if (credits !== undefined) subject.credits = Number(credits);
    if (description !== undefined) subject.description = description.trim();
    if (status !== undefined) subject.status = status;

    await subject.save();
    const populated = await Subject.findById(subject._id)
      .populate('departmentId', 'name code')
      .populate('semesterId', 'name number');

    return sendSuccess(res, { subject: populated }, 'Subject updated successfully');
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

// ==========================================
// BATCHES
// ==========================================

export const getBatches = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { search = '', departmentId = '', academicSessionId = '', status = '', page = 1, limit = 12 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));

    const filter = { universityId };
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) filter.departmentId = departmentId;
    if (academicSessionId && mongoose.Types.ObjectId.isValid(academicSessionId)) filter.academicSessionId = academicSessionId;
    if (status && ['ACTIVE', 'INACTIVE'].includes(status)) filter.status = status;
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { code: rx }];
    }

    const [batches, total] = await Promise.all([
      Batch.find(filter)
        .populate('departmentId', 'name code')
        .populate('academicSessionId', 'name code status')
        .populate('semesterId', 'name number')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      Batch.countDocuments(filter),
    ]);

    const batchIds = batches.map((b) => b._id);
    const studentCounts = await User.aggregate([
      { $match: { universityId: new mongoose.Types.ObjectId(universityId), role: USER_ROLES.STUDENT, batchId: { $in: batchIds } } },
      { $group: { _id: '$batchId', count: { $sum: 1 } } },
    ]);

    const countMap = {};
    studentCounts.forEach((c) => {
      countMap[c._id.toString()] = c.count;
    });

    const enriched = batches.map((b) => ({
      ...b.toObject(),
      studentCount: countMap[b._id.toString()] || 0,
    }));

    return sendSuccess(res, {
      batches: enriched,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createBatch = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { departmentId, academicSessionId, semesterId = null, name, code, status = 'ACTIVE' } = req.body;
    if (!departmentId || !academicSessionId || !name || !code) {
      return sendError(res, 'departmentId, academicSessionId, batch name, and batch code are required', 400);
    }

    await verifySameTenantRef(Department, departmentId, universityId, 'Department');
    await verifySameTenantRef(AcademicSession, academicSessionId, universityId, 'Academic session');
    if (semesterId) {
      await verifySameTenantRef(Semester, semesterId, universityId, 'Semester');
    }

    const normalizedCode = code.trim().toUpperCase();
    const dup = await Batch.findOne({ universityId, code: normalizedCode });
    if (dup) {
      return sendError(res, `Batch code '${normalizedCode}' already exists in this university`, 409);
    }

    const batch = await Batch.create({
      universityId,
      departmentId,
      academicSessionId,
      semesterId: semesterId || null,
      name: name.trim(),
      code: normalizedCode,
      status,
    });

    const populated = await Batch.findById(batch._id)
      .populate('departmentId', 'name code')
      .populate('academicSessionId', 'name code status')
      .populate('semesterId', 'name number');

    return sendSuccess(res, { batch: { ...populated.toObject(), studentCount: 0 } }, 'Batch created successfully', 201);
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

export const updateBatch = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const batch = await verifySameTenantRef(Batch, req.params.id, universityId, 'Batch');

    const { departmentId, academicSessionId, semesterId, name, code, status } = req.body;
    if (departmentId) {
      await verifySameTenantRef(Department, departmentId, universityId, 'Department');
      batch.departmentId = departmentId;
    }
    if (academicSessionId) {
      await verifySameTenantRef(AcademicSession, academicSessionId, universityId, 'Academic session');
      batch.academicSessionId = academicSessionId;
    }
    if (semesterId !== undefined) {
      if (semesterId) await verifySameTenantRef(Semester, semesterId, universityId, 'Semester');
      batch.semesterId = semesterId || null;
    }
    if (code !== undefined && code.trim().toUpperCase() !== batch.code) {
      const normalizedCode = code.trim().toUpperCase();
      const dup = await Batch.findOne({ universityId, code: normalizedCode, _id: { $ne: batch._id } });
      if (dup) return sendError(res, `Batch code '${normalizedCode}' already exists`, 409);
      batch.code = normalizedCode;
    }
    if (name !== undefined && name.trim()) batch.name = name.trim();
    if (status !== undefined) batch.status = status;

    await batch.save();
    const populated = await Batch.findById(batch._id)
      .populate('departmentId', 'name code')
      .populate('academicSessionId', 'name code status')
      .populate('semesterId', 'name number');

    const studentCount = await User.countDocuments({
      universityId,
      role: USER_ROLES.STUDENT,
      batchId: batch._id,
    });

    return sendSuccess(res, { batch: { ...populated.toObject(), studentCount } }, 'Batch updated successfully');
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

export const getBatchStudents = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const batch = await verifySameTenantRef(Batch, req.params.id, universityId, 'Batch');

    const students = await User.find({
      universityId,
      role: USER_ROLES.STUDENT,
      batchId: batch._id,
    })
      .select('-passwordHash -resetPasswordToken -resetPasswordExpires')
      .sort({ name: 1 });

    return sendSuccess(res, { batch, students });
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};
