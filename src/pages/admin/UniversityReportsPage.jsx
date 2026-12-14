import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { universityService } from '../../services/universityService';
import {
  BarChart3,
  Download,
  RefreshCw,
  AlertCircle,
  Users,
  GraduationCap,
  Layers,
  BookOpen,
  Calendar,
} from 'lucide-react';

export default function UniversityReportsPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await universityService.getReports();
      setReport(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load institutional reports');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Students', report.summary?.totalStudents ?? 0],
      ['Total Teachers', report.summary?.totalTeachers ?? 0],
      ['Total Departments', report.summary?.totalDepartments ?? 0],
      ['Total Courses', report.summary?.totalCourses ?? 0],
      ['Total Batches', report.summary?.totalBatches ?? 0],
      ['Active Academic Sessions', report.summary?.activeSessions ?? 0],
      [],
      ['Department', 'Code', 'Students'],
      ...(report.studentsByDepartment || []).map((d) => [d.name, d.code, d.studentCount]),
      [],
      ['Batch', 'Code', 'Students'],
      ...(report.studentsByBatch || []).map((b) => [b.name, b.code, b.studentCount]),
    ];

    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `university-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = report?.summary || {};
  const maxDeptCount = Math.max(1, ...(report?.studentsByDepartment || []).map((d) => d.studentCount || 0));
  const maxBatchCount = Math.max(1, ...(report?.studentsByBatch || []).map((b) => b.studentCount || 0));

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <BarChart3 className="h-6 w-6 text-primary" />
            <span>Institutional Reports & Analytics</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Live database aggregations across students, faculty, departments, batches, and courses for your university.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchReports} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button size="sm" className="gap-2" onClick={handleExportCsv} disabled={!report}>
            <Download className="h-4 w-4" />
            <span>Export CSV Report</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5" /> Students</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : summary.totalStudents ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> Teachers</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : summary.totalTeachers ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" /> Departments</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : summary.totalDepartments ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5" /> Courses</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : summary.totalCourses ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> Batches</div>
          <div className="text-2xl font-bold font-mono text-foreground mt-1">{loading ? '—' : summary.totalBatches ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" /> Active Sessions</div>
          <div className="text-2xl font-bold font-mono text-primary mt-1">{loading ? '—' : summary.activeSessions ?? 0}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider font-mono">
            Student Distribution by Department
          </h3>
          {(report?.studentsByDepartment || []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No student department records found yet.</p>
          ) : (
            <div className="space-y-3">
              {report.studentsByDepartment.map((item) => (
                <div key={item.name} className="space-y-1 text-xs">
                  <div className="flex justify-between font-medium">
                    <span className="text-foreground">{item.name} ({item.code})</span>
                    <span className="text-muted-foreground font-mono">{item.studentCount} students</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${Math.round((item.studentCount / maxDeptCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider font-mono">
            Student Distribution by Batch
          </h3>
          {(report?.studentsByBatch || []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No student batch assignments found yet.</p>
          ) : (
            <div className="space-y-3">
              {report.studentsByBatch.map((item) => (
                <div key={item.name} className="space-y-1 text-xs">
                  <div className="flex justify-between font-medium">
                    <span className="text-foreground">{item.name} ({item.code})</span>
                    <span className="text-muted-foreground font-mono">{item.studentCount} students</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.round((item.studentCount / maxBatchCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
