import mongoose from 'mongoose';
import crypto from 'crypto';
import { User, USER_ROLES } from '../models/User.js';
import { University } from '../models/University.js';
import { Department } from '../models/Department.js';
import { Subject } from '../models/Subject.js';
import { Batch } from '../models/Batch.js';
import { AcademicSession } from '../models/AcademicSession.js';
import { Course } from '../models/Course.js';
import { Enrollment } from '../models/Enrollment.js';
import { resolveTenantUniversityId } from './academicController.js';
import { sendSuccess, sendError } from '../utils/response.js';

function sanitizeUser(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete obj.passwordHash;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpires;
  return obj;
}

async function assertTenantRef(Model, id, universityId, label) {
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
// UNIVERSITY TEACHERS MANAGEMENT
// ==========================================

export const getUniversityTeachers = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { search = '', departmentId = '', status = '', page = 1, limit = 15 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));

    const filter = { universityId, role: USER_ROLES.TEACHER };
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      filter.departmentId = departmentId;
    }
    if (status && ['ACTIVE', 'INACTIVE', 'PENDING'].includes(status)) {
      filter.status = status;
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { department: rx }];
    }

    const [teachers, total] = await Promise.all([
      User.find(filter)
        .populate('departmentId', 'name code')
        .populate('assignedSubjectIds', 'name code')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      User.countDocuments(filter),
    ]);

    const teacherIds = teachers.map((t) => t._id);
    const courses = await Course.find({
      universityId,
      instructors: { $in: teacherIds },
    }).select('title code instructors');

    const courseMap = {};
    courses.forEach((c) => {
      (c.instructors || []).forEach((instId) => {
        const key = instId.toString();
        if (!courseMap[key]) courseMap[key] = [];
        courseMap[key].push({ _id: c._id, code: c.code, title: c.title });
      });
    });

    const enriched = teachers.map((t) => ({
      ...sanitizeUser(t),
      assignedCourses: courseMap[t._id.toString()] || [],
    }));

    return sendSuccess(res, {
      teachers: enriched,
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

export const createUniversityTeacher = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const {
      name,
      email,
      password,
      departmentId = null,
      phone = '',
      assignedSubjectIds = [],
      status = 'ACTIVE',
    } = req.body;

    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return sendError(res, 'Teacher name, email, and initial password are required', 400);
    }
    if (password.length < 8) {
      return sendError(res, 'Initial password must be at least 8 characters long', 400);
    }

    let deptName = '';
    if (departmentId) {
      const dept = await assertTenantRef(Department, departmentId, universityId, 'Department');
      deptName = dept.name;
    }

    const validSubjectIds = [];
    if (Array.isArray(assignedSubjectIds)) {
      for (const sid of assignedSubjectIds) {
        if (sid) {
          await assertTenantRef(Subject, sid, universityId, 'Subject');
          validSubjectIds.push(sid);
        }
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return sendError(res, `Account with email '${normalizedEmail}' already exists`, 409);
    }

    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: password,
      role: USER_ROLES.TEACHER,
      universityId,
      departmentId: departmentId || null,
      department: deptName,
      phone: phone.trim(),
      assignedSubjectIds: validSubjectIds,
      status: ['ACTIVE', 'INACTIVE', 'PENDING'].includes(status) ? status : 'ACTIVE',
    });

    const populated = await User.findById(created._id)
      .populate('departmentId', 'name code')
      .populate('assignedSubjectIds', 'name code');

    return sendSuccess(
      res,
      { teacher: { ...sanitizeUser(populated), assignedCourses: [] } },
      'Teacher account created successfully',
      201
    );
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

