import mongoose from 'mongoose';
import { ENV } from './config/env.js';
import { User } from './models/User.js';
import { Course } from './models/Course.js';
import { Module } from './models/Module.js';
import { Lesson } from './models/Lesson.js';
import { Assignment } from './models/Assignment.js';

async function seedDemoResources() {
  await mongoose.connect(ENV.MONGODB_URI);
  console.log('Connected to MongoDB:', ENV.MONGODB_URI);

  const teacher = await User.findOne({ email: 'teacher@meridian.edu' });
  if (!teacher) {
    throw new Error('Demo teacher (teacher@meridian.edu) not found. Run main seed first.');
  }

  const course =
    (await Course.findOne({ universityId: teacher.universityId, code: 'CS101' })) ||
    (await Course.findOne({ universityId: teacher.universityId, instructors: teacher._id }));

  if (!course) {
    throw new Error('No course found for demo teacher.');
  }

  let mod = await Module.findOne({ courseId: course._id }).sort({ order: 1 });
  if (!mod) {
    mod = await Module.create({
      courseId: course._id,
      universityId: course.universityId,
      title: 'Module 1: Python Fundamentals & Study Materials',
      description: 'Core concepts, lecture notes, video walkthroughs, and starter examples.',
      order: 1,
      status: 'ACTIVE',
    });
  }

  let lesson = await Lesson.findOne({
    courseId: course._id,
    title: 'Functions, Recursion & Study Resources',
  });

  const demoLessonResources = [
    {
      title: 'Python Full Course Video Lecture',
      description: 'Watch this walkthrough on functions, loops, and problem solving.',
      type: 'VIDEO',
      url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
      status: 'PUBLISHED',
    },
    {
      title: 'Week 1 Lecture Notes (PDF)',
      description: 'Downloadable / previewable sample PDF reference document.',
      type: 'PDF',
      url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      status: 'PUBLISHED',
    },
    {
      title: 'Recursive Fibonacci Example',
      description: 'Study this clean recursive implementation before attempting the lab.',
      type: 'CODE',
      language: 'python',
      codeSnippet:
        'def fibonacci(n: int) -> int:\n' +
        '    if n <= 1:\n' +
        '        return n\n' +
        '    return fibonacci(n - 1) + fibonacci(n - 2)\n\n' +
        'print([fibonacci(i) for i in range(8)])',
      status: 'PUBLISHED',
    },
    {
      title: 'Official Python 3 Tutorial',
      description: 'Standard library and language reference documentation.',
      type: 'LINK',
      url: 'https://docs.python.org/3/tutorial/',
      status: 'PUBLISHED',
    },
    {
      title: 'Instructor Answer Key (Draft Only)',
      description: 'Hidden from students until published by the instructor.',
      type: 'LINK',
      url: 'https://example.com/instructor-answer-key',
      status: 'DRAFT',
    },
  ];

  if (!lesson) {
    lesson = await Lesson.create({
      moduleId: mod._id,
      courseId: course._id,
      universityId: course.universityId,
      title: 'Functions, Recursion & Study Resources',
      description: 'Explore PDF notes, video lectures, and programming examples attached by your instructor.',
      type: 'ARTICLE',
      status: 'PUBLISHED',
      duration: 25,
      order: 1,
      content:
        '# Functions & Recursion\n\n' +
        'Use the **Attached Study Materials & Labs** section below to preview the PDF notes, ' +
        'watch the embedded lecture video, and copy the Python starter example.',
      resources: demoLessonResources,
    });
    console.log(`Created demo lesson: ${lesson.title} (${lesson._id}) in ${course.code}`);
  } else {
    lesson.status = 'PUBLISHED';
    lesson.resources = demoLessonResources;
    await lesson.save();
    console.log(`Updated demo lesson: ${lesson.title} (${lesson._id}) in ${course.code}`);
  }

  let assignment = await Assignment.findOne({
    courseId: course._id,
    title: 'Algorithm Design & Reference Study Task',
  });

  const demoAssignmentResources = [
    {
      title: 'Assignment Specification (PDF)',
      description: 'Problem statement, constraints, and formatting guidelines.',
      type: 'PDF',
      url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      status: 'PUBLISHED',
    },
    {
      title: 'Walkthrough Video Guide',
      description: 'Instructor explanation of how to approach this assignment.',
      type: 'VIDEO',
      url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
      status: 'PUBLISHED',
    },
    {
      title: 'Python Built-in Functions Reference',
      description: 'Official Python documentation allowed during this task.',
      type: 'LINK',
      url: 'https://docs.python.org/3/library/functions.html',
      status: 'PUBLISHED',
    },
    {
      title: 'Internal Grading Rubric (Draft)',
      description: 'Visible only to instructors in the editor.',
      type: 'LINK',
      url: 'https://example.com/grading-rubric',
      status: 'DRAFT',
    },
  ];

  if (!assignment) {
    assignment = await Assignment.create({
      universityId: course.universityId,
      departmentId: course.departmentId,
      courseId: course._id,
      moduleId: mod._id,
      lessonId: lesson._id,
      createdBy: teacher._id,
      title: 'Algorithm Design & Reference Study Task',
      description: 'Review the attached specification PDF and walkthrough video, then submit your solution.',
      instructions:
        '1. Open the **Assignment Specification (PDF)** under Instructor Reference Attachments below.\n' +
        '2. Watch the **Walkthrough Video Guide** if needed.\n' +
        '3. Write your solution in the workspace and submit before the due date.',
      type: 'PROJECT',
      programmingLanguage: 'PYTHON',
      difficulty: 'MEDIUM',
      totalMarks: 100,
      passingMarks: 40,
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      status: 'PUBLISHED',
      starterCode: '# Write your solution here\n\ndef solve():\n    pass\n',
      resources: demoAssignmentResources,
    });
    console.log(`Created demo assignment: ${assignment.title} (${assignment._id}) in ${course.code}`);
  } else {
    assignment.status = 'PUBLISHED';
    assignment.resources = demoAssignmentResources;
    await assignment.save();
    console.log(`Updated demo assignment: ${assignment.title} (${assignment._id}) in ${course.code}`);
  }

  console.log('\nSeed complete! Course:', course.code, '-', course.title);
}

seedDemoResources()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
