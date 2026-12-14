import React from 'react';
import { Card } from '../ui/Card';
import {
  Terminal,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Code2,
} from 'lucide-react';

const STATUS_BADGES = {
  PASSED: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  FAILED: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
  PENDING: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  UNAVAILABLE: 'bg-muted text-muted-foreground border-border',
  NOT_RUN: 'bg-muted text-muted-foreground border-border',
  TIMEOUT: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  COMPILE_ERROR: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
  RUNTIME_ERROR: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
  OUTPUT_LIMIT: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  ERROR: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
};

export function ExecutionResultCard({ submission }) {
  if (!submission) return null;

  const er = submission.executionResult || null;
  const status = er?.status || 'NOT_RUN';
  const badgeClass = STATUS_BADGES[status] || STATUS_BADGES.NOT_RUN;
  const summary = er?.testsSummary || {};
  const hasTests = (summary.total || 0) > 0;

  return (
    <Card className="p-5 space-y-4 border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">Automated Execution Result</h3>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${badgeClass}`}
        >
          {status === 'PENDING' && <Loader2 className="w-3 h-3 animate-spin" />}
          {status === 'PASSED' && <CheckCircle2 className="w-3 h-3" />}
          {(status === 'FAILED' || status === 'COMPILE_ERROR' || status === 'RUNTIME_ERROR' || status === 'ERROR') && (
            <XCircle className="w-3 h-3" />
          )}
          {(status === 'UNAVAILABLE' || status === 'TIMEOUT' || status === 'OUTPUT_LIMIT') && (
            <AlertTriangle className="w-3 h-3" />
          )}
          <span>{status}</span>
        </span>
      </div>

      {/* Metadata Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-muted/30 border border-border text-xs font-mono">
        <div>
          <span className="text-[10px] text-muted-foreground block">LANGUAGE</span>
          <span className="font-semibold text-foreground flex items-center gap-1 mt-0.5">
            <Code2 className="w-3 h-3 text-primary" />
            {submission.programmingLanguage || 'N/A'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">DURATION</span>
          <span className="font-semibold text-foreground flex items-center gap-1 mt-0.5">
            <Clock className="w-3 h-3 text-primary" />
            {typeof er?.durationMs === 'number' ? `${er.durationMs} ms` : '—'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">TESTS PASSED</span>
          <span className="font-semibold text-foreground mt-0.5 block">
            {hasTests ? `${summary.passed || 0} / ${summary.total}` : '—'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">AUTO POINTS</span>
          <span className="font-semibold text-foreground mt-0.5 block">
            {hasTests && typeof summary.totalPoints === 'number' && summary.totalPoints > 0
              ? `${summary.earnedPoints || 0} / ${summary.totalPoints}`
              : '—'}
          </span>
        </div>
      </div>

      {/* State-specific messages */}
      {status === 'PENDING' && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-400">
          Execution is queued or currently processing. Refresh shortly to inspect output and test results.
        </div>
      )}

      {status === 'UNAVAILABLE' && (
        <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground">
          {er?.details || 'Execution engine was unavailable at submission time. Submitted for manual review.'}
        </div>
      )}

      {status === 'NOT_RUN' && (
        <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground">
          {er?.details || 'No automated execution data recorded for this submission.'}
        </div>
      )}

      {er?.compileOutput && (
        <div className="space-y-1">
          <div className="text-[11px] font-mono font-semibold uppercase text-rose-500">Compile Output</div>
          <pre className="p-3 rounded-lg bg-rose-500/5 border border-rose-500/20 text-xs font-mono text-foreground whitespace-pre-wrap overflow-x-auto max-h-48">
            {er.compileOutput}
          </pre>
        </div>
      )}

      {er?.stdout && (
        <div className="space-y-1">
          <div className="text-[11px] font-mono font-semibold uppercase text-muted-foreground">Program Output (stdout)</div>
          <pre className="p-3 rounded-lg bg-muted/40 border border-border text-xs font-mono text-foreground whitespace-pre-wrap overflow-x-auto max-h-48">
            {er.stdout}
          </pre>
        </div>
      )}

      {er?.stderr && (
        <div className="space-y-1">
          <div className="text-[11px] font-mono font-semibold uppercase text-rose-500">Error Output (stderr)</div>
          <pre className="p-3 rounded-lg bg-rose-500/5 border border-rose-500/20 text-xs font-mono text-rose-500 whitespace-pre-wrap overflow-x-auto max-h-48">
            {er.stderr}
          </pre>
        </div>
      )}

      {submission.submittedAt && (
        <div className="text-[11px] font-mono text-muted-foreground pt-1">
          Submitted at: {new Date(submission.submittedAt).toLocaleString()}
          {er?.executedAt ? ` • Executed at: ${new Date(er.executedAt).toLocaleString()}` : ''}
        </div>
      )}
    </Card>
  );
}