export const updateUniversityTeacher = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return sendError(res, 'Invalid teacher ID', 400);

    const teacher = await User.findById(id);
    if (
      !teacher ||
      teacher.role !== USER_ROLES.TEACHER ||
      teacher.universityId?.toString() !== universityId?.toString()
    ) {
      return sendError(res, 'Teacher not found in your university', 404);
    }

    const { name, departmentId, phone, assignedSubjectIds, status } = req.body;
    if (name !== undefined && name.trim()) teacher.name = name.trim();
    if (phone !== undefined) teacher.phone = phone.trim();

    if (departmentId !== undefined) {
      if (departmentId) {
        const dept = await assertTenantRef(Department, departmentId, universityId, 'Department');
        teacher.departmentId = dept._id;
        teacher.department = dept.name;
      } else {
        teacher.departmentId = null;
        teacher.department = '';
      }
    }

    if (Array.isArray(assignedSubjectIds)) {
      const validIds = [];
      for (const sid of assignedSubjectIds) {
        if (sid) {
          await assertTenantRef(Subject, sid, universityId, 'Subject');
          validIds.push(sid);
        }
      }
      teacher.assignedSubjectIds = validIds;
    }

    if (status !== undefined && ['ACTIVE', 'INACTIVE', 'PENDING'].includes(status)) {
      teacher.status = status;
    }

    await teacher.save();
    const populated = await User.findById(teacher._id)
      .populate('departmentId', 'name code')
      .populate('assignedSubjectIds', 'name code');

    return sendSuccess(res, { teacher: sanitizeUser(populated) }, 'Teacher updated successfully');
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

// ==========================================
// UNIVERSITY STUDENTS MANAGEMENT
// ==========================================

export const getUniversityStudents = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { search = '', departmentId = '', batchId = '', status = '', page = 1, limit = 15 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));

    const filter = { universityId, role: USER_ROLES.STUDENT };
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) filter.departmentId = departmentId;
    if (batchId && mongoose.Types.ObjectId.isValid(batchId)) filter.batchId = batchId;
    if (status && ['ACTIVE', 'INACTIVE', 'PENDING'].includes(status)) filter.status = status;
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { studentId: rx }, { department: rx }];
    }

    const [students, total] = await Promise.all([
      User.find(filter)
        .populate('departmentId', 'name code')
        .populate('batchId', 'name code')
        .populate('academicSessionId', 'name code')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      User.countDocuments(filter),
    ]);

    const studentIds = students.map((s) => s._id);
    const enrollments = await Enrollment.find({
      universityId,
      studentId: { $in: studentIds },
      status: 'ACTIVE',
    }).populate('courseId', 'code title');

    const enrollMap = {};
    enrollments.forEach((e) => {
      const key = e.studentId.toString();
      if (!enrollMap[key]) enrollMap[key] = [];
      if (e.courseId) enrollMap[key].push({ _id: e.courseId._id, code: e.courseId.code, title: e.courseId.title });
    });

    const enriched = students.map((s) => ({
      ...sanitizeUser(s),
      enrolledCourses: enrollMap[s._id.toString()] || [],
    }));

    return sendSuccess(res, {
      students: enriched,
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

export const createUniversityStudent = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const {
      name,
      email,
      password,
      studentId = '',
      departmentId = null,
      batchId = null,
      academicSessionId = null,
      status = 'ACTIVE',
    } = req.body;

    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return sendError(res, 'Student name, email, and initial password are required', 400);
    }
    if (password.length < 8) {
      return sendError(res, 'Initial password must be at least 8 characters long', 400);
    }

    let deptName = '';
    if (departmentId) {
      const dept = await assertTenantRef(Department, departmentId, universityId, 'Department');
      deptName = dept.name;
    }
    if (batchId) await assertTenantRef(Batch, batchId, universityId, 'Batch');
    if (academicSessionId) await assertTenantRef(AcademicSession, academicSessionId, universityId, 'Academic session');

    const normalizedEmail = email.trim().toLowerCase();
    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail) {
      return sendError(res, `Account with email '${normalizedEmail}' already exists`, 409);
    }

    if (studentId && studentId.trim()) {
      const dupRoll = await User.findOne({ universityId, studentId: studentId.trim() });
      if (dupRoll) {
        return sendError(res, `Student ID '${studentId.trim()}' already exists in your university`, 409);
      }
    }

    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: password,
      role: USER_ROLES.STUDENT,
      universityId,
      studentId: studentId.trim(),
      departmentId: departmentId || null,
      department: deptName,
      batchId: batchId || null,
      academicSessionId: academicSessionId || null,
      status: ['ACTIVE', 'INACTIVE', 'PENDING'].includes(status) ? status : 'ACTIVE',
    });

    const populated = await User.findById(created._id)
      .populate('departmentId', 'name code')
      .populate('batchId', 'name code')
      .populate('academicSessionId', 'name code');

    return sendSuccess(
      res,
      { student: { ...sanitizeUser(populated), enrolledCourses: [] } },
      'Student account created successfully',
      201
    );
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

