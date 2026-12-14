import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { examService } from '../../services/examService';
import { examSessionService } from '../../services/examSessionService';
import {
  Activity,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
  Shield,
  Wifi,
  WifiOff,
  Eye,
  X,
} from 'lucide-react';

export function ExamMonitoringPage() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [exam, setExam] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedReview, setSelectedReview] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);

  const handleOpenReview = async (sessionId) => {
    setReviewLoading(true);
    try {
      const data = await examSessionService.getProctoringEvents(sessionId);
      setSelectedReview(data);
    } catch (err) {
      setError(err.message || 'Failed to load integrity event history');
    } finally {
      setReviewLoading(false);
    }
  };

  const loadData = useCallback(async () => {
    try {
      const [examRes, sessionsRes] = await Promise.all([
        examService.getExamById(examId),
        examService.getLiveExamSessions(examId),
      ]);

      if (examRes?.exam) setExam(examRes.exam);
      if (sessionsRes?.sessions) setSessions(sessionsRes.sessions);
    } catch (err) {
      setError(err.message || 'Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 15000);
    return () => clearInterval(interval);
  }, [loadData]);

  const total = sessions.length;
  const inProgress = sessions.filter((s) => s.status === 'IN_PROGRESS').length;
  const submitted = sessions.filter((s) => s.status === 'SUBMITTED' || s.status === 'AUTO_SUBMITTED').length;
  const disconnected = sessions.filter((s) => s.connectionStatus === 'DISCONNECTED').length;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 text-left">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/app/teacher/exams')}
            className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-emerald-500 animate-pulse" />
              <h1 className="text-xl font-bold text-foreground">Live Exam Monitor</h1>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                Live
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">{exam?.title || 'Examination'}</p>
          </div>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Real-time KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-border bg-card/60">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Enrolled Candidates</span>
            <Users className="h-4 w-4" />
          </div>
          <p className="text-2xl font-bold text-foreground font-mono mt-2">{total}</p>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card/60">
          <div className="flex items-center justify-between text-emerald-500 text-xs font-semibold">
            <span>In Progress</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="text-2xl font-bold text-emerald-500 font-mono mt-2">{inProgress}</p>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card/60">
          <div className="flex items-center justify-between text-primary text-xs font-semibold">
            <span>Finalized Submissions</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="text-2xl font-bold text-foreground font-mono mt-2">{submitted}</p>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card/60">
          <div className="flex items-center justify-between text-amber-500 text-xs font-semibold">
            <span>Disconnected</span>
            <WifiOff className="h-4 w-4" />
          </div>
          <p className="text-2xl font-bold text-amber-500 font-mono mt-2">{disconnected}</p>
        </div>
      </div>

      {/* Candidate Sessions Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border bg-muted/20 flex items-center justify-between">
          <h3 className="font-semibold text-sm text-foreground">Candidate Sessions</h3>
          <span className="text-xs font-mono text-muted-foreground">Auto-refreshing every 15s</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/30 border-b border-border text-[11px] font-mono text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Connection</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Remaining Time</th>
                <th className="px-4 py-3">Integrity Warnings</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sessions.length > 0 ? (
                sessions.map((s) => {
                  const minutes = Math.floor(s.remainingSeconds / 60);
                  const seconds = s.remainingSeconds % 60;
                  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
                  const isIntegrityAutoSubmit =
                    s.submissionReason === 'INTEGRITY_VIOLATION_LIMIT';
                  const vCount = s.integrityViolationCount || 0;
                  const vLimit = s.violationLimit || 3;

                  return (
                    <tr key={s.id} className="hover:bg-muted/10 transition-colors">
                      <td className="px-4 py-3 font-medium text-foreground">
                        <div>{s.student?.name || 'Candidate'}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {s.student?.studentId ? `${s.student.studentId} • ` : ''}
                          {s.student?.email}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            s.status === 'IN_PROGRESS'
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : isIntegrityAutoSubmit
                              ? 'bg-red-500/10 text-red-500'
                              : s.status === 'SUBMITTED'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {s.status}
                        </span>
                        {isIntegrityAutoSubmit && (
                          <div className="text-[10px] text-red-500 mt-1 font-sans">
                            Auto-submitted after 3 integrity violations
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {s.connectionStatus === 'ONLINE' ? (
                          <span className="flex items-center gap-1 text-emerald-500">
                            <Wifi className="h-3.5 w-3.5" />
                            <span>Online</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-amber-500">
                            <WifiOff className="h-3.5 w-3.5" />
                            <span>Disconnected</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {s.answeredCount} / {s.totalQuestions} Problems
                      </td>
                      <td className="px-4 py-3 font-mono">{s.status === 'IN_PROGRESS' ? timeFormatted : '—'}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                        <div className={vCount >= vLimit ? 'text-red-500 font-semibold' : vCount > 0 ? 'text-amber-500 font-semibold' : ''}>
                          Violations: {vCount} / {vLimit}
                        </div>
                        <div className="text-[10px] mt-0.5">
                          <span>Tabs: {s.proctoringStats?.tabHiddenCount || 0}</span>
                          <span className="mx-1.5">•</span>
                          <span>Fullscreen: {s.proctoringStats?.fullscreenExitCount || 0}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-right font-semibold text-foreground">
                        {s.score} / {s.maxScore}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleOpenReview(s.id)}
                          disabled={reviewLoading}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Events</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No candidates currently in examination session.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Incident Review Modal */}
      {selectedReview && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="max-w-2xl w-full rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-border flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase font-semibold">
                  <Shield className="h-4 w-4" />
                  <span>Session Integrity Review</span>
                </div>
                <h3 className="text-base font-bold text-foreground mt-1">
                  {selectedReview.student?.name || 'Candidate'}{' '}
                  {selectedReview.student?.studentId ? `(${selectedReview.student.studentId})` : ''}
                </h3>
                <p className="text-xs text-muted-foreground font-mono">
                  {selectedReview.exam?.title || exam?.title} • {selectedReview.student?.email}
                </p>
              </div>
              <button
                onClick={() => setSelectedReview(null)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-muted/40 border border-border font-mono">
                <div>
                  <span className="text-[10px] text-muted-foreground block">STATUS</span>
                  <span className="font-semibold text-foreground">{selectedReview.status}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block">VIOLATIONS</span>
                  <span className="font-semibold text-foreground">
                    {selectedReview.integrityViolationCount} / {selectedReview.violationLimit || 3}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block">AUTO SCORE</span>
                  <span className="font-semibold text-foreground">
                    {selectedReview.submission
                      ? `${selectedReview.submission.totalAutomatedScore} / ${selectedReview.submission.maxScore}`
                      : 'Pending'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block">FINAL GRADE</span>
                  <span className="font-semibold text-foreground">
                    {selectedReview.submission?.finalGrade ?? 'Not Graded'}
                  </span>
                </div>
              </div>

              {selectedReview.submissionReason === 'INTEGRITY_VIOLATION_LIMIT' && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="font-semibold">Auto-submitted after 3 integrity violations</span>
                </div>
              )}

              <div>
                <h4 className="font-semibold text-foreground mb-2">Chronological Event Timeline</h4>
                {selectedReview.events?.length > 0 ? (
                  <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
                    {selectedReview.events.map((ev) => (
                      <div key={ev.id} className="px-3 py-2 flex items-center justify-between gap-3 bg-background/50">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                              ev.countedAsStrike
                                ? 'bg-amber-500/15 text-amber-500 font-semibold'
                                : ev.type === 'AUTO_SUBMITTED'
                                ? 'bg-red-500/15 text-red-500 font-semibold'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {ev.type}
                          </span>
                          {ev.countedAsStrike && ev.violationCount && (
                            <span className="text-[10px] font-mono text-amber-500">
                              Strike {ev.violationCount} of {selectedReview.violationLimit || 3}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground italic">No events recorded for this session.</p>
                )}
              </div>

              <p className="text-[11px] text-muted-foreground italic">
                Integrity events are recorded as factual browser session telemetry for instructor review.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
