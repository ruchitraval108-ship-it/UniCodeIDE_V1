import { Assignment } from '../../models/Assignment.js';
import { Submission } from '../../models/Submission.js';
import { Lesson } from '../../models/Lesson.js';
import { LessonProgress } from '../../models/LessonProgress.js';
import { Enrollment } from '../../models/Enrollment.js';

/**
 * Completion rule semantics:
 * - ALL_SUBMITTED: every required exercise has at least one non-DRAFT Submission.
 *   Tests may fail or execution may be unavailable/pending and still count as submitted.
 * - ALL_PASSED (default): every required exercise's LATEST non-DRAFT Submission
 *   has executionResult.status === 'PASSED'.
 *   PENDING, UNAVAILABLE, TIMEOUT, COMPILE_ERROR, RUNTIME_ERROR, OUTPUT_LIMIT,
 *   FAILED, ERROR, and NOT_RUN do NOT count as passing.
 *   A later failed submission supersedes an earlier passing submission.
 */
export async function evaluateAssignmentCompletion(assignment, studentId) {
  const rule = assignment.completionRule || 'ALL_PASSED';
  const hasExercises = Array.isArray(assignment.exercises) && assignment.exercises.length > 0;

  const targets = hasExercises
    ? [...assignment.exercises]
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map((ex, idx) => ({
          exerciseId: ex._id.toString(),
          title: ex.title,
          order: ex.order || idx + 1,
          isRequired: ex.isRequired !== false,
        }))
    : [
        {
          exerciseId: null,
          title: assignment.title,
          order: 1,
          isRequired: true,
        },
      ];

  const requiredTargets = targets.filter((t) => t.isRequired);
  const effectiveRequired = requiredTargets.length > 0 ? requiredTargets : targets;

  // Fetch all non-DRAFT submissions for this student & assignment, newest first
  const submissions = await Submission.find({
    universityId: assignment.universityId,
    assignmentId: assignment._id,
    studentId,
    status: { $ne: 'DRAFT' },
  })
    .sort({ attemptNumber: -1, submittedAt: -1, createdAt: -1 })
    .select('_id exerciseId attemptNumber status submittedAt score executionResult sourceHash')
    .lean();

  // Map latest non-DRAFT submission per exerciseId (or 'STANDALONE' when exerciseId is null)
  const latestByExercise = new Map();
  for (const sub of submissions) {
    const key = sub.exerciseId ? sub.exerciseId.toString() : 'STANDALONE';
    if (!latestByExercise.has(key)) {
      latestByExercise.set(key, sub);
    }
  }

  const exerciseStates = targets.map((t) => {
    const key = t.exerciseId || 'STANDALONE';
    const latest = latestByExercise.get(key) || null;
    const execStatus = latest?.executionResult?.status || (latest ? 'NOT_RUN' : 'NOT_STARTED');
    const submitted = Boolean(latest);
    const passed = Boolean(latest && execStatus === 'PASSED');

    return {
      exerciseId: t.exerciseId,
      title: t.title,
      order: t.order,
      isRequired: t.isRequired,
      submitted,
      passed,
      isExerciseComplete: rule === 'ALL_SUBMITTED' ? submitted : passed,
      executionStatus: execStatus,
      latestSubmissionId: latest?._id?.toString() || null,
      submittedAt: latest?.submittedAt || null,
      score: latest?.score ?? null,
    };
  });

  const requiredStates = exerciseStates.filter((s) =>
    effectiveRequired.some((r) => r.exerciseId === s.exerciseId)
  );
  const completedCount = requiredStates.filter((s) => s.isExerciseComplete).length;
  const totalRequired = requiredStates.length;
  const isCompleted = totalRequired > 0 && completedCount === totalRequired;

  return {
    assignmentId: assignment._id.toString(),
    completionRule: rule,
    isCompleted,
    completedCount,
    totalRequired,
    exercises: exerciseStates,
  };
}

/**
 * Automatically recalculates LessonProgress for a lesson when a Coding Lab
 * submission or async execution result updates. Idempotent and tenant-scoped.
 */
export async function recalculateLessonProgressForAssignment(assignment, studentId) {
  if (!assignment || !assignment.lessonId) return null;
  if (assignment.status !== 'PUBLISHED') return null;

  const lesson = await Lesson.findOne({
    _id: assignment.lessonId,
    universityId: assignment.universityId,
    status: 'PUBLISHED',
  }).lean();
  if (!lesson) return null;

  const publishedCodingActivities = await Assignment.find({
    universityId: assignment.universityId,
    courseId: assignment.courseId,
    lessonId: lesson._id,
    status: 'PUBLISHED',
    $or: [{ type: 'CODING' }, { type: { $exists: false } }, { type: null }],
  }).lean();

  if (publishedCodingActivities.length === 0) return null;

  const evaluations = await Promise.all(
    publishedCodingActivities.map((act) => evaluateAssignmentCompletion(act, studentId))
  );
  const allActivitiesComplete = evaluations.every((ev) => ev.isCompleted === true);

  const progress = await LessonProgress.findOneAndUpdate(
    {
      studentId,
      lessonId: lesson._id,
    },
    {
      $set: {
        universityId: assignment.universityId,
        courseId: assignment.courseId,
        moduleId: lesson.moduleId,
        completed: allActivitiesComplete,
        completedAt: allActivitiesComplete ? new Date() : null,
      },
    },
    { upsert: true, new: true }
  );

  return {
    lessonId: lesson._id.toString(),
    completed: progress.completed,
    completedAt: progress.completedAt,
    activitiesEvaluated: evaluations.length,
  };
}

/**
 * Returns per-student, per-exercise lab progress for teachers/admins.
 */
export async function getTeacherLabProgress(assignment) {
  const enrollments = await Enrollment.find({
    universityId: assignment.universityId,
    courseId: assignment.courseId,
    status: 'ACTIVE',
  })
    .populate('studentId', 'name email studentId')
    .lean();

  const studentProgress = await Promise.all(
    enrollments
      .filter((e) => e.studentId)
      .map(async (e) => {
        const evalResult = await evaluateAssignmentCompletion(assignment, e.studentId._id);
        return {
          student: {
            id: e.studentId._id.toString(),
            name: e.studentId.name,
            email: e.studentId.email,
            studentId: e.studentId.studentId || null,
          },
          ...evalResult,
        };
      })
  );

  return {
    assignmentId: assignment._id.toString(),
    title: assignment.title,
    completionRule: assignment.completionRule || 'ALL_PASSED',
    totalEnrolled: studentProgress.length,
    completedStudents: studentProgress.filter((s) => s.isCompleted).length,
    students: studentProgress,
  };
}