export const updateUniversityStudent = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return sendError(res, 'Invalid student ID', 400);

    const student = await User.findById(id);
    if (
      !student ||
      student.role !== USER_ROLES.STUDENT ||
      student.universityId?.toString() !== universityId?.toString()
    ) {
      return sendError(res, 'Student not found in your university', 404);
    }

    const { name, studentId, departmentId, batchId, academicSessionId, status } = req.body;
    if (name !== undefined && name.trim()) student.name = name.trim();
    if (studentId !== undefined) {
      const trimmedId = studentId.trim();
      if (trimmedId && trimmedId !== student.studentId) {
        const dup = await User.findOne({ universityId, studentId: trimmedId, _id: { $ne: student._id } });
        if (dup) return sendError(res, `Student ID '${trimmedId}' already exists`, 409);
      }
      student.studentId = trimmedId;
    }

    if (departmentId !== undefined) {
      if (departmentId) {
        const dept = await assertTenantRef(Department, departmentId, universityId, 'Department');
        student.departmentId = dept._id;
        student.department = dept.name;
      } else {
        student.departmentId = null;
        student.department = '';
      }
    }
    if (batchId !== undefined) {
      if (batchId) await assertTenantRef(Batch, batchId, universityId, 'Batch');
      student.batchId = batchId || null;
    }
    if (academicSessionId !== undefined) {
      if (academicSessionId) await assertTenantRef(AcademicSession, academicSessionId, universityId, 'Academic session');
      student.academicSessionId = academicSessionId || null;
    }
    if (status !== undefined && ['ACTIVE', 'INACTIVE', 'PENDING'].includes(status)) {
      student.status = status;
    }

    await student.save();
    const populated = await User.findById(student._id)
      .populate('departmentId', 'name code')
      .populate('batchId', 'name code')
      .populate('academicSessionId', 'name code');

    return sendSuccess(res, { student: sanitizeUser(populated) }, 'Student updated successfully');
  } catch (error) {
    if (error.statusCode) return sendError(res, error.message, error.statusCode);
    next(error);
  }
};

// ==========================================
// CSV STUDENT IMPORT (VALIDATED PREVIEW + COMMIT)
// ==========================================

