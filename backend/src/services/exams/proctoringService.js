import { ProctoringEvent, PROCTORING_EVENT_TYPES } from '../../models/ProctoringEvent.js';
import { ExamSession } from '../../models/ExamSession.js';
import { Exam } from '../../models/Exam.js';
import { Course } from '../../models/Course.js';
import { ExamSubmission } from '../../models/ExamSubmission.js';
import { examSessionService } from './examSessionService.js';

function getUniversityId(user) {
  return (user?.universityId?._id || user?.universityId)?.toString();
}

function getUserId(user) {
  return (user?._id || user?.id)?.toString();
}

const STRIKE_EVENT_TYPES = new Set(['TAB_HIDDEN', 'TAB_SWITCH', 'FULLSCREEN_EXIT']);

function getWarningInfo(violationCount, violationLimit = 3) {
  if (violationCount >= violationLimit) {
    return {
      warningLevel: 'AUTO_SUBMITTED',
      warningMessage: 'Auto-submitted after 3 integrity violations',
    };
  }
  if (violationCount === 2) {
    return {
      warningLevel: 'FINAL_WARNING',
      warningMessage: 'Final warning (2 of 3): One more violation will automatically submit your exam.',
    };
  }
  if (violationCount === 1) {
    return {
      warningLevel: 'WARNING_1',
      warningMessage: 'Warning 1 of 3: Switching tabs or exiting fullscreen is not permitted.',
    };
  }
  return {
    warningLevel: 'NONE',
    warningMessage: null,
  };
}

