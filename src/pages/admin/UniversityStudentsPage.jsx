import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { universityService } from '../../services/universityService';
import { lmsService } from '../../services/lmsService';
import { academicService } from '../../services/academicService';
import {
  GraduationCap,
  Search,
  Upload,
  UserPlus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  Ban,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  INACTIVE: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
  PENDING: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
};

const EMPTY_STUDENT_FORM = {
  name: '',
  email: '',
  password: '',
  studentId: '',
  departmentId: '',
  batchId: '',
  academicSessionId: '',
  status: 'ACTIVE',
};

function parseCsvText(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim());
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = values[i] || '';
    });
    return obj;
  });
}

export default function UniversityStudentsPage() {
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [batches, setBatches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [formData, setFormData] = useState(EMPTY_STUDENT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [detailStudent, setDetailStudent] = useState(null);

  // CSV Import State
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('name,email,studentId,departmentCode,batchCode\n');
  const [csvPreview, setCsvPreview] = useState(null);
  const [csvLoading, setCsvLoading] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const [deptRes, batchRes, sessRes] = await Promise.all([
        lmsService.getDepartments(),
        academicService.getBatches({ limit: 100 }),
        academicService.getSessions(),
      ]);
      setDepartments(deptRes.departments || deptRes.data?.departments || []);
      setBatches(batchRes.data?.batches || []);
      setSessions(sessRes.data?.sessions || []);
    } catch {
      // Non-fatal
    }
  }, []);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await universityService.getStudents({
        search: searchTerm.trim(),
        departmentId: departmentFilter,
        batchId: batchFilter,
        status: statusFilter,
        page,
        limit: 15,
      });
      setStudents(res.data?.students || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, departmentFilter, batchFilter, statusFilter, page]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const openCreateModal = () => {
    setEditingStudent(null);
    setFormData({
      ...EMPTY_STUDENT_FORM,
      departmentId: departments[0]?._id || '',
      batchId: batches[0]?._id || '',
      academicSessionId: sessions[0]?._id || '',
    });
    setShowModal(true);
  };

  const openEditModal = (st) => {
    setEditingStudent(st);
    setFormData({
      name: st.name || '',
      email: st.email || '',
      password: '',
      studentId: st.studentId || '',
      departmentId: st.departmentId?._id || '',
      batchId: st.batchId?._id || '',
      academicSessionId: st.academicSessionId?._id || '',
      status: st.status || 'ACTIVE',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      if (editingStudent) {
        await universityService.updateStudent(editingStudent._id, {
          name: formData.name,
          studentId: formData.studentId,
          departmentId: formData.departmentId || null,
          batchId: formData.batchId || null,
          academicSessionId: formData.academicSessionId || null,
          status: formData.status,
        });
        setSuccessMsg(`Student "${formData.name}" updated.`);
      } else {
        await universityService.createStudent(formData);
        setSuccessMsg(`Student "${formData.name}" enrolled.`);
      }
      setShowModal(false);
      await fetchStudents();
    } catch (err) {
      setError(err.message || 'Failed to save student');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (st) => {
    const nextStatus = st.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (!window.confirm(`Set student "${st.name}" status to ${nextStatus}?`)) return;
    try {
      await universityService.updateStudent(st._id, { status: nextStatus });
      setSuccessMsg(`Student "${st.name}" is now ${nextStatus}.`);
      await fetchStudents();
    } catch (err) {
      setError(err.message || 'Failed to update status');
    }
  };

  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please upload a valid .csv file');
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      setCsvText(String(evt.target?.result || ''));
      setCsvPreview(null);
    };
    reader.readAsText(file);
  };

  const handlePreviewCsv = async () => {
    const rows = parseCsvText(csvText);
    if (rows.length === 0) {
      setError('CSV must include a header row and at least one student row.');
      return;
    }
    setCsvLoading(true);
    setError('');
    try {
      const res = await universityService.importStudentsCsv(rows, true);
      setCsvPreview(res.data);
    } catch (err) {
      setError(err.message || 'CSV validation failed');
    } finally {
      setCsvLoading(false);
    }
  };

  const handleCommitCsv = async () => {
    const rows = parseCsvText(csvText);
    if (rows.length === 0) return;
    setCsvLoading(true);
    setError('');
    try {
      const res = await universityService.importStudentsCsv(rows, false);
      setCsvPreview(res.data);
      setSuccessMsg(
        `Imported ${res.data?.importedCount || 0} students with PENDING status (no invitation emails sent).`
      );
      await fetchStudents();
    } catch (err) {
      setError(err.message || 'CSV import failed');
    } finally {
      setCsvLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <GraduationCap className="h-6 w-6 text-primary" />
            <span>Student Roster & Enrollment Directory</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage university student accounts, batch assignments, academic sessions, and validated CSV imports.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={fetchStudents} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => {
              setCsvPreview(null);
              setShowCsvModal(true);
            }}
          >
            <Upload className="h-4 w-4" />
            <span>Import CSV</span>
          </Button>
          <Button size="sm" className="gap-2" onClick={openCreateModal}>
            <UserPlus className="h-4 w-4" />
            <span>Enroll Student</span>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by name, ID, email..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
          />
        </div>

        <select value={departmentFilter} onChange={(e) => { setDepartmentFilter(e.target.value); setPage(1); }} className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground">
          <option value="">All Departments</option>
          {departments.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.code})</option>)}
        </select>

        <select value={batchFilter} onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }} className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground">
          <option value="">All Batches</option>
          {batches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
        </select>

        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground">
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="PENDING">PENDING</option>
          <option value="INACTIVE">INACTIVE</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">Student</th>
                <th className="px-5 py-3 font-semibold">Student ID</th>
                <th className="px-5 py-3 font-semibold">Department & Batch</th>
                <th className="px-5 py-3 font-semibold">Courses</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">Loading students...</td></tr>
              ) : students.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">No students found.</td></tr>
              ) : (
                students.map((st) => (
                  <tr key={st._id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">{st.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{st.email}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-primary font-semibold">{st.studentId || '—'}</td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      <div>{st.departmentId?.name || st.department || 'Unassigned'}</div>
                      <div className="text-[11px] font-mono">{st.batchId ? `${st.batchId.name} (${st.batchId.code})` : 'No Batch'}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono">{(st.enrolledCourses || []).length} Enrolled</td>
                    <td className="px-5 py-3.5">
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${STATUS_BADGE[st.status] || STATUS_BADGE.ACTIVE}`}>
                        {st.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => setDetailStudent(st)}><Eye className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(st)}><Edit3 className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => handleToggleStatus(st)}>
                        {st.status === 'ACTIVE' ? <Ban className="h-3.5 w-3.5 text-rose-500" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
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
            <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} students)</span>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
              <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        )}
      </Card>

      {/* Add/Edit Student Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">{editingStudent ? 'Edit Student' : 'Enroll New Student'}</h2>
              <button onClick={() => setShowModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Full Name *</label>
                <input required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
              </div>
              {!editingStudent && (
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
                <label className="block font-medium mb-1">Student / Roll ID</label>
                <input value={formData.studentId} onChange={(e) => setFormData({ ...formData, studentId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Department</label>
                <select value={formData.departmentId} onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                  <option value="">Unassigned</option>
                  {departments.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.code})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Batch</label>
                <select value={formData.batchId} onChange={(e) => setFormData({ ...formData, batchId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                  <option value="">Unassigned</option>
                  {batches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Academic Session</label>
                <select value={formData.academicSessionId} onChange={(e) => setFormData({ ...formData, academicSessionId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                  <option value="">Unassigned</option>
                  {sessions.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowModal(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={submitting}>{submitting ? 'Saving...' : 'Save Student'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">Bulk Student CSV Import</h2>
              <button onClick={() => setShowCsvModal(false)}><X className="h-4 w-4" /></button>
            </div>

            <p className="text-muted-foreground">
              Required columns: <code className="font-mono text-foreground">name,email</code>. Optional:{' '}
              <code className="font-mono text-foreground">studentId,departmentCode,batchCode,sessionCode</code>. Imported accounts are created in <span className="font-mono font-semibold">PENDING</span> state (no invitation emails are sent).
            </p>

            <div>
              <input type="file" accept=".csv" onChange={handleCsvFileUpload} className="mb-2 block text-xs" />
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setCsvPreview(null);
                }}
                className="w-full p-3 rounded border border-border bg-background font-mono text-[11px]"
              />
            </div>

            {csvPreview && (
              <div className="space-y-3 border border-border rounded-lg p-3 bg-muted/20">
                <div className="font-semibold">
                  Summary: Total {csvPreview.summary?.total || 0} | Valid {csvPreview.summary?.valid || 0} | Invalid {csvPreview.summary?.invalid || 0}
                  {csvPreview.dryRun === false && ` | Imported ${csvPreview.summary?.imported || 0}`}
                </div>
                {csvPreview.invalidRows?.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-1 text-rose-500">
                    {csvPreview.invalidRows.map((ir) => (
                      <div key={ir.rowNumber}>
                        Row {ir.rowNumber} ({ir.email || ir.name || 'empty'}): {ir.errors.join(', ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCsvModal(false)}>Close</Button>
              <Button type="button" variant="outline" size="sm" onClick={handlePreviewCsv} disabled={csvLoading}>
                {csvLoading ? 'Validating...' : 'Validate & Preview'}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleCommitCsv}
                disabled={csvLoading || !csvPreview || (csvPreview.summary?.valid || 0) === 0 || csvPreview.dryRun === false}
              >
                Import {csvPreview?.summary?.valid || 0} Valid Students
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Details Modal */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">{detailStudent.name}</h2>
              <button onClick={() => setDetailStudent(null)}><X className="h-4 w-4" /></button>
            </div>
            <div><span className="text-muted-foreground">Email:</span> {detailStudent.email}</div>
            <div><span className="text-muted-foreground">Student ID:</span> {detailStudent.studentId || '—'}</div>
            <div><span className="text-muted-foreground">Department:</span> {detailStudent.departmentId?.name || detailStudent.department || 'Unassigned'}</div>
            <div><span className="text-muted-foreground">Batch:</span> {detailStudent.batchId?.name || 'Unassigned'}</div>
            <div><span className="text-muted-foreground">Academic Session:</span> {detailStudent.academicSessionId?.name || 'Unassigned'}</div>
            <div><span className="text-muted-foreground">Status:</span> {detailStudent.status}</div>
            <div>
              <span className="text-muted-foreground">Enrolled Courses:</span>{' '}
              {(detailStudent.enrolledCourses || []).map((c) => `${c.code} (${c.title})`).join(', ') || 'None'}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
