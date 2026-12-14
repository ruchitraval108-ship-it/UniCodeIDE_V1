import React, { useState, useEffect, useCallback } from 'react';
import { lmsService } from '../../services/lmsService';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import {
  GraduationCap,
  Search,
  BookOpen,
  RefreshCw,
  AlertCircle,
  Users,
} from 'lucide-react';

export default function TeacherStudentsPage() {
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [students, setStudents] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    setError('');
    try {
      const res = await lmsService.getTeacherCourses({ limit: 100 });
      const courseList = res.courses || res.data?.courses || [];
      setCourses(courseList);
      if (courseList.length > 0) {
        setSelectedCourseId((prev) => prev || courseList[0]._id);
      }
    } catch (err) {
      setError(err.message || 'Failed to load your assigned courses');
    } finally {
      setLoadingCourses(false);
    }
  }, []);

  const loadCourseStudents = useCallback(async (courseId) => {
    if (!courseId) {
      setStudents([]);
      return;
    }
    setLoadingStudents(true);
    setError('');
    try {
      const res = await lmsService.getCourseStudents(courseId);
      setStudents(res.students || res.data?.students || []);
    } catch (err) {
      setError(err.message || 'Failed to load enrolled students');
      setStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (selectedCourseId) {
      loadCourseStudents(selectedCourseId);
    }
  }, [selectedCourseId, loadCourseStudents]);

  const normalizedStudents = students.map((s) => {
    const info = s?.student && typeof s.student === 'object' ? s.student : s || {};
    const completedLessons = s?.completedLessons ?? s?.progress?.completedLessons ?? 0;
    const totalLessons = s?.totalLessons ?? s?.progress?.totalLessons ?? 0;
    const progressPercentage =
      s?.progressPercentage ??
      s?.progress?.percentage ??
      (totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0);

    return {
      key: s?.enrollmentId || info?._id || s?._id,
      name: info?.name || 'Unnamed Student',
      email: info?.email || '—',
      studentId: info?.studentId || '—',
      department: info?.department || '—',
      status: s?.status || 'ACTIVE',
      completedLessons,
      totalLessons,
      progressPercentage,
    };
  });

  const filtered = normalizedStudents.filter((s) => {
    const q = searchTerm.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  const activeCourse = courses.find((c) => c._id === selectedCourseId);

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <GraduationCap className="h-6 w-6 text-primary" />
            <span>Enrolled Students & Cohorts</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            View enrolled students and real-time lesson completion progress across your courses.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => loadCourseStudents(selectedCourseId)}
          disabled={loadingStudents || !selectedCourseId}
          className="gap-1.5 self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingStudents ? 'animate-spin' : ''}`} />
          <span>Refresh Cohort</span>
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search students by name, email, ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
          />
        </div>

        <select
          value={selectedCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
          disabled={loadingCourses || courses.length === 0}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground min-w-[240px]"
        >
          {courses.length === 0 ? (
            <option value="">No courses available</option>
          ) : (
            courses.map((c) => (
              <option key={c._id} value={c._id}>
                {c.code} — {c.title}
              </option>
            ))
          )}
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">Student</th>
                <th className="px-5 py-3 font-semibold">Student ID</th>
                <th className="px-5 py-3 font-semibold">Department</th>
                <th className="px-5 py-3 font-semibold">Course</th>
                <th className="px-5 py-3 font-semibold">Lesson Progress</th>
                <th className="px-5 py-3 font-semibold">Enrollment Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loadingCourses || loadingStudents ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">
                    Loading enrolled students...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <Users className="h-6 w-6 text-muted-foreground/60" />
                      <span>
                        {courses.length === 0
                          ? 'No courses assigned to you yet.'
                          : 'No enrolled students found for this course.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.key} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">{s.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{s.email}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-primary font-semibold">
                      {s.studentId}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {s.department}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <BookOpen className="h-3 w-3 text-primary" />
                        {activeCourse?.code || 'Course'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full"
                            style={{ width: `${s.progressPercentage}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {s.completedLessons}/{s.totalLessons} ({s.progressPercentage}%)
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-semibold">
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
