import mongoose from 'mongoose';
import { University } from '../models/University.js';
import { User, USER_ROLES } from '../models/User.js';
import { Course } from '../models/Course.js';
import { Department } from '../models/Department.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { Exam } from '../models/Exam.js';
import { ExecutionJob } from '../models/ExecutionJob.js';
import { Workspace } from '../models/Workspace.js';
import { getDBStatus } from '../config/db.js';
import { ENV } from '../config/env.js';
import { checkExecutionEngineHealth } from '../services/execution/dockerService.js';
import { EXECUTION_DEFAULTS } from '../services/execution/executionSecurity.js';
import { sendSuccess, sendError } from '../utils/response.js';

const ALLOWED_UNIVERSITY_STATUSES = ['ACTIVE', 'SUSPENDED', 'TRIAL'];
const ALLOWED_UNIVERSITY_PLANS = ['STARTER', 'PROFESSIONAL', 'ENTERPRISE'];
const ALLOWED_USER_STATUSES = ['ACTIVE', 'INACTIVE', 'PENDING'];
const ASSIGNABLE_ROLES = [
  USER_ROLES.UNIVERSITY_ADMIN,
  USER_ROLES.TEACHER,
  USER_ROLES.STUDENT,
];

function sanitizeUser(userDoc) {
  if (!userDoc) return null;
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  delete obj.passwordHash;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpires;
  return obj;
}

// ==========================================
// UNIVERSITIES MANAGEMENT
// ==========================================

