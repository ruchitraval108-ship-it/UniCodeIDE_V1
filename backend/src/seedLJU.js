import dns from 'node:dns';
import mongoose from 'mongoose';
import { ENV } from './config/env.js';
import { University } from './models/University.js';
import { User, USER_ROLES } from './models/User.js';
import { Department } from './models/Department.js';
import { AcademicSession } from './models/AcademicSession.js';
import { Semester } from './models/Semester.js';
import { Batch } from './models/Batch.js';
import { Subject } from './models/Subject.js';
import { Course, COURSE_STATUS } from './models/Course.js';
import { Module } from './models/Module.js';
import { Lesson } from './models/Lesson.js';
import { Enrollment } from './models/Enrollment.js';
import { Assignment } from './models/Assignment.js';
import { Submission } from './models/Submission.js';
import { Workspace } from './models/Workspace.js';
import { QuestionBank } from './models/QuestionBank.js';
import { Exam } from './models/Exam.js';
import Lab from './models/Lab.js';

try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch {
  // Ignore DNS override errors
}

async function findOrCreate(Model, query, doc) {
  const existing = await Model.findOne(query);
  if (existing) return existing;
  return Model.create(doc);
}

async function findOrCreateUser({ name, email, password, role, universityId, department, departmentId = null, batchId = null }) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) return existing;
  return User.create({
    name,
    email: email.toLowerCase(),
    passwordHash: password,
    role,
    universityId,
    department,
    departmentId,
    batchId,
    status: 'ACTIVE',
  });
}

