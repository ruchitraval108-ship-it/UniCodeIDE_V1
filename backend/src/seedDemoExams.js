import mongoose from 'mongoose';
import { ENV } from './config/env.js';
import { University } from './models/University.js';
import { Course } from './models/Course.js';
import { User } from './models/User.js';
import { QuestionBank } from './models/QuestionBank.js';
import { Exam } from './models/Exam.js';

const DEMO_UNIVERSITY_CODE = 'MERIDIAN_DEMO';

async function findOrCreateQuestion(universityId, courseId, createdBy, def) {
  const existing = await QuestionBank.findOne({ universityId, title: def.title });
  if (existing) return existing;
  return QuestionBank.create({
    universityId,
    courseId,
    createdBy,
    ...def,
  });
}

async function seedExams() {
  const uri = ENV.MONGODB_URI;
  const parsed = new URL(uri);
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error(`Refusing to seed non-local DB host: ${parsed.host}`);
  }

  await mongoose.connect(uri);
  console.log(`Connected to ${parsed.host}${parsed.pathname}`);

  const university = await University.findOne({ code: DEMO_UNIVERSITY_CODE });
  if (!university) {
    throw new Error('MERIDIAN_DEMO university not found. Run seedDemoEvaluation.js first.');
  }

  const [sarah, alan, grace, cs101, cs201, cs301, ai201] = await Promise.all([
    User.findOne({ email: 'sarah.demo@meridian.edu' }),
    User.findOne({ email: 'alan.demo@meridian.edu' }),
    User.findOne({ email: 'grace.demo@meridian.edu' }),
    Course.findOne({ universityId: university._id, code: 'CS101' }),
    Course.findOne({ universityId: university._id, code: 'CS201' }),
    Course.findOne({ universityId: university._id, code: 'CS301' }),
    Course.findOne({ universityId: university._id, code: 'AI201' }),
  ]);

  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;

  // Create reusable QuestionBank entries
  const qSumArray = await findOrCreateQuestion(university._id, cs101._id, sarah._id, {
    title: 'Sum of Positive Integers',
    description: 'Read N followed by N space-separated integers and print the sum of positive values.',
    difficulty: 'EASY',
    allowedLanguages: ['PYTHON', 'JAVASCRIPT', 'CPP'],
    starterCode: new Map([
      ['PYTHON', 'n = int(input())\narr = list(map(int, input().split()))\n# Print sum of positive integers\n'],
      ['JAVASCRIPT', 'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n'],
    ]),
    testCases: [
      { name: 'Mixed numbers', input: '5\n-2 4 0 7 -1', expectedOutput: '11', points: 25, isHidden: false },
      { name: 'All negative', input: '3\n-5 -2 -9', expectedOutput: '0', points: 25, isHidden: true },
    ],
  });

  const qPalindrome = await findOrCreateQuestion(university._id, cs101._id, sarah._id, {
    title: 'Palindrome Check',
    description: 'Read a single lowercase word and print YES if it is a palindrome, else NO.',
    difficulty: 'EASY',
    allowedLanguages: ['PYTHON', 'JAVASCRIPT'],
    starterCode: new Map([
      ['PYTHON', 's = input().strip()\nprint("YES" if s == s[::-1] else "NO")\n'],
    ]),
    testCases: [
      { name: 'Racecar', input: 'racecar', expectedOutput: 'YES', points: 25, isHidden: false },
      { name: 'Hello', input: 'hello', expectedOutput: 'NO', points: 25, isHidden: true },
    ],
  });

  const qTwoSum = await findOrCreateQuestion(university._id, cs201._id, sarah._id, {
    title: 'Two Sum Indices',
    description: 'Given N, N sorted integers, and target T, print 0-based indices i j (i < j) that sum to T.',
    difficulty: 'MEDIUM',
    allowedLanguages: ['PYTHON', 'CPP', 'JAVA'],
    starterCode: new Map([
      ['PYTHON', 'n = int(input())\narr = list(map(int, input().split()))\ntarget = int(input())\n'],
    ]),
    testCases: [
      { name: 'Basic sorted', input: '4\n2 7 11 15\n9', expectedOutput: '0 1', points: 50, isHidden: false },
      { name: 'Hidden pair', input: '5\n1 3 4 6 8\n10', expectedOutput: '2 3', points: 50, isHidden: true },
    ],
  });

  const qValidParens = await findOrCreateQuestion(university._id, cs201._id, sarah._id, {
    title: 'Valid Bracket Sequence',
    description: 'Determine if the given bracket string ()[]{} is valid. Print VALID or INVALID.',
    difficulty: 'MEDIUM',
    allowedLanguages: ['PYTHON', 'JAVASCRIPT', 'CPP'],
    testCases: [
      { name: 'Nested valid', input: '({[]})', expectedOutput: 'VALID', points: 50, isHidden: false },
      { name: 'Mismatched', input: '([)]', expectedOutput: 'INVALID', points: 50, isHidden: true },
    ],
  });

  const qBfsDist = await findOrCreateQuestion(university._id, ai201._id, alan._id, {
    title: 'Shortest Path in Unweighted Graph',
    description: 'Output the shortest edge distance from node 0 to node N-1.',
    difficulty: 'HARD',
    allowedLanguages: ['PYTHON', 'CPP'],
    testCases: [
      { name: '4-node graph', input: '4 4\n0 1\n1 2\n2 3\n0 2', expectedOutput: '2', points: 100, isHidden: false },
    ],
  });

  const qJsonSlug = await findOrCreateQuestion(university._id, cs301._id, grace._id, {
    title: 'URL Slug Normalizer',
    description: 'Convert input title string to lowercase hyphen-separated slug.',
    difficulty: 'EASY',
    allowedLanguages: ['JAVASCRIPT', 'PYTHON'],
    testCases: [
      { name: 'Standard title', input: 'UniCodeIDE Cloud Lab', expectedOutput: 'unicodeide-cloud-lab', points: 50, isHidden: false },
    ],
  });

  const toExamQuestion = (q, order, marks) => ({
    questionId: q._id,
    order,
    marks,
    isRequired: true,
    snapshot: {
      title: q.title,
      description: q.description,
      difficulty: q.difficulty,
      allowedLanguages: q.allowedLanguages,
      starterCode: q.starterCode,
      testCases: q.testCases,
    },
  });

  const examsToSeed = [
    {
      courseId: cs201._id,
      createdBy: sarah._id,
      title: 'CS201 Live Algorithms Practical Exam',
      description: 'Live proctored examination covering Two Sum and Valid Bracket Sequence.',
      instructions: 'Do not switch tabs or exit fullscreen. Both questions are required.',
      type: 'CODING',
      status: 'LIVE',
      startAt: new Date(now - 20 * min),
      endAt: new Date(now + 3 * hr),
      durationMinutes: 90,
      totalMarks: 200,
      passingMarks: 80,
      maxAttempts: 2,
      proctoringMode: 'STRICT',
      requireFullscreen: true,
      allowStudentExecution: true,
      showResultsAfterSubmit: 'IMMEDIATE',
      publishedAt: new Date(now - 30 * min),
      questions: [toExamQuestion(qTwoSum, 1, 100), toExamQuestion(qValidParens, 2, 100)],
    },
    {
      courseId: cs101._id,
      createdBy: sarah._id,
      title: 'CS101 Python Fundamentals Practical Quiz (Live)',
      description: 'Quick live coding assessment with 2 foundational Python/JS problems.',
      instructions: 'Run public tests before submitting.',
      type: 'CODING',
      status: 'LIVE',
      startAt: new Date(now - 10 * min),
      endAt: new Date(now + 4 * hr),
      durationMinutes: 60,
      totalMarks: 100,
      passingMarks: 40,
      maxAttempts: 2,
      proctoringMode: 'BASIC',
      requireFullscreen: false,
      allowStudentExecution: true,
      showResultsAfterSubmit: 'IMMEDIATE',
      publishedAt: new Date(now - 15 * min),
      questions: [toExamQuestion(qSumArray, 1, 50), toExamQuestion(qPalindrome, 2, 50)],
    },
    {
      courseId: ai201._id,
      createdBy: alan._id,
      title: 'AI201 Graph Search End-Term Coding Exam',
      description: 'Scheduled upcoming examination on unweighted shortest paths.',
      instructions: 'Exam opens tomorrow at the scheduled window.',
      type: 'CODING',
      status: 'SCHEDULED',
      startAt: new Date(now + 18 * hr),
      endAt: new Date(now + 22 * hr),
      durationMinutes: 120,
      totalMarks: 100,
      passingMarks: 40,
      maxAttempts: 1,
      proctoringMode: 'STRICT',
      requireFullscreen: true,
      allowStudentExecution: true,
      showResultsAfterSubmit: 'AFTER_REVIEW',
      publishedAt: new Date(now - hr),
      questions: [toExamQuestion(qBfsDist, 1, 100)],
    },
    {
      courseId: cs301._id,
      createdBy: grace._id,
      title: 'CS301 Systems & String Processing Mock Exam',
      description: 'Completed mock exam for reviewing ended exam state.',
      instructions: 'Window has ended.',
      type: 'CODING',
      status: 'ENDED',
      startAt: new Date(now - 48 * hr),
      endAt: new Date(now - 46 * hr),
      durationMinutes: 60,
      totalMarks: 50,
      passingMarks: 20,
      maxAttempts: 1,
      proctoringMode: 'BASIC',
      requireFullscreen: false,
      allowStudentExecution: true,
      showResultsAfterSubmit: 'IMMEDIATE',
      publishedAt: new Date(now - 50 * hr),
      questions: [toExamQuestion(qJsonSlug, 1, 50)],
    },
    {
      courseId: cs101._id,
      createdBy: sarah._id,
      title: 'CS101 Final Practical (Teacher Draft)',
      description: 'Unpublished draft exam — visible to Prof. Sarah, hidden from students.',
      instructions: 'Draft instructions.',
      type: 'CODING',
      status: 'DRAFT',
      startAt: new Date(now + 48 * hr),
      endAt: new Date(now + 51 * hr),
      durationMinutes: 90,
      totalMarks: 50,
      passingMarks: 20,
      maxAttempts: 1,
      proctoringMode: 'BASIC',
      questions: [toExamQuestion(qPalindrome, 1, 50)],
    },
  ];

  let created = 0;
  let skipped = 0;
  for (const ex of examsToSeed) {
    const existing = await Exam.findOne({ universityId: university._id, title: ex.title });
    if (existing) {
      skipped++;
    } else {
      await Exam.create({ universityId: university._id, ...ex });
      created++;
    }
  }

  const totalExams = await Exam.countDocuments({ universityId: university._id });
  console.log(`Exam seed complete: created=${created}, skipped=${skipped}, total MERIDIAN_DEMO exams=${totalExams}`);
}

seedExams()
  .catch((err) => {
    console.error('Exam seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