export const getUniversities = async (req, res, next) => {
  try {
    const { search = '', status = '', plan = '', page = 1, limit = 10 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const filter = {};
    if (status && ALLOWED_UNIVERSITY_STATUSES.includes(status)) {
      filter.status = status;
    }
    if (plan && ALLOWED_UNIVERSITY_PLANS.includes(plan)) {
      filter.plan = plan;
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { code: rx }, { email: rx }, { domain: rx }];
    }

    const [universities, total] = await Promise.all([
      University.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      University.countDocuments(filter),
    ]);

    const uniIds = universities.map((u) => u._id);
    const userStats = await User.aggregate([
      { $match: { universityId: { $in: uniIds } } },
      {
        $group: {
          _id: '$universityId',
          totalUsers: { $sum: 1 },
          teachersCount: { $sum: { $cond: [{ $eq: ['$role', USER_ROLES.TEACHER] }, 1, 0] } },
          studentsCount: { $sum: { $cond: [{ $eq: ['$role', USER_ROLES.STUDENT] }, 1, 0] } },
          adminsCount: { $sum: { $cond: [{ $eq: ['$role', USER_ROLES.UNIVERSITY_ADMIN] }, 1, 0] } },
        },
      },
    ]);

    const statsMap = {};
    userStats.forEach((s) => {
      statsMap[s._id.toString()] = s;
    });

    const enriched = universities.map((u) => {
      const s = statsMap[u._id.toString()] || {};
      return {
        ...u.toObject(),
        counts: {
          users: s.totalUsers || 0,
          teachers: s.teachersCount || 0,
          students: s.studentsCount || 0,
          admins: s.adminsCount || 0,
        },
      };
    });

    return sendSuccess(res, {
      universities: enriched,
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

export const createUniversity = async (req, res, next) => {
  try {
    const {
      name,
      code,
      email,
      domain = '',
      phone = '',
      address = '',
      website = '',
      contactPerson = '',
      plan = 'STARTER',
      status = 'ACTIVE',
      settings = {},
    } = req.body;

    if (!name || !name.trim() || !code || !code.trim() || !email || !email.trim()) {
      return sendError(res, 'University name, code, and official email are required', 400);
    }

    const normalizedCode = code.trim().toUpperCase();
    const existing = await University.findOne({ code: normalizedCode });
    if (existing) {
      return sendError(res, `University with code '${normalizedCode}' already exists`, 409);
    }

    if (!ALLOWED_UNIVERSITY_PLANS.includes(plan)) {
      return sendError(res, 'Invalid university plan specified', 400);
    }
    if (!ALLOWED_UNIVERSITY_STATUSES.includes(status)) {
      return sendError(res, 'Invalid university status specified', 400);
    }

    const university = await University.create({
      name: name.trim(),
      code: normalizedCode,
      email: email.trim().toLowerCase(),
      domain: domain.trim().toLowerCase(),
      phone: phone.trim(),
      address: address.trim(),
      website: website.trim(),
      contactPerson: contactPerson.trim(),
      plan,
      status,
      settings: {
        maxStudents: Number(settings.maxStudents) || 500,
        allowStudentSelfSignup: settings.allowStudentSelfSignup !== undefined ? Boolean(settings.allowStudentSelfSignup) : true,
        ssoEnabled: Boolean(settings.ssoEnabled),
      },
    });

    return sendSuccess(
      res,
      { university },
      'University tenant created successfully',
      201
    );
  } catch (error) {
    next(error);
  }
};

export const getUniversityById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid university ID', 400);
    }

    const university = await University.findById(id);
    if (!university) {
      return sendError(res, 'University not found', 404);
    }

    const [totalUsers, teachers, students, admins, departments, courses] = await Promise.all([
      User.countDocuments({ universityId: university._id }),
      User.countDocuments({ universityId: university._id, role: USER_ROLES.TEACHER }),
      User.countDocuments({ universityId: university._id, role: USER_ROLES.STUDENT }),
      User.countDocuments({ universityId: university._id, role: USER_ROLES.UNIVERSITY_ADMIN }),
      Department.countDocuments({ universityId: university._id }),
      Course.countDocuments({ universityId: university._id }),
    ]);

    return sendSuccess(res, {
      university: {
        ...university.toObject(),
        counts: { users: totalUsers, teachers, students, admins, departments, courses },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateUniversity = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid university ID', 400);
    }

    const university = await University.findById(id);
    if (!university) {
      return sendError(res, 'University not found', 404);
    }

    const {
      name,
      code,
      email,
      domain,
      phone,
      address,
      website,
      contactPerson,
      plan,
      settings,
    } = req.body;

    if (code !== undefined && code.trim().toUpperCase() !== university.code) {
      const normalizedCode = code.trim().toUpperCase();
      const conflict = await University.findOne({ code: normalizedCode, _id: { $ne: id } });
      if (conflict) {
        return sendError(res, `University code '${normalizedCode}' is already in use`, 409);
      }
      university.code = normalizedCode;
    }

    if (name !== undefined && name.trim()) university.name = name.trim();
    if (email !== undefined && email.trim()) university.email = email.trim().toLowerCase();
    if (domain !== undefined) university.domain = domain.trim().toLowerCase();
    if (phone !== undefined) university.phone = phone.trim();
    if (address !== undefined) university.address = address.trim();
    if (website !== undefined) university.website = website.trim();
    if (contactPerson !== undefined) university.contactPerson = contactPerson.trim();

    if (plan !== undefined) {
      if (!ALLOWED_UNIVERSITY_PLANS.includes(plan)) {
        return sendError(res, 'Invalid university plan specified', 400);
      }
      university.plan = plan;
    }

    if (settings && typeof settings === 'object') {
      university.settings = {
        ...university.settings?.toObject?.(),
        ...university.settings,
        ...(settings.maxStudents !== undefined && { maxStudents: Number(settings.maxStudents) || 500 }),
        ...(settings.allowStudentSelfSignup !== undefined && { allowStudentSelfSignup: Boolean(settings.allowStudentSelfSignup) }),
        ...(settings.ssoEnabled !== undefined && { ssoEnabled: Boolean(settings.ssoEnabled) }),
      };
    }

    await university.save();
    return sendSuccess(res, { university }, 'University updated successfully');
  } catch (error) {
    next(error);
  }
};

export const updateUniversityStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid university ID', 400);
    }

    if (!status || !ALLOWED_UNIVERSITY_STATUSES.includes(status)) {
      return sendError(res, `Status must be one of: ${ALLOWED_UNIVERSITY_STATUSES.join(', ')}`, 400);
    }

    const university = await University.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true }
    );

    if (!university) {
      return sendError(res, 'University not found', 404);
    }

    return sendSuccess(res, { university }, `University status updated to ${status}`);
  } catch (error) {
    next(error);
  }
};

// ==========================================
// PLATFORM USER MANAGEMENT
// ==========================================