async function seedLJU() {
  await mongoose.connect(ENV.MONGODB_URI);
  console.log('[Seed LJU] Connected to MongoDB');

  // 1. University
  const university = await findOrCreate(
    University,
    { code: 'LJU' },
    {
      name: 'L.J. University',
      code: 'LJU',
      email: 'registrar@ljku.edu.in',
      status: 'ACTIVE',
      plan: 'ENTERPRISE',
      settings: {
        maxStudents: 5000,
        allowStudentSelfSignup: true,
        ssoEnabled: true,
      },
    }
  );

  // 2. University Admin
  const univAdmin = await findOrCreateUser({
    name: 'Dr. Rajesh Patel',
    email: 'admin@ljku.edu.in',
    password: 'LjuAdmin@2026',
    role: USER_ROLES.UNIVERSITY_ADMIN,
    universityId: university._id,
    department: 'Administration',
  });

  // 3. Departments
  const deptCSE = await findOrCreate(
    Department,
    { universityId: university._id, code: 'CSE' },
    {
      universityId: university._id,
      name: 'Computer Science & Engineering',
      code: 'CSE',
      description: 'Core computer science, algorithms, systems, and software engineering.',
      status: 'ACTIVE',
    }
  );
  const deptIT = await findOrCreate(
    Department,
    { universityId: university._id, code: 'IT' },
    {
      universityId: university._id,
      name: 'Information Technology',
      code: 'IT',
      description: 'Database systems, web engineering, cloud computing, and enterprise IT.',
      status: 'ACTIVE',
    }
  );
  const deptAIDS = await findOrCreate(
    Department,
    { universityId: university._id, code: 'AIDS' },
    {
      universityId: university._id,
      name: 'Artificial Intelligence & Data Science',
      code: 'AIDS',
      description: 'Python programming, machine learning foundations, and data analytics.',
      status: 'ACTIVE',
    }
  );

  // 4. Academic Session & Semester
  const session = await findOrCreate(
    AcademicSession,
    { universityId: university._id, code: '2025-26' },
    {
      universityId: university._id,
      name: 'Academic Year 2025-26',
      code: '2025-26',
      startDate: new Date('2025-07-01'),
      endDate: new Date('2026-06-30'),
      isCurrent: true,
      status: 'ACTIVE',
    }
  );

  const semester = await findOrCreate(
    Semester,
    { universityId: university._id, academicSessionId: session._id, number: 4 },
    {
      universityId: university._id,
      academicSessionId: session._id,
      name: 'Semester 4 (Even 2026)',
      code: 'SEM4-2026',
      number: 4,
      startDate: new Date('2026-01-05'),
      endDate: new Date('2026-05-30'),
      status: 'ACTIVE',
    }
  );

  // 5. Batches
  const batchCSE = await findOrCreate(
    Batch,
    { universityId: university._id, code: 'CSE-SEM4-A' },
    {
      universityId: university._id,
      departmentId: deptCSE._id,
      academicSessionId: session._id,
      semesterId: semester._id,
      name: 'B.Tech CSE - Sem 4 (Batch A)',
      code: 'CSE-SEM4-A',
      intakeYear: 2024,
      graduationYear: 2028,
      status: 'ACTIVE',
    }
  );
  const batchIT = await findOrCreate(
    Batch,
    { universityId: university._id, code: 'IT-SEM4-B' },
    {
      universityId: university._id,
      departmentId: deptIT._id,
      academicSessionId: session._id,
      semesterId: semester._id,
      name: 'B.Tech IT - Sem 4 (Batch B)',
      code: 'IT-SEM4-B',
      intakeYear: 2024,
      graduationYear: 2028,
      status: 'ACTIVE',
    }
  );
  const batchAIDS = await findOrCreate(
    Batch,
    { universityId: university._id, code: 'AIDS-SEM4-C' },
    {
      universityId: university._id,
      departmentId: deptAIDS._id,
      academicSessionId: session._id,
      semesterId: semester._id,
      name: 'B.Tech AI&DS - Sem 4 (Batch C)',
      code: 'AIDS-SEM4-C',
      intakeYear: 2024,
      graduationYear: 2028,
      status: 'ACTIVE',
    }
  );

  // 6. Subjects
  const subCS201 = await findOrCreate(
    Subject,
    { universityId: university._id, code: 'CS201' },
    {
      universityId: university._id,
      departmentId: deptCSE._id,
      semesterId: semester._id,
      name: 'Data Structures & Algorithms',
      code: 'CS201',
      credits: 4,
      description: 'Arrays, linked lists, stacks, queues, trees, sorting, and searching.',
    }
  );
  const subIT204 = await findOrCreate(
    Subject,
    { universityId: university._id, code: 'IT204' },
    {
      universityId: university._id,
      departmentId: deptIT._id,
      semesterId: semester._id,
      name: 'Database Management Systems',
      code: 'IT204',
      credits: 4,
      description: 'Relational model, SQL queries, joins, indexing, and normalization.',
    }
  );
  const subCS208 = await findOrCreate(
    Subject,
    { universityId: university._id, code: 'CS208' },
    {
      universityId: university._id,
      departmentId: deptCSE._id,
      semesterId: semester._id,
      name: 'Object-Oriented Programming with Java',
      code: 'CS208',
      credits: 3,
      description: 'Classes, inheritance, polymorphism, interfaces, and Java collections.',
    }
  );
  const subAI202 = await findOrCreate(
    Subject,
    { universityId: university._id, code: 'AI202' },
    {
      universityId: university._id,
      departmentId: deptAIDS._id,
      semesterId: semester._id,
      name: 'Python Programming for Data Science',
      code: 'AI202',
      credits: 4,
      description: 'Python fundamentals, data structures, file handling, and algorithmic problem solving.',
    }
  );

  // 7. Teachers (Indian Faculty Names)
  const profAarav = await findOrCreateUser({
    name: 'Prof. Aarav Mehta',
    email: 'aarav.mehta@ljku.edu.in',
    password: 'LjuTeacher@2026',
    role: USER_ROLES.TEACHER,
    universityId: university._id,
    department: 'Computer Science & Engineering',
    departmentId: deptCSE._id,
  });
  const profPriya = await findOrCreateUser({
    name: 'Prof. Priya Nair',
    email: 'priya.nair@ljku.edu.in',
    password: 'LjuTeacher@2026',
    role: USER_ROLES.TEACHER,
    universityId: university._id,
    department: 'Information Technology',
    departmentId: deptIT._id,
  });
  const profSiddharth = await findOrCreateUser({
    name: 'Prof. Siddharth Joshi',
    email: 'siddharth.joshi@ljku.edu.in',
    password: 'LjuTeacher@2026',
    role: USER_ROLES.TEACHER,
    universityId: university._id,
    department: 'Artificial Intelligence & Data Science',
    departmentId: deptAIDS._id,
  });

  // 8. Students (Indian Student Names)
  const studentDefs = [
    { name: 'Diya Sharma', email: 'diya.sharma@ljku.edu.in', dept: 'Computer Science & Engineering', deptId: deptCSE._id, batchId: batchCSE._id },
    { name: 'Vivaan Desai', email: 'vivaan.desai@ljku.edu.in', dept: 'Computer Science & Engineering', deptId: deptCSE._id, batchId: batchCSE._id },
    { name: 'Ananya Kulkarni', email: 'ananya.kulkarni@ljku.edu.in', dept: 'Information Technology', deptId: deptIT._id, batchId: batchIT._id },
    { name: 'Kabir Verma', email: 'kabir.verma@ljku.edu.in', dept: 'Information Technology', deptId: deptIT._id, batchId: batchIT._id },
    { name: 'Ishaan Shah', email: 'ishaan.shah@ljku.edu.in', dept: 'Artificial Intelligence & Data Science', deptId: deptAIDS._id, batchId: batchAIDS._id },
    { name: 'Meera Iyer', email: 'meera.iyer@ljku.edu.in', dept: 'Artificial Intelligence & Data Science', deptId: deptAIDS._id, batchId: batchAIDS._id },
  ];

  const students = [];
  for (const s of studentDefs) {
    students.push(
      await findOrCreateUser({
        name: s.name,
        email: s.email,
        password: 'LjuStudent@2026',
        role: USER_ROLES.STUDENT,
        universityId: university._id,
        department: s.dept,
        departmentId: s.deptId,
        batchId: s.batchId,
      })
    );
  }

  // 9. Courses
  const courseCS201 = await findOrCreate(
    Course,
    { universityId: university._id, code: 'CS201' },
    {
      universityId: university._id,
      departmentId: deptCSE._id,
      subjectId: subCS201._id,
      semesterId: semester._id,
      batchIds: [batchCSE._id],
      title: 'Data Structures & Algorithms',
      code: 'CS201',
      description: 'Master core data structures, asymptotic analysis, and problem-solving in C++ & Python.',
      instructors: [profAarav._id],
      createdBy: univAdmin._id,
      status: COURSE_STATUS.PUBLISHED,
      credits: 4,
    }
  );

  const courseIT204 = await findOrCreate(
    Course,
    { universityId: university._id, code: 'IT204' },
    {
      universityId: university._id,
      departmentId: deptIT._id,
      subjectId: subIT204._id,
      semesterId: semester._id,
      batchIds: [batchIT._id],
      title: 'Database Management Systems (SQL)',
      code: 'IT204',
      description: 'Hands-on SQL querying, relational schema design, joins, and normalization.',
      instructors: [profPriya._id],
      createdBy: univAdmin._id,
      status: COURSE_STATUS.PUBLISHED,
      credits: 4,
    }
  );

  const courseCS208 = await findOrCreate(
    Course,
    { universityId: university._id, code: 'CS208' },
    {
      universityId: university._id,
      departmentId: deptCSE._id,
      subjectId: subCS208._id,
      semesterId: semester._id,
      batchIds: [batchCSE._id],
      title: 'Object-Oriented Programming with Java',
      code: 'CS208',
      description: 'Build clean object-oriented Java applications using inheritance, interfaces, and collections.',
      instructors: [profSiddharth._id],
      createdBy: univAdmin._id,
      status: COURSE_STATUS.PUBLISHED,
      credits: 3,
    }
  );

  const courseAI202 = await findOrCreate(
    Course,
    { universityId: university._id, code: 'AI202' },
    {
      universityId: university._id,
      departmentId: deptAIDS._id,
      subjectId: subAI202._id,
      semesterId: semester._id,
      batchIds: [batchAIDS._id],
      title: 'Python Programming for Data Science',
      code: 'AI202',
      description: 'Practical Python programming, data structures, and algorithmic problem solving.',
      instructors: [profSiddharth._id],
      createdBy: univAdmin._id,
      status: COURSE_STATUS.PUBLISHED,
      credits: 4,
    }
  );

  // 10. Modules & Lessons
  const courseConfigs = [
    { course: courseCS201, modTitle: 'Module 1: Arrays, Searching & Complexity', lessonTitle: 'Two-Pointer & Sliding Window Patterns', lang: 'CPP' },
    { course: courseIT204, modTitle: 'Module 1: Relational Queries & Aggregations', lessonTitle: 'SELECT, WHERE, GROUP BY & JOINs', lang: 'SQL' },
    { course: courseCS208, modTitle: 'Module 1: Classes, Inheritance & Interfaces', lessonTitle: 'Polymorphism & Exception Handling in Java', lang: 'JAVA' },
    { course: courseAI202, modTitle: 'Module 1: Python Core & Collections', lessonTitle: 'Dictionaries, Sets & Frequency Counting', lang: 'PYTHON' },
  ];

  for (const cfg of courseConfigs) {
    const mod = await findOrCreate(
      Module,
      { courseId: cfg.course._id, title: cfg.modTitle },
      {
        universityId: university._id,
        courseId: cfg.course._id,
        title: cfg.modTitle,
        order: 1,
        status: 'ACTIVE',
      }
    );

    await findOrCreate(
      Lesson,
      { courseId: cfg.course._id, title: cfg.lessonTitle },
      {
        universityId: university._id,
        courseId: cfg.course._id,
        moduleId: mod._id,
        title: cfg.lessonTitle,
        content: `## ${cfg.lessonTitle}\n\nWelcome to **${cfg.course.title}** at **L.J. University**. Review the concepts and complete the lab assignment in the Cloud IDE.`,
        order: 1,
        durationMinutes: 35,
        status: 'PUBLISHED',
      }
    );
  }

  // 11. Enroll all 6 students across the 4 courses
  const allCourses = [courseCS201, courseIT204, courseCS208, courseAI202];
  for (const student of students) {
    for (const course of allCourses) {
      await findOrCreate(
        Enrollment,
        { studentId: student._id, courseId: course._id },
        {
          universityId: university._id,
          studentId: student._id,
          courseId: course._id,
          status: 'ACTIVE',
          progressPercent: 25,
        }
      );
    }
  }

  // 12. Assignments (with public + hidden test cases)
  const assignCS201 = await findOrCreate(
    Assignment,
    { universityId: university._id, courseId: courseCS201._id, title: 'Two Sum Index Finder' },
    {
      universityId: university._id,
      courseId: courseCS201._id,
      createdBy: profAarav._id,
      title: 'Two Sum Index Finder',
      description: 'Read n, n space-separated integers, and a target sum. Print the 0-based indices i and j (i < j) such that nums[i] + nums[j] == target.',
      type: 'CODING',
      programmingLanguage: 'PYTHON',
      difficulty: 'EASY',
      maxScore: 100,
      status: 'PUBLISHED',
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      starterCode: 'n = int(input())\nnums = list(map(int, input().split()))\ntarget = int(input())\n# Print i j\n',
      testCases: [
        { name: 'Sample Case 1', input: '4\n2 7 11 15\n9\n', expectedOutput: '0 1', points: 40, isHidden: false },
        { name: 'Hidden Case 2', input: '3\n3 2 4\n6\n', expectedOutput: '1 2', points: 60, isHidden: true },
      ],
    }
  );

  await findOrCreate(
    Assignment,
    { universityId: university._id, courseId: courseIT204._id, title: 'High-GPA Students Query' },
    {
      universityId: university._id,
      courseId: courseIT204._id,
      createdBy: profPriya._id,
      title: 'High-GPA Students Query',
      description: 'Write an SQL query to select student name and gpa from the pre-seeded students table where gpa >= 3.80, ordered by gpa DESC.',
      type: 'CODING',
      programmingLanguage: 'SQL',
      difficulty: 'MEDIUM',
      maxScore: 100,
      status: 'PUBLISHED',
      dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      starterCode: '-- Query pre-seeded students table\nSELECT name, gpa FROM students WHERE gpa >= 3.80 ORDER BY gpa DESC;\n',
      testCases: [
        { name: 'Top GPA Students', input: '', expectedOutput: 'Maya Lin | 3.92', points: 100, isHidden: false },
      ],
    }
  );

  await findOrCreate(
    Assignment,
    { universityId: university._id, courseId: courseCS208._id, title: 'Bank Account Balance Calculator' },
    {
      universityId: university._id,
      courseId: courseCS208._id,
      createdBy: profSiddharth._id,
      title: 'Bank Account Balance Calculator',
      description: 'Read initial balance, deposit amount, and withdrawal amount in Java, then print the final balance.',
      type: 'CODING',
      programmingLanguage: 'JAVA',
      difficulty: 'MEDIUM',
      maxScore: 100,
      status: 'PUBLISHED',
      dueDate: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000),
      starterCode: 'import java.util.Scanner;\n\npublic class Solution {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int bal = sc.nextInt();\n        int dep = sc.nextInt();\n        int wit = sc.nextInt();\n        System.out.println(bal + dep - wit);\n    }\n}\n',
      testCases: [
        { name: 'Standard Transaction', input: '1000 500 200\n', expectedOutput: '1300', points: 50, isHidden: false },
        { name: 'Zero Withdrawal', input: '500 250 0\n', expectedOutput: '750', points: 50, isHidden: true },
      ],
    }
  );

  await findOrCreate(
    Assignment,
    { universityId: university._id, courseId: courseAI202._id, title: 'Word Frequency Counter' },
    {
      universityId: university._id,
      courseId: courseAI202._id,
      createdBy: profSiddharth._id,
      title: 'Word Frequency Counter',
      description: 'Read a line of space-separated words and print the count of unique words.',
      type: 'CODING',
      programmingLanguage: 'PYTHON',
      difficulty: 'EASY',
      maxScore: 100,
      status: 'PUBLISHED',
      dueDate: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000),
      starterCode: 'words = input().strip().split()\nprint(len(set(words)))\n',
      testCases: [
        { name: 'Sample Words', input: 'data science data python\n', expectedOutput: '3', points: 50, isHidden: false },
        { name: 'Hidden Words', input: 'lj university lj\n', expectedOutput: '2', points: 50, isHidden: true },
      ],
    }
  );

  // 13. Sample Submission & Student Workspace for Diya Sharma
  await findOrCreate(
    Submission,
    { assignmentId: assignCS201._id, studentId: students[0]._id },
    {
      universityId: university._id,
      courseId: courseCS201._id,
      assignmentId: assignCS201._id,
      studentId: students[0]._id,
      status: 'EVALUATED',
      programmingLanguage: 'PYTHON',
      code: 'n = int(input())\nnums = list(map(int, input().split()))\ntarget = int(input())\nseen = {}\nfor i, x in enumerate(nums):\n    if target - x in seen:\n        print(seen[target - x], i)\n        break\n    seen[x] = i\n',
      score: 100,
      maxScore: 100,
      feedback: 'Clean O(n) hash map solution. Well done, Diya!',
      gradedBy: profAarav._id,
      gradedAt: new Date(),
      submittedAt: new Date(),
    }
  );

  await findOrCreate(
    Workspace,
    { ownerId: students[0]._id, type: 'PRACTICE' },
    {
      universityId: university._id,
      ownerId: students[0]._id,
      name: 'LJU Practice Sandbox',
      type: 'PRACTICE',
      language: 'PYTHON',
      files: [
        { path: 'main.py', name: 'main.py', content: 'print("Welcome to L.J. University UniCodeIDE!")\n', isEntry: true, language: 'python' },
      ],
    }
  );

  // 14. Question Bank & Exams
  const q1 = await findOrCreate(
    QuestionBank,
    { universityId: university._id, title: 'Sum of Array Elements' },
    {
      universityId: university._id,
      courseId: courseCS201._id,
      createdBy: profAarav._id,
      title: 'Sum of Array Elements',
      description: 'Read n followed by n integers. Print the sum of all integers.',
      difficulty: 'EASY',
      allowedLanguages: ['PYTHON', 'CPP', 'JAVA', 'JAVASCRIPT'],
      starterCode: { PYTHON: 'n = int(input())\narr = list(map(int, input().split()))\nprint(sum(arr))\n' },
      testCases: [
        { name: 'Basic Sum', input: '5\n1 2 3 4 5\n', expectedOutput: '15', points: 50, isHidden: false },
        { name: 'Negative Values', input: '3\n-5 10 5\n', expectedOutput: '10', points: 50, isHidden: true },
      ],
    }
  );

  const q2 = await findOrCreate(
    QuestionBank,
    { universityId: university._id, title: 'Palindrome String Check' },
    {
      universityId: university._id,
      courseId: courseAI202._id,
      createdBy: profSiddharth._id,
      title: 'Palindrome String Check',
      description: 'Read a string s and print YES if it is a palindrome, else NO.',
      difficulty: 'EASY',
      allowedLanguages: ['PYTHON', 'JAVA', 'CPP'],
      starterCode: { PYTHON: 's = input().strip()\nprint("YES" if s == s[::-1] else "NO")\n' },
      testCases: [
        { name: 'Palindrome', input: 'madam\n', expectedOutput: 'YES', points: 50, isHidden: false },
        { name: 'Not Palindrome', input: 'ljuniversity\n', expectedOutput: 'NO', points: 50, isHidden: true },
      ],
    }
  );

  const now = new Date();
  await findOrCreate(
    Exam,
    { universityId: university._id, title: 'CS201 Mid-Semester Coding Practical' },
    {
      universityId: university._id,
      courseId: courseCS201._id,
      createdBy: profAarav._id,
      title: 'CS201 Mid-Semester Coding Practical',
      description: 'Live proctored mid-semester practical exam for L.J. University CSE.',
      type: 'CODING',
      status: 'LIVE',
      durationMinutes: 60,
      startAt: new Date(now.getTime() - 15 * 60 * 1000),
      endAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      proctoringMode: 'BASIC',
      allowTerminal: true,
      resultVisibility: 'IMMEDIATE',
      totalMarks: 100,
      questions: [
        {
          questionId: q1._id,
          order: 1,
          marks: 100,
          isRequired: true,
          snapshot: {
            title: q1.title,
            description: q1.description,
            difficulty: q1.difficulty,
            allowedLanguages: q1.allowedLanguages,
            starterCode: q1.starterCode,
            testCases: q1.testCases,
          },
        },
      ],
    }
  );

  await findOrCreate(
    Exam,
    { universityId: university._id, title: 'AI202 Python Lab Assessment' },
    {
      universityId: university._id,
      courseId: courseAI202._id,
      createdBy: profSiddharth._id,
      title: 'AI202 Python Lab Assessment',
      description: 'Scheduled Python lab examination for AI&DS Sem 4.',
      type: 'CODING',
      status: 'SCHEDULED',
      durationMinutes: 45,
      startAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      proctoringMode: 'STRICT',
      allowTerminal: false,
      resultVisibility: 'AFTER_REVIEW',
      totalMarks: 100,
      questions: [
        {
          questionId: q2._id,
          order: 1,
          marks: 100,
          isRequired: true,
          snapshot: {
            title: q2.title,
            description: q2.description,
            difficulty: q2.difficulty,
            allowedLanguages: q2.allowedLanguages,
            starterCode: q2.starterCode,
            testCases: q2.testCases,
          },
        },
      ],
    }
  );

  // 15. Computer Labs
  await findOrCreate(
    Lab,
    { universityId: university._id, code: 'LJU-LAB-1' },
    {
      universityId: university._id,
      name: 'CSE Programming Lab 1',
      code: 'LJU-LAB-1',
      building: 'Engineering Block A',
      room: 'A-204',
      capacity: 60,
      status: 'ACTIVE',
    }
  );
  await findOrCreate(
    Lab,
    { universityId: university._id, code: 'LJU-LAB-2' },
    {
      universityId: university._id,
      name: 'AI & Data Science Lab',
      code: 'LJU-LAB-2',
      building: 'Engineering Block B',
      room: 'B-301',
      capacity: 45,
      status: 'ACTIVE',
    }
  );

  console.log('[Seed LJU] Completed successfully for L.J. University!');
  console.log('  Univ Admin: admin@ljku.edu.in / LjuAdmin@2026');
  console.log('  Teachers  : aarav.mehta@ljku.edu.in, priya.nair@ljku.edu.in, siddharth.joshi@ljku.edu.in / LjuTeacher@2026');
  console.log('  Students  : diya.sharma@ljku.edu.in (+5 others) / LjuStudent@2026');
  await mongoose.disconnect();
}

seedLJU().catch((err) => {
  console.error('[Seed LJU] Error:', err);
  process.exit(1);
});
