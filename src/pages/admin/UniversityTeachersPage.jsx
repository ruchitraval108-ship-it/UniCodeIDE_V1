import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { universityService } from '../../services/universityService';
import { lmsService } from '../../services/lmsService';
import { academicService } from '../../services/academicService';
import {
  Users,
  Search,
  UserPlus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  Ban,
  X,
  BookOpen,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  INACTIVE: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
  PENDING: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
};

const EMPTY_TEACHER_FORM = {
  name: '',
  email: '',
  password: '',
  departmentId: '',
  phone: '',
  assignedSubjectIds: [],
  status: 'ACTIVE',
};

export default function UniversityTeachersPage() {
  const [teachers, setTeachers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [formData, setFormData] = useState(EMPTY_TEACHER_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [detailTeacher, setDetailTeacher] = useState(null);

  const loadMetadata = useCallback(async () => {
    try {
      const [deptRes, subjRes] = await Promise.all([
        lmsService.getDepartments(),
        academicService.getSubjects(),
      ]);
      setDepartments(deptRes.departments || deptRes.data?.departments || []);
      setSubjects(subjRes.data?.subjects || []);
    } catch {
      // Non-fatal metadata load
    }
  }, []);

  const fetchTeachers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await universityService.getTeachers({
        search: searchTerm.trim(),
        departmentId: departmentFilter,
        status: statusFilter,
        page,
        limit: 15,
      });
      setTeachers(res.data?.teachers || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load university teachers');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, departmentFilter, statusFilter, page]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    fetchTeachers();
  }, [fetchTeachers]);

  const openCreateModal = () => {
    setEditingTeacher(null);
    setFormData({
      ...EMPTY_TEACHER_FORM,
      departmentId: departments[0]?._id || '',
    });
    setShowModal(true);
  };

  const openEditModal = (t) => {
    setEditingTeacher(t);
    setFormData({
      name: t.name || '',
      email: t.email || '',
      password: '',
      departmentId: t.departmentId?._id || '',
      phone: t.phone || '',
      assignedSubjectIds: (t.assignedSubjectIds || []).map((s) => s._id || s),
      status: t.status || 'ACTIVE',
    });
    setShowModal(true);
  };

  const handleSubjectToggle = (subjId) => {
    setFormData((prev) => {
      const exists = prev.assignedSubjectIds.includes(subjId);
      return {
        ...prev,
        assignedSubjectIds: exists
          ? prev.assignedSubjectIds.filter((id) => id !== subjId)
          : [...prev.assignedSubjectIds, subjId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      if (editingTeacher) {
        await universityService.updateTeacher(editingTeacher._id, {
          name: formData.name,
          departmentId: formData.departmentId || null,
          phone: formData.phone,
          assignedSubjectIds: formData.assignedSubjectIds,
          status: formData.status,
        });
        setSuccessMsg(`Teacher "${formData.name}" updated.`);
      } else {
        await universityService.createTeacher(formData);
        setSuccessMsg(`Teacher "${formData.name}" created.`);
      }
      setShowModal(false);
      await fetchTeachers();
    } catch (err) {
      setError(err.message || 'Failed to save teacher');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (t) => {
    const nextStatus = t.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (!window.confirm(`Set teacher "${t.name}" status to ${nextStatus}?`)) return;
    try {
      await universityService.updateTeacher(t._id, { status: nextStatus });
      setSuccessMsg(`Teacher "${t.name}" status updated to ${nextStatus}.`);
      await fetchTeachers();
    } catch (err) {
      setError(err.message || 'Failed to update teacher status');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Users className="h-6 w-6 text-primary" />
            <span>Faculty & Teachers Directory</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage instructors, department assignments, subject allocations, and account status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchTeachers} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button size="sm" className="gap-2" onClick={openCreateModal}>
            <UserPlus className="h-4 w-4" />
            <span>Add Faculty Member</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search faculty by name or email..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
          />
        </div>

        <select
          value={departmentFilter}
          onChange={(e) => {
            setDepartmentFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d._id} value={d._id}>{d.name} ({d.code})</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
          <option value="PENDING">PENDING</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">Instructor</th>
                <th className="px-5 py-3 font-semibold">Department</th>
                <th className="px-5 py-3 font-semibold">Assigned Courses & Subjects</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">Loading faculty roster...</td></tr>
              ) : teachers.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">No faculty members found.</td></tr>
              ) : (
                teachers.map((t) => (
                  <tr key={t._id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">{t.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{t.email}</div>
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {t.departmentId ? `${t.departmentId.name} (${t.departmentId.code})` : (t.department || 'Unassigned')}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {(t.assignedCourses || []).map((c) => (
                          <span key={c._id} className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
                            <BookOpen className="h-2.5 w-2.5" />
                            {c.code}
                          </span>
                        ))}
                        {(t.assignedSubjectIds || []).map((s) => (
                          <span key={s._id || s} className="text-[10px] font-mono px-2 py-0.5 rounded bg-muted/50 text-foreground border border-border">
                            {s.code || s}
                          </span>
                        ))}
                        {(t.assignedCourses || []).length === 0 && (t.assignedSubjectIds || []).length === 0 && (
                          <span className="text-muted-foreground">None assigned</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${STATUS_BADGE[t.status] || STATUS_BADGE.ACTIVE}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => setDetailTeacher(t)}><Eye className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(t)}><Edit3 className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => handleToggleStatus(t)}>
                        {t.status === 'ACTIVE' ? <Ban className="h-3.5 w-3.5 text-rose-500" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-border text-xs text-muted-foreground">
            <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} teachers)</span>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
              <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        )}
      </Card>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {editingTeacher ? `Edit Teacher (${editingTeacher.email})` : 'Add Faculty Member'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Full Name *</label>
                <input required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
              </div>

              {!editingTeacher && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Email *</label>
                    <input type="email" required value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Initial Password (min 8 chars) *</label>
                    <input type="password" required minLength={8} value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                  </div>
                </>
              )}

              <div>
                <label className="block font-medium mb-1">Department</label>
                <select value={formData.departmentId} onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                  <option value="">Unassigned</option>
                  {departments.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.code})</option>)}
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Phone</label>
                <input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
              </div>

              {subjects.length > 0 && (
                <div>
                  <label className="block font-medium mb-1">Assigned Subjects</label>
                  <div className="max-h-28 overflow-y-auto border border-border rounded p-2 space-y-1">
                    {subjects.map((s) => (
                      <label key={s._id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.assignedSubjectIds.includes(s._id)}
                          onChange={() => handleSubjectToggle(s._id)}
                        />
                        <span>{s.code} — {s.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowModal(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={submitting}>{submitting ? 'Saving...' : 'Save Teacher'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {detailTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">{detailTeacher.name}</h2>
              <button onClick={() => setDetailTeacher(null)} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <div><span className="text-muted-foreground">Email:</span> {detailTeacher.email}</div>
            <div><span className="text-muted-foreground">Department:</span> {detailTeacher.departmentId?.name || detailTeacher.department || 'Unassigned'}</div>
            <div><span className="text-muted-foreground">Phone:</span> {detailTeacher.phone || '—'}</div>
            <div><span className="text-muted-foreground">Status:</span> {detailTeacher.status}</div>
            <div>
              <span className="text-muted-foreground">Assigned Courses:</span>{' '}
              {(detailTeacher.assignedCourses || []).map((c) => `${c.code} (${c.title})`).join(', ') || 'None'}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
