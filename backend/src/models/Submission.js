import mongoose from 'mongoose';

export const SUBMISSION_STATUS = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'EVALUATED', 'RETURNED'];

const submissionSchema = new mongoose.Schema(
  {
    universityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: [true, 'University reference is required'],
      index: true,
    },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      required: [true, 'Assignment reference is required'],
      index: true,
    },
    exerciseId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course reference is required'],
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student reference is required'],
      index: true,
    },
    attemptNumber: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    sourceCode: {
      type: String,
      default: '',
    },
    programmingLanguage: {
      type: String,
      default: 'PYTHON',
    },
    files: [
      {
        path: { type: String, required: true },
        content: { type: String, default: '' },
      },
    ],
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    sourceHash: {
      type: String,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: SUBMISSION_STATUS,
      default: 'DRAFT',
      index: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    isLate: {
      type: Boolean,
      default: false,
    },
    score: {
      type: Number,
      default: null,
      min: 0,
    },
    maxScore: {
      type: Number,
      default: 100,
      min: 1,
    },
    feedback: {
      general: { type: String, default: '' },
      strengths: { type: String, default: '' },
      improvements: { type: String, default: '' },
    },
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
    executionResult: {
      status: {
        type: String,
        enum: [
          'NOT_RUN',
          'PENDING',
          'PASSED',
          'FAILED',
          'ERROR',
          'TIMEOUT',
          'COMPILE_ERROR',
          'RUNTIME_ERROR',
          'OUTPUT_LIMIT',
          'UNAVAILABLE',
        ],
        default: 'NOT_RUN',
      },
      executedAt: { type: Date, default: null },
      executionJobId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ExecutionJob',
        default: null,
      },
      executionResultId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ExecutionResult',
        default: null,
      },
      sourceRevision: { type: Number, default: null },
      stdout: { type: String, default: '' },
      stderr: { type: String, default: '' },
      compileOutput: { type: String, default: '' },
      durationMs: { type: Number, default: null },
      testsSummary: {
        total: { type: Number, default: 0 },
        passed: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
        score: { type: Number, default: 0 },
        totalPoints: { type: Number, default: 0 },
        earnedPoints: { type: Number, default: 0 },
      },
      details: {
        type: String,
        default: 'No execution recorded for this submission yet.',
      },
    },
  },
  {
    timestamps: true,
  }
);

submissionSchema.index({ studentId: 1, assignmentId: 1, attemptNumber: 1 });
submissionSchema.index({ studentId: 1, assignmentId: 1, exerciseId: 1, attemptNumber: 1 });
submissionSchema.index({ assignmentId: 1, status: 1 });
submissionSchema.index({ studentId: 1, courseId: 1 });

export const Submission =
  mongoose.models.Submission || mongoose.model('Submission', submissionSchema);