export class ProctoringService {
  /**
   * Records a factual observable proctoring signal and enforces the 3-strike policy
   */
  async recordEvent(user, sessionId, { type, durationMs = 0, metadata = {}, eventId = null }) {
    const universityId = getUniversityId(user);
    const userId = getUserId(user);

    // 1. Validate event type
    if (!PROCTORING_EVENT_TYPES.includes(type)) {
      const err = new Error(`Unsupported proctoring event type: ${type}`);
      err.statusCode = 400;
      throw err;
    }

    // 2. Validate session existence and ownership
    const session = await ExamSession.findById(sessionId);
    if (!session || session.universityId.toString() !== universityId) {
      const err = new Error('Exam session not found');
      err.statusCode = 404;
      throw err;
    }

    if (user.role === 'STUDENT' && session.studentId.toString() !== userId) {
      const err = new Error('Unauthorized event logging');
      err.statusCode = 403;
      throw err;
    }

    // 3. Reject events on already-submitted or closed sessions
    if (session.status !== 'IN_PROGRESS') {
      const err = new Error(`Exam session is already closed (Status: ${session.status})`);
      err.statusCode = 409;
      throw err;
    }

    // 4. Reject events if server deadline has already passed
    if (session.deadlineAt && new Date(session.deadlineAt).getTime() <= Date.now()) {
      await examSessionService.autoSubmitSession(session._id, 'AUTO_SUBMITTED', 'TIMER_EXPIRY');
      const err = new Error('Exam deadline reached; session has been auto-submitted');
      err.statusCode = 409;
      throw err;
    }

    const normalizedEventId =
      typeof eventId === 'string' && eventId.trim().length > 0 ? eventId.trim() : null;
    const violationLimit = session.violationLimit || 3;

    // 5. Idempotency check by eventId
    if (normalizedEventId) {
      const existingEvent = await ProctoringEvent.findOne({
        sessionId: session._id,
        eventId: normalizedEventId,
      }).lean();

      if (existingEvent) {
        const currentCount = session.integrityViolationCount || 0;
        const { warningLevel, warningMessage } = getWarningInfo(currentCount, violationLimit);
        return {
          success: true,
          deduplicated: true,
          countedAsStrike: Boolean(existingEvent.countedAsStrike),
          integrityViolationCount: currentCount,
          violationLimit,
          warningLevel,
          warningMessage,
          autoSubmitted: session.status === 'AUTO_SUBMITTED',
          sessionStatus: session.status,
          submissionReason: session.submissionReason || null,
          event: {
            id: existingEvent._id,
            eventId: existingEvent.eventId,
            type: existingEvent.type,
            severity: existingEvent.severity,
            timestamp: existingEvent.timestamp,
            durationMs: existingEvent.durationMs,
            countedAsStrike: existingEvent.countedAsStrike,
            violationCount: existingEvent.violationCount,
          },
        };
      }
    }

    const isStrike = STRIKE_EVENT_TYPES.has(type);
    let severity = 'INFO';
    if (isStrike || type === 'NETWORK_DISCONNECTED') {
      severity = 'NOTICE';
    } else if (type === 'TERMINATED_BY_TEACHER') {
      severity = 'ATTENTION';
    }

    // 6. Create event record FIRST when eventId is supplied so concurrent duplicate eventIds
    //    hit the unique partial index before incrementing integrityViolationCount
    const now = new Date();
    let event;
    try {
      event = await ProctoringEvent.create({
        universityId,
        examId: session.examId,
        sessionId: session._id,
        studentId: userId,
        type,
        severity,
        timestamp: now,
        durationMs: typeof durationMs === 'number' ? durationMs : 0,
        metadata: metadata || {},
        eventId: normalizedEventId,
        countedAsStrike: isStrike,
      });
    } catch (err) {
      if (err?.code === 11000 && normalizedEventId) {
        const existingEvent = await ProctoringEvent.findOne({
          sessionId: session._id,
          eventId: normalizedEventId,
        }).lean();
        const latestSession = await ExamSession.findById(session._id).lean();
        const currentCount = latestSession?.integrityViolationCount || 0;
        const { warningLevel, warningMessage } = getWarningInfo(currentCount, violationLimit);
        return {
          success: true,
          deduplicated: true,
          countedAsStrike: Boolean(existingEvent?.countedAsStrike),
          integrityViolationCount: currentCount,
          violationLimit,
          warningLevel,
          warningMessage,
          autoSubmitted: latestSession?.status === 'AUTO_SUBMITTED',
          sessionStatus: latestSession?.status || session.status,
          submissionReason: latestSession?.submissionReason || null,
          event: existingEvent
            ? {
                id: existingEvent._id,
                eventId: existingEvent.eventId,
                type: existingEvent.type,
                severity: existingEvent.severity,
                timestamp: existingEvent.timestamp,
                durationMs: existingEvent.durationMs,
                countedAsStrike: existingEvent.countedAsStrike,
                violationCount: existingEvent.violationCount,
              }
            : null,
        };
      }
      throw err;
    }

    // 7. Atomically increment session counters
    let updatedSession = session;
    let currentViolationCount = session.integrityViolationCount || 0;

    if (isStrike) {
      const statField =
        type === 'FULLSCREEN_EXIT'
          ? 'proctoringStats.fullscreenExitCount'
          : 'proctoringStats.tabHiddenCount';

      updatedSession = await ExamSession.findOneAndUpdate(
        { _id: session._id, status: 'IN_PROGRESS' },
        {
          $inc: {
            integrityViolationCount: 1,
            [statField]: 1,
          },
          $set: { lastViolationAt: now },
        },
        { new: true }
      );

      if (!updatedSession) {
        await ProctoringEvent.deleteOne({ _id: event._id });
        const err = new Error('Exam session is already closed');
        err.statusCode = 409;
        throw err;
      }

      currentViolationCount = updatedSession.integrityViolationCount;
      event.violationCount = currentViolationCount;
      await event.save();
    } else {
      // Non-strike telemetry (WINDOW_BLUR never counts as a strike)
      const incStats = {};
      if (type === 'WINDOW_BLUR') incStats['proctoringStats.blurCount'] = 1;
      if (type === 'NETWORK_DISCONNECTED') incStats['proctoringStats.disconnectCount'] = 1;
      if (type === 'COPY_ATTEMPT' || type === 'PASTE_ATTEMPT') incStats['proctoringStats.copyPasteCount'] = 1;

      if (Object.keys(incStats).length > 0) {
        updatedSession = await ExamSession.findOneAndUpdate(
          { _id: session._id, status: 'IN_PROGRESS' },
          { $inc: incStats },
          { new: true }
        );
        if (!updatedSession) {
          await ProctoringEvent.deleteOne({ _id: event._id });
          const err = new Error('Exam session is already closed');
          err.statusCode = 409;
          throw err;
        }
      }
    }

    // 8. Auto-submit on 3rd strike
    let autoSubmitResult = null;
    if (isStrike && currentViolationCount >= violationLimit) {
      autoSubmitResult = await examSessionService.autoSubmitSession(
        session._id,
        'AUTO_SUBMITTED',
        'INTEGRITY_VIOLATION_LIMIT'
      );
    }

    const { warningLevel, warningMessage } = isStrike
      ? getWarningInfo(currentViolationCount, violationLimit)
      : { warningLevel: 'NONE', warningMessage: null };

    return {
      success: true,
      countedAsStrike: isStrike,
      integrityViolationCount: currentViolationCount,
      violationLimit,
      warningLevel,
      warningMessage,
      autoSubmitted: Boolean(autoSubmitResult) || currentViolationCount >= violationLimit,
      sessionStatus: autoSubmitResult?.status || updatedSession.status,
      submissionReason: autoSubmitResult?.submissionReason || updatedSession.submissionReason || null,
      submissionId: autoSubmitResult?.submissionId || null,
      event: {
        id: event._id,
        eventId: event.eventId,
        type: event.type,
        severity: event.severity,
        timestamp: event.timestamp,
        durationMs: event.durationMs,
        countedAsStrike: event.countedAsStrike,
        violationCount: event.violationCount,
      },
    };
  }