export const getPlatformUsers = async (req, res, next) => {
  try {
    const { search = '', role = '', universityId = '', status = '', page = 1, limit = 15 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));

    const filter = {};
    if (role && Object.values(USER_ROLES).includes(role)) {
      filter.role = role;
    }
    if (status && ALLOWED_USER_STATUSES.includes(status)) {
      filter.status = status;
    }
    if (universityId) {
      if (!mongoose.Types.ObjectId.isValid(universityId)) {
        return sendError(res, 'Invalid universityId filter', 400);
      }
      filter.universityId = universityId;
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { department: rx }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate('universityId', 'name code status')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      User.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      users: users.map(sanitizeUser),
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

export const createPlatformUser = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role = USER_ROLES.UNIVERSITY_ADMIN,
      universityId,
      department = '',
      status = 'ACTIVE',
    } = req.body;

    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return sendError(res, 'Name, email, and initial password are required', 400);
    }
    if (password.length < 8) {
      return sendError(res, 'Initial password must be at least 8 characters long', 400);
    }
    if (!ASSIGNABLE_ROLES.includes(role)) {
      return sendError(
        res,
        'Super Admin cannot provision additional SUPER_ADMIN accounts via user invite; select UNIVERSITY_ADMIN, TEACHER, or STUDENT',
        403
      );
    }
    if (!universityId || !mongoose.Types.ObjectId.isValid(universityId)) {
      return sendError(res, 'A valid universityId is required for non-super-admin users', 400);
    }
    if (!ALLOWED_USER_STATUSES.includes(status)) {
      return sendError(res, 'Invalid account status', 400);
    }

    const university = await University.findById(universityId);
    if (!university) {
      return sendError(res, 'Target university not found', 404);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return sendError(res, `An account with email '${normalizedEmail}' already exists`, 409);
    }

    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: password,
      role,
      universityId: university._id,
      department: department.trim(),
      status,
    });

    const populated = await User.findById(created._id).populate('universityId', 'name code status');
    return sendSuccess(res, { user: sanitizeUser(populated) }, 'User account created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getPlatformUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid user ID', 400);
    }

    const user = await User.findById(id).populate('universityId', 'name code status');
    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    return sendSuccess(res, { user: sanitizeUser(user) });
  } catch (error) {
    next(error);
  }
};

export const updatePlatformUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid user ID', 400);
    }

    const user = await User.findById(id);
    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const currentAdminId = (req.user._id || req.user.id)?.toString();
    const { name, department, role, universityId } = req.body;

    if (role !== undefined && role !== user.role) {
      if (user._id.toString() === currentAdminId) {
        return sendError(res, 'You cannot change your own role', 403);
      }
      if (!ASSIGNABLE_ROLES.includes(role)) {
        return sendError(res, 'Privilege escalation to SUPER_ADMIN is prohibited', 403);
      }
      user.role = role;
    }

    if (universityId !== undefined) {
      if (user.role === USER_ROLES.SUPER_ADMIN) {
        user.universityId = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(universityId)) {
          return sendError(res, 'Invalid universityId', 400);
        }
        const uni = await University.findById(universityId);
        if (!uni) {
          return sendError(res, 'Target university not found', 404);
        }
        user.universityId = uni._id;
      }
    }

    if (name !== undefined && name.trim()) user.name = name.trim();
    if (department !== undefined) user.department = department.trim();

    await user.save();
    const populated = await User.findById(user._id).populate('universityId', 'name code status');
    return sendSuccess(res, { user: sanitizeUser(populated) }, 'User updated successfully');
  } catch (error) {
    next(error);
  }
};

export const updatePlatformUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid user ID', 400);
    }
    if (!status || !ALLOWED_USER_STATUSES.includes(status)) {
      return sendError(res, `Status must be one of: ${ALLOWED_USER_STATUSES.join(', ')}`, 400);
    }

    const currentAdminId = (req.user._id || req.user.id)?.toString();
    if (id === currentAdminId && status !== 'ACTIVE') {
      return sendError(res, 'You cannot deactivate your own Super Admin account', 403);
    }

    const user = await User.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true }
    ).populate('universityId', 'name code status');

    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    return sendSuccess(res, { user: sanitizeUser(user) }, `User status updated to ${status}`);
  } catch (error) {
    next(error);
  }
};

