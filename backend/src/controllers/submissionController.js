import { Submission } from '../models/Submission.js';
import { Assignment } from '../models/Assignment.js';
import { Course } from '../models/Course.js';
import { Enrollment } from '../models/Enrollment.js';
import { Workspace } from '../models/Workspace.js';
import { ExecutionJob } from '../models/ExecutionJob.js';
import { ExecutionResult } from '../models/ExecutionResult.js';
import { checkExecutionEngineHealth } from '../services/execution/dockerService.js';
import { executionQueue } from '../services/execution/executionQueue.js';
import { EXECUTION_DEFAULTS } from '../services/execution/executionSecurity.js';
import { computeSourceHash } from '../utils/sourceHash.js';
import { recalculateLessonProgressForAssignment } from '../services/lms/labProgressService.js';

export const saveDraft = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const studentId = req.user._id || req.user.id;
    const { sourceCode, programmingLanguage, files, exerciseId } = req.body;

    const assignment = await Assignment.findById(assignmentId);
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    const hasExercises = Array.isArray(assignment.exercises) && assignment.exercises.length > 0;
    let targetExercise = null;
    if (hasExercises) {
      if (!exerciseId) {
        return res.status(400).json({ success: false, message: 'exerciseId is required for multi-exercise labs' });
      }
      targetExercise = assignment.exercises.find((e) => e._id.toString() === String(exerciseId));
      if (!targetExercise) {
        return res.status(404).json({ success: false, message: 'Exercise not found in this lab' });
      }
    }
    const exerciseFilter = targetExercise ? targetExercise._id : null;

    // Verify tenant
    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (assignment.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized assignment access' });
    }

    // Verify enrollment
    const enrollment = await Enrollment.findOne({
      studentId,
      courseId: assignment.courseId,
      status: 'ACTIVE',
    });
    if (!enrollment) {
      return res.status(403).json({ success: false, message: 'You must be enrolled to work on this assignment' });
    }

    const completedAttempts = await Submission.countDocuments({
      assignmentId,
      studentId,
      exerciseId: exerciseFilter,
      status: { $ne: 'DRAFT' },
    });

    if (completedAttempts >= assignment.maxAttempts) {
      return res.status(400).json({
        success: false,
        message: `Maximum allowed attempts (${assignment.maxAttempts}) reached for this assignment`,
      });
    }

    // Find existing draft or create new
    let draft = await Submission.findOne({
      assignmentId,
      studentId,
      exerciseId: exerciseFilter,
      status: 'DRAFT',
    });

    if (draft) {
      draft.sourceCode = sourceCode !== undefined ? sourceCode : draft.sourceCode;
      draft.programmingLanguage = programmingLanguage || draft.programmingLanguage;
      draft.files = files || draft.files;
      await draft.save();
    } else {
      draft = await Submission.create({
        universityId: assignment.universityId,
        assignmentId: assignment._id,
        exerciseId: exerciseFilter,
        courseId: assignment.courseId,
        studentId,
        attemptNumber: completedAttempts + 1,
        sourceCode: sourceCode || targetExercise?.starterCode || assignment.starterCode || '',
        programmingLanguage: programmingLanguage || targetExercise?.programmingLanguage || assignment.programmingLanguage || 'PYTHON',
        files: files || [],
        status: 'DRAFT',
        maxScore: targetExercise?.marks || assignment.totalMarks,
      });
    }

    res.json({
      success: true,
      message: 'Draft saved successfully',
      submission: draft,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const submitSolution = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const studentId = req.user._id || req.user.id;
    const { sourceCode, programmingLanguage, files, workspaceId, sourceRevision, exerciseId } = req.body;

    const assignment = await Assignment.findById(assignmentId);
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    const hasExercises = Array.isArray(assignment.exercises) && assignment.exercises.length > 0;
    let targetExercise = null;
    if (hasExercises) {
      if (!exerciseId) {
        return res.status(400).json({ success: false, message: 'exerciseId is required for multi-exercise labs' });
      }
      targetExercise = assignment.exercises.find((e) => e._id.toString() === String(exerciseId));
      if (!targetExercise) {
        return res.status(404).json({ success: false, message: 'Exercise not found in this lab' });
      }
    }
    const exerciseFilter = targetExercise ? targetExercise._id : null;

    // Verify tenant
    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (assignment.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized assignment access' });
    }

    if (assignment.status !== 'PUBLISHED') {
      return res.status(400).json({ success: false, message: 'Assignment is not open for submission' });
    }

    // Verify enrollment
    const enrollment = await Enrollment.findOne({
      studentId,
      courseId: assignment.courseId,
      status: 'ACTIVE',
    });
    if (!enrollment) {
      return res.status(403).json({ success: false, message: 'Must be enrolled to submit this assignment' });
    }

    // Server-side deadline check
    const now = new Date();
    const isLate = now > new Date(assignment.dueDate);
    if (isLate && !assignment.allowLateSubmission) {
      return res.status(400).json({
        success: false,
        message: 'The deadline for this assignment has passed and late submissions are disabled',
      });
    }

    // Check attempts limit
    const completedAttempts = await Submission.countDocuments({
      assignmentId,
      studentId,
      exerciseId: exerciseFilter,
      status: { $ne: 'DRAFT' },
    });

    if (completedAttempts >= assignment.maxAttempts) {
      return res.status(400).json({
        success: false,
        message: `Maximum allowed attempts (${assignment.maxAttempts}) reached for this assignment`,
      });
    }

    // Check if upgrading an existing draft
    let submission = await Submission.findOne({
      assignmentId,
      studentId,
      exerciseId: exerciseFilter,
      status: 'DRAFT',
    });

    const codeToSubmit = sourceCode !== undefined ? sourceCode : (submission?.sourceCode || '');
    if (!codeToSubmit.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot submit an empty solution. Please provide source code.',
      });
    }

    const submittedLang = (
      programmingLanguage ||
      submission?.programmingLanguage ||
      targetExercise?.programmingLanguage ||
      assignment.programmingLanguage ||
      'PYTHON'
    ).toUpperCase();
    const submittedFiles = files || submission?.files || [];

    // Resolve optional workspace owned by this student for this assignment (and exercise)
    let targetWorkspace = null;
    if (workspaceId) {
      const ws = await Workspace.findById(workspaceId).lean();
      if (
        ws &&
        ws.universityId.toString() === assignment.universityId.toString() &&
        ws.ownerId.toString() === studentId.toString() &&
        (!exerciseFilter || ws.exerciseId?.toString() === exerciseFilter.toString())
      ) {
        targetWorkspace = ws;
      }
    } else {
      targetWorkspace = await Workspace.findOne({
        universityId: assignment.universityId,
        ownerId: studentId,
        assignmentId: assignment._id,
        exerciseId: exerciseFilter,
      }).lean();
    }

    const effectiveRevision = sourceRevision || targetWorkspace?.revision || 1;
    const sourceHash = computeSourceHash({
      programmingLanguage: submittedLang,
      files: submittedFiles,
      sourceCode: codeToSubmit,
    });

    if (submission) {
      submission.sourceCode = codeToSubmit;
      submission.programmingLanguage = submittedLang;
      submission.files = submittedFiles;
      submission.exerciseId = exerciseFilter;
      submission.workspaceId = targetWorkspace?._id || submission.workspaceId || null;
      submission.sourceHash = sourceHash;
      submission.status = 'SUBMITTED';
      submission.submittedAt = now;
      submission.isLate = isLate;
      submission.attemptNumber = completedAttempts + 1;
      await submission.save();
    } else {
      submission = await Submission.create({
        universityId: assignment.universityId,
        assignmentId: assignment._id,
        exerciseId: exerciseFilter,
        courseId: assignment.courseId,
        studentId,
        attemptNumber: completedAttempts + 1,
        sourceCode: codeToSubmit,
        programmingLanguage: submittedLang,
        files: submittedFiles,
        workspaceId: targetWorkspace?._id || null,
        sourceHash,
        status: 'SUBMITTED',
        submittedAt: now,
        isLate,
        maxScore: targetExercise?.marks || assignment.totalMarks,
      });
    }

    // Phase 1B / Phase 3: Match or enqueue execution for the EXACT submitted source-code snapshot
    const activeTestCases = targetExercise ? (targetExercise.testCases || []) : (assignment.testCases || []);
    const hasTestCases = Array.isArray(activeTestCases) && activeTestCases.length > 0;
    const matchingJobQuery = {
      universityId: assignment.universityId,
      userId: studentId,
      assignmentId: assignment._id,
      exerciseId: exerciseFilter,
      sourceHash,
      status: { $in: ['COMPLETED', 'TIMEOUT'] },
      resultId: { $ne: null },
      ...(hasTestCases ? { mode: 'TEST' } : {}),
      ...(targetWorkspace ? { workspaceId: targetWorkspace._id } : {}),
      ...(sourceRevision ? { sourceRevision } : {}),
    };

    const existingJob = await ExecutionJob.findOne(matchingJobQuery).sort({ createdAt: -1 }).lean();
    const existingResult = existingJob?.resultId
      ? await ExecutionResult.findById(existingJob.resultId).lean()
      : null;

    if (existingJob && existingResult) {
      submission.executionResult = {
        status: existingResult.status,
        executedAt: existingJob.completedAt || existingResult.createdAt || now,
        executionJobId: existingJob._id,
        executionResultId: existingResult._id,
        sourceRevision: existingJob.sourceRevision,
        stdout: existingResult.stdout || '',
        stderr: existingResult.stderr || '',
        compileOutput: existingResult.compileOutput || '',
        durationMs: typeof existingResult.durationMs === 'number' ? existingResult.durationMs : 0,
        testsSummary: {
          total: existingResult.summary?.total || 0,
          passed: existingResult.summary?.passed || 0,
          failed: existingResult.summary?.failed || 0,
          score: existingResult.summary?.score || 0,
          totalPoints: existingResult.summary?.totalPoints || 0,
          earnedPoints: existingResult.summary?.earnedPoints || 0,
        },
        details: `Matched execution result for exact submitted snapshot (rev ${existingJob.sourceRevision}).`,
      };
      await submission.save();
    } else {
      const dockerHealth = await checkExecutionEngineHealth();
      if (!dockerHealth.isAvailable) {
        submission.executionResult = {
          status: 'UNAVAILABLE',
          executedAt: null,
          executionJobId: null,
          executionResultId: null,
          sourceRevision: effectiveRevision,
          stdout: '',
          stderr: '',
          compileOutput: '',
          durationMs: null,
          testsSummary: { total: 0, passed: 0, failed: 0, score: 0, totalPoints: 0, earnedPoints: 0 },
          details: 'Execution engine unavailable at submission time. Submission saved for manual evaluation.',
        };
        await submission.save();
      } else if (targetWorkspace) {
        const snapshotFiles =
          submittedFiles.length > 0
            ? submittedFiles.map((f) => ({
                path: f.path,
                name: f.name || f.path.split('/').pop(),
                content: f.content || '',
                isEntry: Boolean(f.isEntry),
              }))
            : [{ path: 'main', name: 'main', content: codeToSubmit, isEntry: true }];

        const queuedJob = await ExecutionJob.create({
          universityId: assignment.universityId,
          userId: studentId,
          workspaceId: targetWorkspace._id,
          assignmentId: assignment._id,
          exerciseId: exerciseFilter,
          submissionId: submission._id,
          sourceRevision: effectiveRevision,
          sourceHash,
          programmingLanguage: submittedLang,
          mode: hasTestCases ? 'TEST' : 'RUN',
          status: 'QUEUED',
          timeoutMs: EXECUTION_DEFAULTS.TIMEOUT_MS,
          memoryLimitMb: EXECUTION_DEFAULTS.MEMORY_MB,
          cpuLimit: EXECUTION_DEFAULTS.CPU_LIMIT,
        });

        await executionQueue.enqueue(queuedJob, {
          files: snapshotFiles,
          testCases: hasTestCases ? activeTestCases : [],
          stdinInput: '',
          entryFile: null,
        });

        submission.executionResult = {
          status: 'PENDING',
          executedAt: null,
          executionJobId: queuedJob._id,
          executionResultId: null,
          sourceRevision: effectiveRevision,
          stdout: '',
          stderr: '',
          compileOutput: '',
          durationMs: null,
          testsSummary: { total: 0, passed: 0, failed: 0, score: 0, totalPoints: 0, earnedPoints: 0 },
          details: 'Automated execution queued for exact submitted snapshot.',
        };
        await submission.save();
      } else {
        submission.executionResult = {
          status: 'NOT_RUN',
          executedAt: null,
          executionJobId: null,
          executionResultId: null,
          sourceRevision: effectiveRevision,
          stdout: '',
          stderr: '',
          compileOutput: '',
          durationMs: null,
          testsSummary: { total: 0, passed: 0, failed: 0, score: 0, totalPoints: 0, earnedPoints: 0 },
          details: 'No workspace linked for automated execution.',
        };
        await submission.save();
      }
    }

    // Phase 3: Recalculate LessonProgress automatically based on lab completion rule
    await recalculateLessonProgressForAssignment(assignment, studentId);

    const populated = await Submission.findById(submission._id)
      .populate('assignmentId', 'title totalMarks passingMarks completionRule')
      .populate('studentId', 'name email studentId');

    res.status(201).json({
      success: true,
      message: isLate
        ? 'Assignment submitted (Recorded as LATE)'
        : 'Assignment submitted successfully',
      submission: populated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getSubmissions = async (req, res) => {
  try {
    const universityId =
      req.user.role === 'SUPER_ADMIN' && req.query.universityId
        ? req.query.universityId
        : req.user.universityId?._id || req.user.universityId;

    const filter = universityId ? { universityId } : {};

    if (req.query.assignmentId) {
      filter.assignmentId = req.query.assignmentId;
    }
    if (req.query.courseId) {
      filter.courseId = req.query.courseId;
    }
    if (req.query.status) {
      filter.status = req.query.status;
    }

    // Role filtering: Student can ONLY see their own submissions
    if (req.user.role === 'STUDENT') {
      filter.studentId = req.user._id || req.user.id;
    } else {
      // Teachers and Admins do NOT see unfinished student drafts in general list
      if (!req.query.includeDrafts) {
        filter.status = { $ne: 'DRAFT' };
      }
    }

    const submissions = await Submission.find(filter)
      .populate('studentId', 'name email avatar studentId department')
      .populate('assignmentId', 'title code totalMarks dueDate difficulty programmingLanguage')
      .populate('evaluatedBy', 'name email')
      .select('-files -sourceCode') // Don't load giant source code strings in bulk list
      .sort({ submittedAt: -1, createdAt: -1 });

    res.json({
      success: true,
      count: submissions.length,
      submissions,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getSubmissionById = async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id)
      .populate('studentId', 'name email avatar studentId department')
      .populate({
        path: 'assignmentId',
        select: 'title description instructions totalMarks passingMarks dueDate difficulty programmingLanguage allowLateSubmission',
      })
      .populate('courseId', 'title code')
      .populate('evaluatedBy', 'name email avatar');

    if (!submission) {
      return res.status(404).json({ success: false, message: 'Submission not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && submission.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized submission access' });
    }

    // Ownership check for students
    if (req.user.role === 'STUDENT') {
      const studentId = req.user._id || req.user.id;
      if (submission.studentId._id.toString() !== studentId.toString()) {
        return res.status(403).json({ success: false, message: 'Cannot access another student submission' });
      }
    }

    res.json({
      success: true,
      submission,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const evaluateSubmission = async (req, res) => {
  try {
    const { score, feedback, status } = req.body;
    const submission = await Submission.findById(req.params.id).populate('assignmentId');

    if (!submission) {
      return res.status(404).json({ success: false, message: 'Submission not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && submission.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized submission access' });
    }

    // Teacher authorization check
    if (req.user.role === 'TEACHER') {
      const course = await Course.findById(submission.courseId);
      const isInstructor = course?.instructors.some(
        (id) => id.toString() === (req.user._id || req.user.id).toString()
      );
      if (!isInstructor) {
        return res.status(403).json({ success: false, message: 'You are not assigned to grade this course' });
      }
    }

    const maxScore = submission.maxScore || submission.assignmentId?.totalMarks || 100;
    const numScore = Number(score);

    if (isNaN(numScore) || numScore < 0 || numScore > maxScore) {
      return res.status(400).json({
        success: false,
        message: `Score must be a number between 0 and ${maxScore}`,
      });
    }

    submission.score = numScore;
    submission.status = status || 'EVALUATED';
    submission.evaluatedBy = req.user._id || req.user.id;
    submission.evaluatedAt = new Date();

    if (feedback) {
      submission.feedback = {
        general: feedback.general || submission.feedback?.general || '',
        strengths: feedback.strengths || submission.feedback?.strengths || '',
        improvements: feedback.improvements || submission.feedback?.improvements || '',
      };
    }

    await submission.save();

    const populated = await Submission.findById(submission._id)
      .populate('studentId', 'name email studentId')
      .populate('evaluatedBy', 'name email');

    res.json({
      success: true,
      message: 'Submission evaluated successfully',
      submission: populated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const returnSubmission = async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      return res.status(404).json({ success: false, message: 'Submission not found' });
    }

    const userUni = req.user.universityId?._id?.toString() || req.user.universityId?.toString();
    if (req.user.role !== 'SUPER_ADMIN' && submission.universityId.toString() !== userUni) {
      return res.status(403).json({ success: false, message: 'Unauthorized submission access' });
    }

    submission.status = 'RETURNED';
    if (req.body.feedback) {
      submission.feedback = {
        ...submission.feedback,
        general: req.body.feedback.general || submission.feedback?.general || '',
      };
    }
    await submission.save();

    res.json({
      success: true,
      message: 'Submission returned to student',
      submission,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