  /**
   * Retrieves chronological proctoring timeline for an exam session
   */
  async getEvents(user, sessionId) {
    const universityId = getUniversityId(user);
    const userId = getUserId(user);

    const session = await ExamSession.findById(sessionId)
      .populate('studentId', 'name email studentId avatar')
      .populate('examId', 'title createdBy courseId');

    if (!session || session.universityId.toString() !== universityId) {
      const err = new Error('Exam session not found');
      err.statusCode = 404;
      throw err;
    }

    // Students can only view their own proctoring events
    if (user.role === 'STUDENT' && session.studentId?._id?.toString() !== userId && session.studentId?.toString() !== userId) {
      const err = new Error('Unauthorized proctoring access');
      err.statusCode = 403;
      throw err;
    }

    // Teachers can only view events for exams they created or courses they teach
    if (user.role === 'TEACHER') {
      const examDoc = session.examId;
      const isCreator = examDoc?.createdBy && examDoc.createdBy.toString() === userId;
      let isCourseTeacher = false;
      if (!isCreator && examDoc?.courseId) {
        const course = await Course.findById(examDoc.courseId).select('instructors').lean();
        if (course && Array.isArray(course.instructors)) {
          isCourseTeacher = course.instructors.some((t) => t.toString() === userId);
        }
      }
      if (!isCreator && !isCourseTeacher) {
        const err = new Error('Unauthorized: you do not own this examination');
        err.statusCode = 403;
        throw err;
      }
    }

    const [events, submission] = await Promise.all([
      ProctoringEvent.find({ sessionId }).sort({ timestamp: 1 }).lean(),
      ExamSubmission.findOne({ sessionId: session._id })
        .select('_id submissionType submissionReason integrityViolationCount totalAutomatedScore maxScore finalGrade isEvaluated submittedAt')
        .lean(),
    ]);

    return {
      sessionId,
      status: session.status,
      integrityViolationCount: session.integrityViolationCount || 0,
      violationLimit: session.violationLimit || 3,
      submissionReason: session.submissionReason || null,
      terminationReason: session.terminationReason || null,
      submittedAt: session.submittedAt || null,
      student: session.studentId
        ? {
            id: session.studentId._id,
            name: session.studentId.name,
            email: session.studentId.email,
            studentId: session.studentId.studentId || null,
          }
        : null,
      exam: session.examId
        ? {
            id: session.examId._id,
            title: session.examId.title,
          }
        : null,
      submission: submission || null,
      stats: session.proctoringStats,
      events: events.map((e) => ({
        id: e._id,
        eventId: e.eventId || null,
        type: e.type,
        severity: e.severity,
        timestamp: e.timestamp,
        durationMs: e.durationMs,
        countedAsStrike: Boolean(e.countedAsStrike),
        violationCount: e.violationCount ?? null,
        metadata: e.metadata,
      })),
    };
  }

  /**
   * Live exam monitoring telemetry for instructors
   */
  async getLiveExamSessions(user, examId) {
    const universityId = getUniversityId(user);
    const userId = getUserId(user);

    const exam = await Exam.findById(examId).select('universityId createdBy courseId title').lean();
    if (!exam || exam.universityId.toString() !== universityId) {
      const err = new Error('Exam not found');
      err.statusCode = 404;
      throw err;
    }

    if (user.role === 'TEACHER') {
      const isCreator = exam.createdBy && exam.createdBy.toString() === userId;
      let isCourseTeacher = false;
      if (!isCreator && exam.courseId) {
        const course = await Course.findById(exam.courseId).select('instructors').lean();
        if (course && Array.isArray(course.instructors)) {
          isCourseTeacher = course.instructors.some((t) => t.toString() === userId);
        }
      }
      if (!isCreator && !isCourseTeacher) {
        const err = new Error('Unauthorized: you do not own this examination');
        err.statusCode = 403;
        throw err;
      }
    }

    const sessions = await ExamSession.find({ examId, universityId })
      .populate('studentId', 'name email studentId avatar')
      .sort({ updatedAt: -1 })
      .lean();

    const now = Date.now();

    return sessions.map((s) => {
      const remainingSeconds = s.deadlineAt
        ? Math.max(0, Math.floor((new Date(s.deadlineAt).getTime() - now) / 1000))
        : 0;

      const answeredCount = (s.questions || []).filter((q) => q.status === 'ANSWERED').length;

      return {
        id: s._id,
        student: s.studentId,
        attemptNumber: s.attemptNumber,
        status: s.status,
        startedAt: s.startedAt,
        deadlineAt: s.deadlineAt,
        submittedAt: s.submittedAt || null,
        remainingSeconds,
        connectionStatus: s.connectionStatus,
        lastHeartbeatAt: s.lastHeartbeatAt,
        answeredCount,
        totalQuestions: s.questions?.length || 0,
        score: s.score,
        maxScore: s.maxScore,
        finalGrade: s.finalGrade,
        isEvaluated: s.isEvaluated,
        proctoringStats: s.proctoringStats,
        integrityViolationCount: s.integrityViolationCount || 0,
        violationLimit: s.violationLimit || 3,
        submissionReason: s.submissionReason || null,
        terminationReason: s.terminationReason || null,
      };
    });
  }
}

export const proctoringService = new ProctoringService();