export const importUniversityStudentsCsv = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const { rows = [], dryRun = true } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return sendError(res, 'CSV must contain at least one student row', 400);
    }
    if (rows.length > 500) {
      return sendError(res, 'Maximum 500 rows per CSV import batch', 400);
    }

    const [departments, batches, sessions, existingUsers] = await Promise.all([
      Department.find({ universityId }),
      Batch.find({ universityId }),
      AcademicSession.find({ universityId }),
      User.find({ universityId }).select('email studentId'),
    ]);

    const deptByCode = new Map(departments.map((d) => [d.code.toUpperCase(), d]));
    const batchByCode = new Map(batches.map((b) => [b.code.toUpperCase(), b]));
    const sessionByCode = new Map(sessions.map((s) => [s.code.toUpperCase(), s]));

    const existingEmails = new Set((await User.find({}).select('email')).map((u) => u.email.toLowerCase()));
    const existingStudentIds = new Set(existingUsers.filter((u) => u.studentId).map((u) => u.studentId.trim()));
    const seenCsvEmails = new Set();
    const seenCsvStudentIds = new Set();

    const validRows = [];
    const invalidRows = [];

    rows.forEach((rawRow, idx) => {
      const rowNumber = idx + 1;
      const name = String(rawRow.name || '').trim();
      const email = String(rawRow.email || '').trim().toLowerCase();
      const studentId = String(rawRow.studentId || '').trim();
      const departmentCode = String(rawRow.departmentCode || '').trim().toUpperCase();
      const batchCode = String(rawRow.batchCode || '').trim().toUpperCase();
      const sessionCode = String(rawRow.sessionCode || '').trim().toUpperCase();

      const errors = [];
      if (!name) errors.push('Missing name');
      if (!email || !/\S+@\S+\.\S+/.test(email)) errors.push('Invalid or missing email');
      if (email && existingEmails.has(email)) errors.push('Email already registered in system');
      if (email && seenCsvEmails.has(email)) errors.push('Duplicate email within CSV');
      if (studentId && existingStudentIds.has(studentId)) errors.push('Student ID already exists in university');
      if (studentId && seenCsvStudentIds.has(studentId)) errors.push('Duplicate Student ID within CSV');

      let deptDoc = null;
      if (departmentCode) {
        deptDoc = deptByCode.get(departmentCode) || null;
        if (!deptDoc) errors.push(`Unknown departmentCode '${departmentCode}'`);
      }

      let batchDoc = null;
      if (batchCode) {
        batchDoc = batchByCode.get(batchCode) || null;
        if (!batchDoc) errors.push(`Unknown batchCode '${batchCode}'`);
      }

      let sessionDoc = null;
      if (sessionCode) {
        sessionDoc = sessionByCode.get(sessionCode) || null;
        if (!sessionDoc) errors.push(`Unknown sessionCode '${sessionCode}'`);
      }

      if (email) seenCsvEmails.add(email);
      if (studentId) seenCsvStudentIds.add(studentId);

      if (errors.length > 0) {
        invalidRows.push({ rowNumber, name, email, studentId, errors });
      } else {
        validRows.push({
          rowNumber,
          name,
          email,
          studentId,
          departmentId: deptDoc?._id || null,
          department: deptDoc?.name || '',
          batchId: batchDoc?._id || null,
          academicSessionId: sessionDoc?._id || batchDoc?.academicSessionId || null,
        });
      }
    });

    if (dryRun) {
      return sendSuccess(res, {
        dryRun: true,
        summary: {
          total: rows.length,
          valid: validRows.length,
          invalid: invalidRows.length,
          imported: 0,
        },
        validRows,
        invalidRows,
      }, 'CSV validation preview completed');
    }

    if (validRows.length === 0) {
      return sendError(res, 'No valid rows available to import', 400, { invalidRows });
    }

    // Create accounts with random secure initial password hash and PENDING status (no email sent)
    const createdStudents = [];
    for (const vr of validRows) {
      const tempSecret = crypto.randomBytes(16).toString('hex');
      const created = await User.create({
        name: vr.name,
        email: vr.email,
        passwordHash: tempSecret,
        role: USER_ROLES.STUDENT,
        universityId,
        studentId: vr.studentId,
        departmentId: vr.departmentId,
        department: vr.department,
        batchId: vr.batchId,
        academicSessionId: vr.academicSessionId,
        status: 'PENDING',
      });
      createdStudents.push(sanitizeUser(created));
    }

    return sendSuccess(
      res,
      {
        dryRun: false,
        summary: {
          total: rows.length,
          valid: validRows.length,
          invalid: invalidRows.length,
          imported: createdStudents.length,
        },
        importedCount: createdStudents.length,
        invalidRows,
        note: 'Accounts created with PENDING status. No invitation emails were sent (SMTP not configured in Phase 1).',
      },
      `Imported ${createdStudents.length} student accounts`,
      201
    );
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UNIVERSITY REPORTS & SETTINGS
// ==========================================

