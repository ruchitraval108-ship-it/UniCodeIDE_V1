import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { superAdminService } from '../../services/superAdminService';
import { BarChart3, RefreshCw, AlertCircle, Download, Building2, Users, Terminal, FileCode2 } from 'lucide-react';

export default function SuperAdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.getAnalytics();
      setAnalytics(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load platform analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExportJson = () => {
    if (!analytics) return;
    const blob = new Blob([JSON.stringify(analytics, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unicodeide-platform-analytics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const t = analytics?.totals || {};
  const maxRoleCount = Math.max(1, ...(analytics?.usersByRole || []).map((r) => r.count || 0));

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <BarChart3 className="h-6 w-6 text-primary" />
            <span>Platform Telemetry & Global Analytics</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Live database aggregations across all universities, users, courses, exams, workspaces, and code executions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchAnalytics} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button size="sm" variant="outline" className="gap-2" onClick={handleExportJson} disabled={!analytics}>
            <Download className="h-4 w-4" />
            <span>Export JSON</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" /> Universities</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : t.universities ?? 0}</div>
          <div className="text-[11px] text-muted-foreground mt-1">{t.activeUniversities ?? 0} active</div>
        </Card>

        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> Total Users</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : t.users ?? 0}</div>
          <div className="text-[11px] text-muted-foreground mt-1">{t.teachers ?? 0} teachers · {t.students ?? 0} students</div>
        </Card>

        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Execution Jobs</div>
          <div className="text-2xl font-bold font-mono text-primary mt-1">{loading ? '—' : t.executions ?? 0}</div>
          <div className="text-[11px] text-muted-foreground mt-1">Recorded in ExecutionJob</div>
        </Card>

        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><FileCode2 className="h-3.5 w-3.5" /> Workspaces & Submissions</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : `${t.workspaces ?? 0} / ${t.submissions ?? 0}`}</div>
          <div className="text-[11px] text-muted-foreground mt-1">{t.assignments ?? 0} assignments · {t.exams ?? 0} exams</div>
        </Card>
      </div>

      <Card className="p-6 space-y-4">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider font-mono">
          Platform User Distribution by Role
        </h3>
        {(analytics?.usersByRole || []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No user records found.</p>
        ) : (
          <div className="space-y-3">
            {analytics.usersByRole.map((item) => (
              <div key={item.role} className="space-y-1 text-xs">
                <div className="flex justify-between font-medium">
                  <span className="text-foreground font-mono">{item.role}</span>
                  <span className="text-muted-foreground font-mono">{item.count} accounts</span>
                </div>
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${Math.round((item.count / maxRoleCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