// ==========================================
// PLATFORM ANALYTICS, HEALTH & CONFIG
// ==========================================

export const getPlatformAnalytics = async (req, res, next) => {
  try {
    const [
      totalUniversities,
      activeUniversities,
      totalUsers,
      totalTeachers,
      totalStudents,
      totalCourses,
      totalAssignments,
      totalSubmissions,
      totalExams,
      totalWorkspaces,
      totalExecutions,
      recentUniversities,
      usersByRole,
    ] = await Promise.all([
      University.countDocuments({}),
      University.countDocuments({ status: 'ACTIVE' }),
      User.countDocuments({}),
      User.countDocuments({ role: USER_ROLES.TEACHER }),
      User.countDocuments({ role: USER_ROLES.STUDENT }),
      Course.countDocuments({}),
      Assignment.countDocuments({}),
      Submission.countDocuments({}),
      Exam.countDocuments({}),
      Workspace.countDocuments({}),
      ExecutionJob.countDocuments({}),
      University.find({}).sort({ createdAt: -1 }).limit(5).select('name code status plan createdAt'),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    ]);

    return sendSuccess(res, {
      totals: {
        universities: totalUniversities,
        activeUniversities,
        users: totalUsers,
        teachers: totalTeachers,
        students: totalStudents,
        courses: totalCourses,
        assignments: totalAssignments,
        submissions: totalSubmissions,
        exams: totalExams,
        workspaces: totalWorkspaces,
        executions: totalExecutions,
      },
      usersByRole: usersByRole.map((r) => ({ role: r._id, count: r.count })),
      recentUniversities,
    });
  } catch (error) {
    next(error);
  }
};

export const getPlatformHealth = async (req, res, next) => {
  try {
    const dbConnected = getDBStatus();
    let dockerHealth = { available: false, message: 'Not checked' };
    try {
      dockerHealth = await checkExecutionEngineHealth();
    } catch (err) {
      dockerHealth = { available: false, message: err.message };
    }

    const mem = process.memoryUsage();
    return sendSuccess(res, {
      status: dbConnected ? 'OPERATIONAL' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      environment: ENV.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      },
      subsystems: [
        {
          name: 'Express.js Core API Gateway',
          status: 'OPERATIONAL',
          details: `Running in ${ENV.NODE_ENV} mode on port ${ENV.PORT}`,
        },
        {
          name: 'MongoDB Atlas Persistence',
          status: dbConnected ? 'OPERATIONAL' : 'OFFLINE',
          details: dbConnected ? 'Connected via Mongoose 8 ODM' : 'Database disconnected',
        },
        {
          name: 'Docker Container Sandbox Engine',
          status: dockerHealth.available ? 'OPERATIONAL' : 'UNAVAILABLE',
          details: dockerHealth.available
            ? `Docker daemon ready (${dockerHealth.version || 'active'})`
            : dockerHealth.message || 'Docker daemon unavailable in current host environment',
        },
      ],
    });
  } catch (error) {
    next(error);
  }
};

export const getPlatformSettings = async (req, res, next) => {
  try {
    return sendSuccess(res, {
      environment: ENV.NODE_ENV,
      executionLimits: {
        timeoutMs: EXECUTION_DEFAULTS.TIMEOUT_MS,
        maxTimeoutMs: EXECUTION_DEFAULTS.MAX_TIMEOUT_MS,
        memoryMb: EXECUTION_DEFAULTS.MEMORY_MB,
        maxMemoryMb: EXECUTION_DEFAULTS.MAX_MEMORY_MB,
        cpuLimit: EXECUTION_DEFAULTS.CPU_LIMIT,
        pidsLimit: EXECUTION_DEFAULTS.PIDS_LIMIT,
        outputLimitBytes: EXECUTION_DEFAULTS.OUTPUT_LIMIT_BYTES,
        maxConcurrentExecutions: EXECUTION_DEFAULTS.MAX_CONCURRENT_EXECUTIONS,
        maxRequestsPerMinute: EXECUTION_DEFAULTS.MAX_REQUESTS_PER_MINUTE,
      },
    });
  } catch (error) {
    next(error);
  }
};