export const getUniversityReports = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);
    const uniObjId = new mongoose.Types.ObjectId(universityId);

    const [
      totalStudents,
      totalTeachers,
      totalDepartments,
      totalCourses,
      totalBatches,
      activeSessions,
      studentsByDept,
      studentsByBatch,
    ] = await Promise.all([
      User.countDocuments({ universityId: uniObjId, role: USER_ROLES.STUDENT }),
      User.countDocuments({ universityId: uniObjId, role: USER_ROLES.TEACHER }),
      Department.countDocuments({ universityId: uniObjId }),
      Course.countDocuments({ universityId: uniObjId }),
      Batch.countDocuments({ universityId: uniObjId }),
      AcademicSession.countDocuments({ universityId: uniObjId, status: 'ACTIVE' }),
      User.aggregate([
        { $match: { universityId: uniObjId, role: USER_ROLES.STUDENT } },
        { $group: { _id: '$departmentId', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'departments',
            localField: '_id',
            foreignField: '_id',
            as: 'dept',
          },
        },
        {
          $project: {
            departmentId: '$_id',
            name: { $ifNull: [{ $arrayElemAt: ['$dept.name', 0] }, 'Unassigned'] },
            code: { $ifNull: [{ $arrayElemAt: ['$dept.code', 0] }, 'N/A'] },
            studentCount: '$count',
          },
        },
        { $sort: { studentCount: -1 } },
      ]),
      User.aggregate([
        { $match: { universityId: uniObjId, role: USER_ROLES.STUDENT } },
        { $group: { _id: '$batchId', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'batches',
            localField: '_id',
            foreignField: '_id',
            as: 'batch',
          },
        },
        {
          $project: {
            batchId: '$_id',
            name: { $ifNull: [{ $arrayElemAt: ['$batch.name', 0] }, 'Unassigned'] },
            code: { $ifNull: [{ $arrayElemAt: ['$batch.code', 0] }, 'N/A'] },
            studentCount: '$count',
          },
        },
        { $sort: { studentCount: -1 } },
      ]),
    ]);

    return sendSuccess(res, {
      summary: {
        totalStudents,
        totalTeachers,
        totalDepartments,
        totalCourses,
        totalBatches,
        activeSessions,
      },
      studentsByDepartment: studentsByDept,
      studentsByBatch: studentsByBatch,
    });
  } catch (error) {
    next(error);
  }
};

export const getUniversitySettings = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const university = await University.findById(universityId);
    if (!university) return sendError(res, 'University not found', 404);

    return sendSuccess(res, { university });
  } catch (error) {
    next(error);
  }
};

export const updateUniversitySettings = async (req, res, next) => {
  try {
    const universityId = resolveTenantUniversityId(req);
    if (!universityId) return sendError(res, 'University context is required', 400);

    const university = await University.findById(universityId);
    if (!university) return sendError(res, 'University not found', 404);

    // Strictly restrict what a University Admin can update (no plan/status/code/ownership escalation)
    const { name, domain, phone, address, website, contactPerson, settings } = req.body;
    if (name !== undefined && name.trim()) university.name = name.trim();
    if (domain !== undefined) university.domain = domain.trim().toLowerCase();
    if (phone !== undefined) university.phone = phone.trim();
    if (address !== undefined) university.address = address.trim();
    if (website !== undefined) university.website = website.trim();
    if (contactPerson !== undefined) university.contactPerson = contactPerson.trim();

    if (settings && typeof settings === 'object') {
      university.settings = {
        ...university.settings?.toObject?.(),
        ...university.settings,
        ...(settings.allowStudentSelfSignup !== undefined && {
          allowStudentSelfSignup: Boolean(settings.allowStudentSelfSignup),
        }),
        ...(settings.labSubnet !== undefined && { labSubnet: String(settings.labSubnet).trim() }),
      };
    }

    await university.save();
    return sendSuccess(res, { university }, 'University settings saved successfully');
  } catch (error) {
    next(error);
  }
};
