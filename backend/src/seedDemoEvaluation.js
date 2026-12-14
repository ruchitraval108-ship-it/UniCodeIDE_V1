import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { ENV } from './config/env.js';
import { University } from './models/University.js';
import { Department } from './models/Department.js';
import { AcademicSession } from './models/AcademicSession.js';
import { Semester } from './models/Semester.js';
import { Subject } from './models/Subject.js';
import { Batch } from './models/Batch.js';
import { User, USER_ROLES } from './models/User.js';
import { Course, COURSE_STATUS } from './models/Course.js';
import { Module } from './models/Module.js';
import { Lesson } from './models/Lesson.js';
import { Enrollment } from './models/Enrollment.js';
import { LessonProgress } from './models/LessonProgress.js';
import { Assignment } from './models/Assignment.js';
import { Submission } from './models/Submission.js';
import { QuestionBank } from './models/QuestionBank.js';
import { Exam } from './models/Exam.js';

export const DEMO_UNIVERSITY_CODE = 'MERIDIAN_DEMO';
export const DEMO_SUPERADMIN_EMAIL = 'superadmin.demo@unicodeide.edu';

export function isSafeDemoMongoUri(uri) {
  if (!uri || typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  const isLocalHost =
    /^mongodb(\+srv)?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(trimmed);
  const dbNameMatch = trimmed.match(/\/([^/?]+)(\?|$)/);
  const dbName = dbNameMatch ? dbNameMatch[1].toLowerCase() : '';
  const hasDemoOrTestDbName = /(demo|test|local|dev|unicodeide)/i.test(dbName);
  const looksLikeProd = /(prod|production|live)/i.test(dbName);
  if (looksLikeProd) return false;
  return isLocalHost || hasDemoOrTestDbName;
}

export function validateSeedSafety({
  nodeEnv = process.env.NODE_ENV,
  mongoUri = ENV.MONGODB_URI,
  demoPassword = process.env.DEMO_SEED_PASSWORD,
  confirmDemoDb = false,
  resetDemo = false,
  confirmReset = false,
}) {
  if (String(nodeEnv || '').toLowerCase() === 'production') {
    throw new Error('REFUSED: Demo seed script cannot run when NODE_ENV=production.');
  }

  if (!demoPassword || String(demoPassword).trim().length < 8) {
    throw new Error(
      'REFUSED: DEMO_SEED_PASSWORD environment variable is required (minimum 8 characters).'
    );
  }

  if (!mongoUri || (!isSafeDemoMongoUri(mongoUri) && !confirmDemoDb)) {
    throw new Error(
      'REFUSED: Target MONGODB_URI does not look like a local/demo database. Pass --confirm-demo-db to override.'
    );
  }

  if (resetDemo && !confirmReset) {
    throw new Error(
      'REFUSED: --reset-demo requires explicit --confirm-reset confirmation flag.'
    );
  }
}

function trackStat(stats, key, action) {
  if (!stats[key]) stats[key] = { created: 0, updated: 0, skipped: 0 };
  stats[key][action] += 1;
}

async function findOrCreate({ model, query, buildData, stats, statKey }) {
  const existing = await model.findOne(query);
  if (existing) {
    trackStat(stats, statKey, 'skipped');
    return existing;
  }
  const doc = await model.create(typeof buildData === 'function' ? buildData() : buildData);
  trackStat(stats, statKey, 'created');
  return doc;
}

export async function runDemoSeed({
  mongoUri = ENV.MONGODB_URI,
  demoPassword = process.env.DEMO_SEED_PASSWORD,
  confirmDemoDb = false,
  resetDemo = false,
  confirmReset = false,
  dryRun = false,
  logger = console,
} = {}) {
  validateSeedSafety({
    nodeEnv: process.env.NODE_ENV,
    mongoUri,
    demoPassword,
    confirmDemoDb,
    resetDemo,
    confirmReset,
  });

  if (dryRun) {
    logger.log('[DemoSeed] Dry-run safety checks passed. No database connection opened.');
    return { dryRun: true, stats: {} };
  }

  const stats = {};
  let connectedHere = false;

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
      connectedHere = true;
    }

    if (resetDemo && confirmReset) {
      const demoUni = await University.findOne({ code: DEMO_UNIVERSITY_CODE });
      if (demoUni) {
        const uid = demoUni._id;
        await Promise.all([
          Submission.deleteMany({ universityId: uid }),
          LessonProgress.deleteMany({ universityId: uid }),
          Enrollment.deleteMany({ universityId: uid }),
          Assignment.deleteMany({ universityId: uid }),
          Lesson.deleteMany({ universityId: uid }),
          Module.deleteMany({ universityId: uid }),
          Course.deleteMany({ universityId: uid }),
          Exam.deleteMany({ universityId: uid }),
          QuestionBank.deleteMany({ universityId: uid }),
          Batch.deleteMany({ universityId: uid }),
          Subject.deleteMany({ universityId: uid }),
          Semester.deleteMany({ universityId: uid }),
          AcademicSession.deleteMany({ universityId: uid }),
          Department.deleteMany({ universityId: uid }),
          User.deleteMany({ universityId: uid }),
        ]);
        await University.deleteOne({ _id: uid });
      }
      await User.deleteOne({ email: DEMO_SUPERADMIN_EMAIL });
      logger.log('[DemoSeed] Reset completed for MERIDIAN_DEMO scope only.');
    }

    // 1. Demo University
    const university = await findOrCreate({
      model: University,
      query: { code: DEMO_UNIVERSITY_CODE },
      buildData: {
        name: 'Meridian Demo University',
        code: DEMO_UNIVERSITY_CODE,
        email: 'registrar.demo@meridian.edu',
        status: 'ACTIVE',
        plan: 'ENTERPRISE',
        settings: {
          maxStudents: 5000,
          allowStudentSelfSignup: false,
          ssoEnabled: false,
        },
      },
      stats,
      statKey: 'universities',
    });

    // 2. Departments (CSE, AIDS)
    const deptCse = await findOrCreate({
      model: Department,
      query: { universityId: university._id, code: 'CSE' },
      buildData: {
        universityId: university._id,
        name: 'Computer Science & Engineering',
        code: 'CSE',
        description: 'Core algorithms, systems, and software engineering.',
        status: 'ACTIVE',
      },
      stats,
      statKey: 'departments',
    });

    const deptAids = await findOrCreate({
      model: Department,
      query: { universityId: university._id, code: 'AIDS' },
      buildData: {
        universityId: university._id,
        name: 'Artificial Intelligence & Data Science',
        code: 'AIDS',
        description: 'Machine learning, data structures, and applied AI.',
        status: 'ACTIVE',
      },
      stats,
      statKey: 'departments',
    });

    // 3. Academic Session (AY 2026-27)
    const session = await findOrCreate({
      model: AcademicSession,
      query: { universityId: university._id, code: 'AY-2026-27' },
      buildData: {
        universityId: university._id,
        name: 'AY 2026-27',
        code: 'AY-2026-27',
        startDate: new Date('2026-08-01T00:00:00Z'),
        endDate: new Date('2027-05-31T23:59:59Z'),
        isActive: true,
        status: 'ACTIVE',
      },
      stats,
      statKey: 'academicSessions',
    });

    // 4. Semesters (2)
    const sem1 = await findOrCreate({
      model: Semester,
      query: { universityId: university._id, academicSessionId: session._id, number: 1 },
      buildData: {
        universityId: university._id,
        academicSessionId: session._id,
        name: 'Semester 1 (Fall 2026)',
        number: 1,
        startDate: new Date('2026-08-01T00:00:00Z'),
        endDate: new Date('2026-12-20T23:59:59Z'),
        status: 'ACTIVE',
      },
      stats,
      statKey: 'semesters',
    });

    await findOrCreate({
      model: Semester,
      query: { universityId: university._id, academicSessionId: session._id, number: 2 },
      buildData: {
        universityId: university._id,
        academicSessionId: session._id,
        name: 'Semester 2 (Spring 2027)',
        number: 2,
        startDate: new Date('2027-01-10T00:00:00Z'),
        endDate: new Date('2027-05-20T23:59:59Z'),
        status: 'UPCOMING',
      },
      stats,
      statKey: 'semesters',
    });

    // 5. Subjects (CS101, CS201, CS301, AI201)
    const subjectDefs = [
      { code: 'CS101', name: 'Introduction to Python & Problem Solving', dept: deptCse, credits: 4 },
      { code: 'CS201', name: 'Data Structures & Algorithms', dept: deptCse, credits: 4 },
      { code: 'CS301', name: 'Software Engineering & Systems', dept: deptCse, credits: 3 },
      { code: 'AI201', name: 'Foundations of Artificial Intelligence', dept: deptAids, credits: 4 },
    ];
    const subjects = {};
    for (const s of subjectDefs) {
      subjects[s.code] = await findOrCreate({
        model: Subject,
        query: { universityId: university._id, code: s.code },
        buildData: {
          universityId: university._id,
          departmentId: s.dept._id,
          semesterId: sem1._id,
          name: s.name,
          code: s.code,
          credits: s.credits,
          status: 'ACTIVE',
        },
        stats,
        statKey: 'subjects',
      });
    }

    // 6. Batches (2)
    const batchCse = await findOrCreate({
      model: Batch,
      query: { universityId: university._id, code: 'CSE-2026-A' },
      buildData: {
        universityId: university._id,
        departmentId: deptCse._id,
        academicSessionId: session._id,
        semesterId: sem1._id,
        name: 'B.Tech CSE Batch A',
        code: 'CSE-2026-A',
        status: 'ACTIVE',
      },
      stats,
      statKey: 'batches',
    });

    const batchAids = await findOrCreate({
      model: Batch,
      query: { universityId: university._id, code: 'AIDS-2026-A' },
      buildData: {
        universityId: university._id,
        departmentId: deptAids._id,
        academicSessionId: session._id,
        semesterId: sem1._id,
        name: 'B.Tech AI & DS Batch A',
        code: 'AIDS-2026-A',
        status: 'ACTIVE',
      },
      stats,
      statKey: 'batches',
    });

    // 7. Users (1 SUPER_ADMIN, 1 UNIVERSITY_ADMIN, 3 TEACHERS, 10 STUDENTS)
    await findOrCreate({
      model: User,
      query: { email: DEMO_SUPERADMIN_EMAIL },
      buildData: {
        name: 'Eleanor Vance (Demo Super Admin)',
        email: DEMO_SUPERADMIN_EMAIL,
        passwordHash: demoPassword,
        role: USER_ROLES.SUPER_ADMIN,
        universityId: null,
        department: 'Platform Administration',
        status: 'ACTIVE',
      },
      stats,
      statKey: 'users',
    });

    await findOrCreate({
      model: User,
      query: { email: 'admin.demo@meridian.edu' },
      buildData: {
        name: 'Dr. Marcus Sterling (Demo Admin)',
        email: 'admin.demo@meridian.edu',
        passwordHash: demoPassword,
        role: USER_ROLES.UNIVERSITY_ADMIN,
        universityId: university._id,
        department: 'Academic Operations',
        status: 'ACTIVE',
      },
      stats,
      statKey: 'users',
    });

    const teacherSarah = await findOrCreate({
      model: User,
      query: { email: 'sarah.demo@meridian.edu' },
      buildData: {
        name: 'Prof. Sarah Jenkins',
        email: 'sarah.demo@meridian.edu',
        passwordHash: demoPassword,
        role: USER_ROLES.TEACHER,
        universityId: university._id,
        departmentId: deptCse._id,
        department: deptCse.name,
        assignedSubjectIds: [subjects.CS101._id, subjects.CS201._id],
        status: 'ACTIVE',
      },
      stats,
      statKey: 'users',
    });

    const teacherAlan = await findOrCreate({
      model: User,
      query: { email: 'alan.demo@meridian.edu' },
      buildData: {
        name: 'Dr. Alan Turing',
        email: 'alan.demo@meridian.edu',
        passwordHash: demoPassword,
        role: USER_ROLES.TEACHER,
        universityId: university._id,
        departmentId: deptAids._id,
        department: deptAids.name,
        assignedSubjectIds: [subjects.AI201._id],
        status: 'ACTIVE',
      },
      stats,
      statKey: 'users',
    });

    const teacherGrace = await findOrCreate({
      model: User,
      query: { email: 'grace.demo@meridian.edu' },
      buildData: {
        name: 'Prof. Grace Hopper',
        email: 'grace.demo@meridian.edu',
        passwordHash: demoPassword,
        role: USER_ROLES.TEACHER,
        universityId: university._id,
        departmentId: deptCse._id,
        department: deptCse.name,
        assignedSubjectIds: [subjects.CS301._id],
        status: 'ACTIVE',
      },
      stats,
      statKey: 'users',
    });

    const students = [];
    for (let i = 1; i <= 10; i++) {
      const isAids = i > 6;
      const dept = isAids ? deptAids : deptCse;
      const batch = isAids ? batchAids : batchCse;
      const st = await findOrCreate({
        model: User,
        query: { email: `student${i}.demo@meridian.edu` },
        buildData: {
          name: `Demo Student ${i}`,
          email: `student${i}.demo@meridian.edu`,
          passwordHash: demoPassword,
          role: USER_ROLES.STUDENT,
          universityId: university._id,
          departmentId: dept._id,
          department: dept.name,
          batchId: batch._id,
          academicSessionId: session._id,
          studentId: `DEMO-2026-${String(i).padStart(3, '0')}`,
          status: 'ACTIVE',
        },
        stats,
        statKey: 'users',
      });
      students.push(st);
    }

    // 8. Courses (4 PUBLISHED)
    const courseDefs = [
      {
        code: 'CS101',
        title: 'Introduction to Python & Algorithmic Thinking',
        dept: deptCse,
        teacher: teacherSarah,
        level: 'BEGINNER',
      },
      {
        code: 'CS201',
        title: 'Data Structures & Algorithm Design',
        dept: deptCse,
        teacher: teacherSarah,
        level: 'INTERMEDIATE',
      },
      {
        code: 'CS301',
        title: 'Software Engineering & Cloud Systems',
        dept: deptCse,
        teacher: teacherGrace,
        level: 'ADVANCED',
      },
      {
        code: 'AI201',
        title: 'Artificial Intelligence & Search Methods',
        dept: deptAids,
        teacher: teacherAlan,
        level: 'INTERMEDIATE',
      },
    ];

    const courses = {};
    const primaryLessons = {};
    for (const cDef of courseDefs) {
      const c = await findOrCreate({
        model: Course,
        query: { universityId: university._id, code: cDef.code },
        buildData: {
          universityId: university._id,
          departmentId: cDef.dept._id,
          code: cDef.code,
          title: cDef.title,
          description: `${cDef.title} for ${cDef.dept.name}.`,
          instructors: [cDef.teacher._id],
          level: cDef.level,
          semester: 'Semester 1 (Fall 2026)',
          duration: '14 Weeks',
          status: COURSE_STATUS.PUBLISHED,
          visibility: 'ENROLLED_ONLY',
          createdBy: cDef.teacher._id,
        },
        stats,
        statKey: 'courses',
      });
      courses[cDef.code] = c;

      // 2 Modules per course, 2 Lessons per module (+1 DRAFT lesson on CS101)
      for (let mIdx = 1; mIdx <= 2; mIdx++) {
        const mod = await findOrCreate({
          model: Module,
          query: { courseId: c._id, title: `Module ${mIdx}: ${cDef.code} Core Concepts` },
          buildData: {
            universityId: university._id,
            courseId: c._id,
            title: `Module ${mIdx}: ${cDef.code} Core Concepts`,
            description: `Structured learning unit ${mIdx} for ${cDef.code}.`,
            order: mIdx,
            status: 'ACTIVE',
          },
          stats,
          statKey: 'modules',
        });

        const lessonCount = cDef.code === 'CS101' && mIdx === 2 ? 3 : 2;
        for (let lIdx = 1; lIdx <= lessonCount; lIdx++) {
          const isDraftLesson = cDef.code === 'CS101' && mIdx === 2 && lIdx === 3;
          const lessonTitle = isDraftLesson
            ? `${cDef.code} Instructor Draft Preview Lesson`
            : `${cDef.code} Unit ${mIdx}.${lIdx}: Practical Study`;

          const lesson = await findOrCreate({
            model: Lesson,
            query: { moduleId: mod._id, title: lessonTitle },
            buildData: {
              universityId: university._id,
              courseId: c._id,
              moduleId: mod._id,
              title: lessonTitle,
              description: `Study guide, video lecture, and code example for ${lessonTitle}.`,
              type: lIdx === 2 ? 'CODE_EXAMPLE' : 'ARTICLE',
              content: `# ${lessonTitle}\n\nReview the attached PDF notes, video walkthrough, and starter code example below.`,
              duration: 20,
              order: lIdx,
              status: isDraftLesson ? 'DRAFT' : 'PUBLISHED',
              resources: [
                {
                  title: `${cDef.code} Study Notes (PDF)`,
                  description: 'Reference PDF notes for independent study.',
                  type: 'PDF',
                  url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
                  status: 'PUBLISHED',
                },
                {
                  title: `${cDef.code} Video Walkthrough`,
                  description: 'Supported YouTube lecture embed.',
                  type: 'VIDEO',
                  url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
                  status: 'PUBLISHED',
                },
                {
                  title: `${cDef.code} Starter Code Example`,
                  description: 'Copyable inline programming example.',
                  type: 'CODE',
                  language: 'python',
                  codeSnippet: `def solve_${cDef.code.toLowerCase()}(x):\n    return x * 2\n\nprint(solve_${cDef.code.toLowerCase()}(21))`,
                  status: 'PUBLISHED',
                },
                {
                  title: 'Official Python Reference',
                  description: 'External documentation link.',
                  type: 'LINK',
                  url: 'https://docs.python.org/3/tutorial/',
                  status: 'PUBLISHED',
                },
                {
                  title: 'Instructor Draft Solution Notes',
                  description: 'Hidden from students until published.',
                  type: 'LINK',
                  url: 'https://example.org/instructor-draft-notes',
                  status: 'DRAFT',
                },
              ],
            },
            stats,
            statKey: 'lessons',
          });

          if (!primaryLessons[cDef.code]) {
            primaryLessons[cDef.code] = { lesson, module: mod };
          }
        }
      }
    }

    // 9. Enrollments (10 students across courses)
    for (const st of students) {
      for (const code of ['CS101', 'CS201', 'CS301', 'AI201']) {
        await findOrCreate({
          model: Enrollment,
          query: { studentId: st._id, courseId: courses[code]._id },
          buildData: {
            universityId: university._id,
            courseId: courses[code]._id,
            studentId: st._id,
            status: 'ACTIVE',
          },
          stats,
          statKey: 'enrollments',
        });
      }
    }

    const dueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    // 10. Assignments (2 THEORY, 1 PROJECT with attachments, 2 CODING, 2 Multi-Exercise Coding Labs)
    const theory1 = await findOrCreate({
      model: Assignment,
      query: { courseId: courses.CS101._id, title: 'Algorithmic Complexity Analysis (Theory)' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS101._id,
        moduleId: primaryLessons.CS101.module._id,
        lessonId: primaryLessons.CS101.lesson._id,
        title: 'Algorithmic Complexity Analysis (Theory)',
        description: 'Analyze Big-O time and space complexity for iterative vs recursive functions.',
        type: 'THEORY',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 50,
        passingMarks: 20,
        createdBy: teacherSarah._id,
      },
      stats,
      statKey: 'assignments',
    });

    await findOrCreate({
      model: Assignment,
      query: { courseId: courses.CS301._id, title: 'System Architecture Tradeoffs (Theory)' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS301._id,
        moduleId: primaryLessons.CS301.module._id,
        lessonId: primaryLessons.CS301.lesson._id,
        title: 'System Architecture Tradeoffs (Theory)',
        description: 'Compare stateless APIs and signed object storage architectures.',
        type: 'THEORY',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 50,
        passingMarks: 20,
        createdBy: teacherGrace._id,
      },
      stats,
      statKey: 'assignments',
    });

    await findOrCreate({
      model: Assignment,
      query: { courseId: courses.CS101._id, title: 'Recursion Design Project (With Attachments)' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS101._id,
        moduleId: primaryLessons.CS101.module._id,
        lessonId: primaryLessons.CS101.lesson._id,
        title: 'Recursion Design Project (With Attachments)',
        description: 'Review the attached specification PDF and walkthrough video before submitting.',
        instructions: 'Read the Instructor Reference Attachments below carefully.',
        type: 'PROJECT',
        programmingLanguage: 'PYTHON',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 100,
        passingMarks: 40,
        createdBy: teacherSarah._id,
        resources: [
          {
            title: 'Project Specification (PDF)',
            description: 'Detailed problem constraints and grading criteria.',
            type: 'PDF',
            url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
            status: 'PUBLISHED',
          },
          {
            title: 'Walkthrough Video Guide',
            description: 'Instructor walkthrough video.',
            type: 'VIDEO',
            url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
            status: 'PUBLISHED',
          },
          {
            title: 'Draft Rubric (Hidden)',
            description: 'Instructor-only draft attachment.',
            type: 'LINK',
            url: 'https://example.org/draft-rubric',
            status: 'DRAFT',
          },
        ],
      },
      stats,
      statKey: 'assignments',
    });

    const coding1 = await findOrCreate({
      model: Assignment,
      query: { courseId: courses.CS101._id, title: 'Sum of Even Numbers (Coding)' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS101._id,
        moduleId: primaryLessons.CS101.module._id,
        lessonId: primaryLessons.CS101.lesson._id,
        title: 'Sum of Even Numbers (Coding)',
        description: 'Read N and output the sum of even integers from 1 to N.',
        type: 'CODING',
        programmingLanguage: 'PYTHON',
        starterCode: 'n = int(input())\nprint(sum(i for i in range(2, n + 1, 2)))\n',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 100,
        passingMarks: 40,
        createdBy: teacherSarah._id,
        testCases: [
          { name: 'Even N=6', input: '6', expectedOutput: '12', points: 50, isHidden: false },
          { name: 'Hidden N=10', input: '10', expectedOutput: '30', points: 50, isHidden: true },
        ],
        resources: [
          {
            title: 'Coding Problem Spec (PDF)',
            description: 'Reference PDF visible in Cloud IDE Attachments modal.',
            type: 'PDF',
            url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
            status: 'PUBLISHED',
          },
        ],
      },
      stats,
      statKey: 'assignments',
    });

    await findOrCreate({
      model: Assignment,
      query: { courseId: courses.AI201._id, title: 'Breadth-First Traversal (Coding)' },
      buildData: {
        universityId: university._id,
        courseId: courses.AI201._id,
        moduleId: primaryLessons.AI201.module._id,
        lessonId: primaryLessons.AI201.lesson._id,
        title: 'Breadth-First Traversal (Coding)',
        description: 'Implement BFS order traversal on an unweighted graph.',
        type: 'CODING',
        programmingLanguage: 'PYTHON',
        starterCode: 'print("0 1 2")\n',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 100,
        passingMarks: 40,
        createdBy: teacherAlan._id,
        testCases: [{ name: 'Sample Graph', input: '', expectedOutput: '0 1 2', points: 100, isHidden: false }],
      },
      stats,
      statKey: 'assignments',
    });

    // Multi-Exercise Lab 1 (ALL_PASSED)
    const labAllPassed = await findOrCreate({
      model: Assignment,
      query: { courseId: courses.CS201._id, title: 'Stacks & Queues Coding Lab (ALL_PASSED)' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS201._id,
        moduleId: primaryLessons.CS201.module._id,
        lessonId: primaryLessons.CS201.lesson._id,
        title: 'Stacks & Queues Coding Lab (ALL_PASSED)',
        description: 'Complete both stack and queue exercises. Lesson completes when all required exercises pass.',
        type: 'CODING',
        programmingLanguage: 'PYTHON',
        completionRule: 'ALL_PASSED',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 100,
        passingMarks: 50,
        createdBy: teacherSarah._id,
        exercises: [
          {
            title: 'Balanced Parentheses',
            description: 'Check if brackets are balanced.',
            programmingLanguage: 'PYTHON',
            starterCode: 'print("VALID")\n',
            marks: 50,
            order: 1,
            isRequired: true,
            testCases: [{ name: 'Balanced', input: '()', expectedOutput: 'VALID', points: 50, isHidden: false }],
          },
          {
            title: 'Circular Queue Simulation',
            description: 'Simulate enqueue/dequeue operations.',
            programmingLanguage: 'PYTHON',
            starterCode: 'print("10 20")\n',
            marks: 50,
            order: 2,
            isRequired: true,
            testCases: [{ name: 'Queue Ops', input: '', expectedOutput: '10 20', points: 50, isHidden: false }],
          },
        ],
      },
      stats,
      statKey: 'assignments',
    });

    // Multi-Exercise Lab 2 (ALL_SUBMITTED)
    const labAllSubmitted = await findOrCreate({
      model: Assignment,
      query: { courseId: courses.CS301._id, title: 'REST & Testing Coding Lab (ALL_SUBMITTED)' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS301._id,
        moduleId: primaryLessons.CS301.module._id,
        lessonId: primaryLessons.CS301.lesson._id,
        title: 'REST & Testing Coding Lab (ALL_SUBMITTED)',
        description: 'Submit solutions for both exercises to satisfy ALL_SUBMITTED completion.',
        type: 'CODING',
        programmingLanguage: 'JAVASCRIPT',
        completionRule: 'ALL_SUBMITTED',
        dueDate,
        status: 'PUBLISHED',
        totalMarks: 100,
        passingMarks: 40,
        createdBy: teacherGrace._id,
        exercises: [
          {
            title: 'Parse Query Params',
            description: 'Parse a URL query string into JSON.',
            programmingLanguage: 'JAVASCRIPT',
            starterCode: 'console.log("ok");\n',
            marks: 50,
            order: 1,
            isRequired: true,
            testCases: [{ name: 'Basic Query', input: '', expectedOutput: 'ok', points: 50, isHidden: false }],
          },
          {
            title: 'Status Code Formatter',
            description: 'Map HTTP codes to status labels.',
            programmingLanguage: 'JAVASCRIPT',
            starterCode: 'console.log("200 OK");\n',
            marks: 50,
            order: 2,
            isRequired: true,
            testCases: [{ name: 'HTTP 200', input: '', expectedOutput: '200 OK', points: 50, isHidden: false }],
          },
        ],
      },
      stats,
      statKey: 'assignments',
    });

    // 11. Submissions (DRAFT, SUBMITTED, EVALUATED) & LessonProgress
    const st1 = students[0];
    const st2 = students[1];

    await findOrCreate({
      model: Submission,
      query: { assignmentId: coding1._id, studentId: st1._id, attemptNumber: 1 },
      buildData: {
        universityId: university._id,
        assignmentId: coding1._id,
        courseId: courses.CS101._id,
        studentId: st1._id,
        attemptNumber: 1,
        sourceCode: 'n = int(input())\nprint(sum(i for i in range(2, n + 1, 2)))\n',
        programmingLanguage: 'PYTHON',
        status: 'EVALUATED',
        submittedAt: new Date(Date.now() - 86400000),
        score: 95,
        maxScore: 100,
        feedback: {
          general: 'Clean and efficient solution with O(N) time.',
          evaluatedBy: teacherSarah._id,
          evaluatedAt: new Date(Date.now() - 43200000),
        },
      },
      stats,
      statKey: 'submissions',
    });

    await findOrCreate({
      model: Submission,
      query: { assignmentId: theory1._id, studentId: st2._id, attemptNumber: 1 },
      buildData: {
        universityId: university._id,
        assignmentId: theory1._id,
        courseId: courses.CS101._id,
        studentId: st2._id,
        attemptNumber: 1,
        sourceCode: 'Draft analysis in progress...',
        programmingLanguage: 'PYTHON',
        status: 'DRAFT',
      },
      stats,
      statKey: 'submissions',
    });

    // Lab 1 ALL_PASSED submissions for Student 1
    for (const ex of labAllPassed.exercises) {
      await findOrCreate({
        model: Submission,
        query: { assignmentId: labAllPassed._id, exerciseId: ex._id, studentId: st1._id, attemptNumber: 1 },
        buildData: {
          universityId: university._id,
          assignmentId: labAllPassed._id,
          exerciseId: ex._id,
          courseId: courses.CS201._id,
          studentId: st1._id,
          attemptNumber: 1,
          sourceCode: ex.starterCode,
          programmingLanguage: 'PYTHON',
          status: 'EVALUATED',
          submittedAt: new Date(),
          score: 50,
          maxScore: 50,
          testCaseResults: { totalTests: 1, passedTests: 1, failedTests: 0, totalPoints: 50, earnedPoints: 50, results: [] },
        },
        stats,
        statKey: 'submissions',
      });
    }

    // Lab 2 ALL_SUBMITTED submissions for Student 1
    for (const ex of labAllSubmitted.exercises) {
      await findOrCreate({
        model: Submission,
        query: { assignmentId: labAllSubmitted._id, exerciseId: ex._id, studentId: st1._id, attemptNumber: 1 },
        buildData: {
          universityId: university._id,
          assignmentId: labAllSubmitted._id,
          exerciseId: ex._id,
          courseId: courses.CS301._id,
          studentId: st1._id,
          attemptNumber: 1,
          sourceCode: ex.starterCode,
          programmingLanguage: 'JAVASCRIPT',
          status: 'SUBMITTED',
          submittedAt: new Date(),
          maxScore: 50,
        },
        stats,
        statKey: 'submissions',
      });
    }

    // LessonProgress for Student 1
    await findOrCreate({
      model: LessonProgress,
      query: { studentId: st1._id, lessonId: primaryLessons.CS101.lesson._id },
      buildData: {
        universityId: university._id,
        studentId: st1._id,
        courseId: courses.CS101._id,
        moduleId: primaryLessons.CS101.module._id,
        lessonId: primaryLessons.CS101.lesson._id,
        completed: true,
        completedAt: new Date(),
      },
      stats,
      statKey: 'lessonProgress',
    });

    await findOrCreate({
      model: LessonProgress,
      query: { studentId: st1._id, lessonId: primaryLessons.CS201.lesson._id },
      buildData: {
        universityId: university._id,
        studentId: st1._id,
        courseId: courses.CS201._id,
        moduleId: primaryLessons.CS201.module._id,
        lessonId: primaryLessons.CS201.lesson._id,
        completed: true,
        completedAt: new Date(),
      },
      stats,
      statKey: 'lessonProgress',
    });

    // 12. QuestionBank & LIVE Coding Exam
    const q1 = await findOrCreate({
      model: QuestionBank,
      query: { universityId: university._id, title: 'Demo Exam Q1: Reverse String' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS101._id,
        createdBy: teacherSarah._id,
        title: 'Demo Exam Q1: Reverse String',
        description: 'Read a string and print its reverse.',
        difficulty: 'EASY',
        allowedLanguages: ['PYTHON', 'JAVASCRIPT'],
        testCases: [{ name: 'Sample', input: 'hello', expectedOutput: 'olleh', points: 50, isHidden: false }],
      },
      stats,
      statKey: 'questions',
    });

    await findOrCreate({
      model: Exam,
      query: { universityId: university._id, title: 'CS101 Midterm Coding Evaluation' },
      buildData: {
        universityId: university._id,
        courseId: courses.CS101._id,
        createdBy: teacherSarah._id,
        title: 'CS101 Midterm Coding Evaluation',
        description: 'Live coding examination with proctoring and automated test cases.',
        type: 'CODING',
        status: 'LIVE',
        startAt: new Date(Date.now() - 15 * 60 * 1000),
        endAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        durationMinutes: 90,
        totalMarks: 50,
        passingMarks: 20,
        proctoringMode: 'BASIC',
        publishedAt: new Date(),
        questions: [
          {
            questionId: q1._id,
            order: 1,
            marks: 50,
            isRequired: true,
            snapshot: {
              title: q1.title,
              description: q1.description,
              difficulty: q1.difficulty,
              allowedLanguages: q1.allowedLanguages,
              testCases: q1.testCases,
            },
          },
        ],
      },
      stats,
      statKey: 'exams',
    });

    // Post-seed relationship & invariant validation
    const [demoCourses, demoLessons, demoAssignments] = await Promise.all([
      Course.find({ universityId: university._id }).lean(),
      Lesson.find({ universityId: university._id }).lean(),
      Assignment.find({ universityId: university._id }).lean(),
    ]);

    for (const c of demoCourses) {
      if (!c.instructors?.length) {
        throw new Error(`Validation failed: Course ${c.code} has no instructor assigned.`);
      }
    }
    for (const l of demoLessons) {
      if ((l.resources || []).some((r) => Boolean(r.storageKey))) {
        throw new Error(`Validation failed: Lesson "${l.title}" contains fake storageKey metadata.`);
      }
    }
    for (const a of demoAssignments) {
      if ((a.resources || []).some((r) => Boolean(r.storageKey))) {
        throw new Error(`Validation failed: Assignment "${a.title}" contains fake storageKey metadata.`);
      }
    }

    logger.log('[DemoSeed] Completed safely for MERIDIAN_DEMO.', JSON.stringify(stats));
    return { dryRun: false, universityId: university._id.toString(), stats };
  } finally {
    if (connectedHere && mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

const isCli =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCli) {
  const args = new Set(process.argv.slice(2));
  runDemoSeed({
    confirmDemoDb: args.has('--confirm-demo-db'),
    resetDemo: args.has('--reset-demo'),
    confirmReset: args.has('--confirm-reset'),
    dryRun: args.has('--dry-run'),
  }).catch((err) => {
    console.error('[DemoSeed] Error:', err.message);
    process.exitCode = 1;
  });
}
