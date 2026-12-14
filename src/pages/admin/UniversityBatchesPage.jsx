import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { academicService } from '../../services/academicService';
import { lmsService } from '../../services/lmsService';
import {
  Calendar,
  Plus,
  Users,
  Layers,
  Clock,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Edit3,
  BookOpen,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function UniversityBatchesPage() {
  const [activeTab, setActiveTab] = useState('BATCHES');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [batches, setBatches] = useState([]);
  const [batchPagination, setBatchPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const [batchSearch, setBatchSearch] = useState('');
  const [batchDeptFilter, setBatchDeptFilter] = useState('');
  const [batchPage, setBatchPage] = useState(1);

  // Modal states
  const [modalType, setModalType] = useState(null); // 'BATCH' | 'SESSION' | 'SEMESTER' | 'SUBJECT'
  const [editingItem, setEditingItem] = useState(null);
  const [formState, setFormState] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const [cohortModal, setCohortModal] = useState(null); // { batch, students }

  const loadAllAcademicData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [deptRes, sessRes, semRes, subjRes, batchRes] = await Promise.all([
        lmsService.getDepartments(),
        academicService.getSessions(),
        academicService.getSemesters(),
        academicService.getSubjects(),
        academicService.getBatches({
          search: batchSearch.trim(),
          departmentId: batchDeptFilter,
          page: batchPage,
          limit: 9,
        }),
      ]);

      setDepartments(deptRes.departments || deptRes.data?.departments || []);
      setSessions(sessRes.data?.sessions || []);
      setSemesters(semRes.data?.semesters || []);
      setSubjects(subjRes.data?.subjects || []);
      setBatches(batchRes.data?.batches || []);
      setBatchPagination(batchRes.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load academic structure');
    } finally {
      setLoading(false);
    }
  }, [batchSearch, batchDeptFilter, batchPage]);

  useEffect(() => {
    loadAllAcademicData();
  }, [loadAllAcademicData]);

  const openModal = (type, item = null) => {
    setModalType(type);
    setEditingItem(item);
    setError('');
    if (type === 'BATCH') {
      setFormState(
        item
          ? {
              name: item.name,
              code: item.code,
              departmentId: item.departmentId?._id || '',
              academicSessionId: item.academicSessionId?._id || '',
              semesterId: item.semesterId?._id || '',
              status: item.status || 'ACTIVE',
            }
          : {
              name: '',
              code: '',
              departmentId: departments[0]?._id || '',
              academicSessionId: sessions[0]?._id || '',
              semesterId: '',
              status: 'ACTIVE',
            }
      );
    } else if (type === 'SESSION') {
      setFormState(
        item
          ? {
              name: item.name,
              code: item.code,
              startDate: item.startDate ? item.startDate.slice(0, 10) : '',
              endDate: item.endDate ? item.endDate.slice(0, 10) : '',
              status: item.status || 'UPCOMING',
              isActive: Boolean(item.isActive),
            }
          : { name: '', code: '', startDate: '', endDate: '', status: 'ACTIVE', isActive: true }
      );
    } else if (type === 'SEMESTER') {
      setFormState(
        item
          ? {
              academicSessionId: item.academicSessionId?._id || '',
              name: item.name,
              number: item.number,
              startDate: item.startDate ? item.startDate.slice(0, 10) : '',
              endDate: item.endDate ? item.endDate.slice(0, 10) : '',
              status: item.status || 'UPCOMING',
            }
          : {
              academicSessionId: sessions[0]?._id || '',
              name: '',
              number: 1,
              startDate: '',
              endDate: '',
              status: 'ACTIVE',
            }
      );
    } else if (type === 'SUBJECT') {
      setFormState(
        item
          ? {
              name: item.name,
              code: item.code,
              departmentId: item.departmentId?._id || '',
              semesterId: item.semesterId?._id || '',
              credits: item.credits ?? 3,
              description: item.description || '',
              status: item.status || 'ACTIVE',
            }
          : {
              name: '',
              code: '',
              departmentId: departments[0]?._id || '',
              semesterId: '',
              credits: 3,
              description: '',
              status: 'ACTIVE',
            }
      );
    }
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      if (modalType === 'BATCH') {
        if (editingItem) await academicService.updateBatch(editingItem._id, formState);
        else await academicService.createBatch(formState);
        setSuccessMsg(`Batch "${formState.name}" saved.`);
      } else if (modalType === 'SESSION') {
        if (editingItem) await academicService.updateSession(editingItem._id, formState);
        else await academicService.createSession(formState);
        setSuccessMsg(`Academic session "${formState.name}" saved.`);
      } else if (modalType === 'SEMESTER') {
        if (editingItem) await academicService.updateSemester(editingItem._id, formState);
        else await academicService.createSemester(formState);
        setSuccessMsg(`Semester "${formState.name}" saved.`);
      } else if (modalType === 'SUBJECT') {
        if (editingItem) await academicService.updateSubject(editingItem._id, formState);
        else await academicService.createSubject(formState);
        setSuccessMsg(`Subject "${formState.name}" saved.`);
      }
      setModalType(null);
      await loadAllAcademicData();
    } catch (err) {
      setError(err.message || 'Failed to save record');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBatchStatus = async (batch) => {
    const nextStatus = batch.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (!window.confirm(`Set batch "${batch.name}" to ${nextStatus}?`)) return;
    try {
      await academicService.updateBatch(batch._id, { status: nextStatus });
      setSuccessMsg(`Batch "${batch.name}" is now ${nextStatus}.`);
      await loadAllAcademicData();
    } catch (err) {
      setError(err.message || 'Failed to update batch status');
    }
  };

  const handleViewCohort = async (batch) => {
    try {
      const res = await academicService.getBatchStudents(batch._id);
      setCohortModal({ batch: res.data?.batch || batch, students: res.data?.students || [] });
    } catch (err) {
      setError(err.message || 'Failed to load batch students');
    }
  };

  const tabs = [
    { id: 'BATCHES', label: `Batches (${batchPagination.total})` },
    { id: 'SESSIONS', label: `Academic Sessions (${sessions.length})` },
    { id: 'SEMESTERS', label: `Semesters (${semesters.length})` },
    { id: 'SUBJECTS', label: `Subjects (${subjects.length})` },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Calendar className="h-6 w-6 text-primary" />
            <span>Academic Structure & Batches</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage academic sessions, semesters, subjects, and student batches for your university.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadAllAcademicData} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          {activeTab === 'BATCHES' && (
            <Button size="sm" className="gap-2" onClick={() => openModal('BATCH')}>
              <Plus className="h-4 w-4" />
              <span>Create Academic Batch</span>
            </Button>
          )}
          {activeTab === 'SESSIONS' && (
            <Button size="sm" className="gap-2" onClick={() => openModal('SESSION')}>
              <Plus className="h-4 w-4" />
              <span>New Academic Session</span>
            </Button>
          )}
          {activeTab === 'SEMESTERS' && (
            <Button size="sm" className="gap-2" onClick={() => openModal('SEMESTER')}>
              <Plus className="h-4 w-4" />
              <span>New Semester</span>
            </Button>
          )}
          {activeTab === 'SUBJECTS' && (
            <Button size="sm" className="gap-2" onClick={() => openModal('SUBJECT')}>
              <Plus className="h-4 w-4" />
              <span>Create Subject</span>
            </Button>
          )}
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/40 text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* BATCHES TAB */}
      {activeTab === 'BATCHES' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative max-w-sm w-full">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search batches by name or code..."
                value={batchSearch}
                onChange={(e) => {
                  setBatchSearch(e.target.value);
                  setBatchPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
              />
            </div>

            <select
              value={batchDeptFilter}
              onChange={(e) => {
                setBatchDeptFilter(e.target.value);
                setBatchPage(1);
              }}
              className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">Loading batches...</Card>
          ) : batches.length === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              No batches found. Ensure you have created a Department and an Academic Session first, then create a batch.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {batches.map((b) => (
                <Card key={b._id} className="p-6 space-y-4 border-border flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                        {b.code}
                      </span>
                      <button
                        onClick={() => handleToggleBatchStatus(b)}
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold cursor-pointer ${
                          b.status === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                        }`}
                      >
                        {b.status}
                      </button>
                    </div>

                    <h3 className="text-base font-bold text-foreground">{b.name}</h3>

                    <div className="space-y-2 text-xs text-muted-foreground pt-1">
                      <div className="flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-muted-foreground/70" />
                        <span>{b.departmentId?.name || '—'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground/70" />
                        <span>
                          {b.academicSessionId?.name || '—'}
                          {b.semesterId ? ` · ${b.semesterId.name}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-muted-foreground/70" />
                        <span className="font-mono font-semibold text-foreground">{b.studentCount || 0}</span> Students Registered
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                    <button
                      onClick={() => openModal('BATCH', b)}
                      className="text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleViewCohort(b)}
                      className="text-primary font-medium hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>View Cohort</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {batchPagination.totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button variant="outline" size="sm" disabled={batchPage <= 1} onClick={() => setBatchPage((p) => p - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span>
                Page {batchPagination.page} of {batchPagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={batchPage >= batchPagination.totalPages}
                onClick={() => setBatchPage((p) => p + 1)}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* SESSIONS TAB */}
      {activeTab === 'SESSIONS' && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase">
              <tr>
                <th className="px-5 py-3">Session</th>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Dates</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {sessions.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">No academic sessions created yet.</td></tr>
              ) : (
                sessions.map((s) => (
                  <tr key={s._id}>
                    <td className="px-5 py-3 font-semibold">{s.name} {s.isActive && <span className="ml-1 text-[10px] text-emerald-500 font-mono">(ACTIVE)</span>}</td>
                    <td className="px-5 py-3 font-mono">{s.code}</td>
                    <td className="px-5 py-3 font-mono text-muted-foreground">{new Date(s.startDate).toLocaleDateString()} – {new Date(s.endDate).toLocaleDateString()}</td>
                    <td className="px-5 py-3 font-mono">{s.status}</td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => openModal('SESSION', s)}><Edit3 className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {/* SEMESTERS TAB */}
      {activeTab === 'SEMESTERS' && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase">
              <tr>
                <th className="px-5 py-3">Semester</th>
                <th className="px-5 py-3">Number</th>
                <th className="px-5 py-3">Academic Session</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {semesters.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">No semesters created yet.</td></tr>
              ) : (
                semesters.map((sem) => (
                  <tr key={sem._id}>
                    <td className="px-5 py-3 font-semibold">{sem.name}</td>
                    <td className="px-5 py-3 font-mono">#{sem.number}</td>
                    <td className="px-5 py-3">{sem.academicSessionId?.name || '—'}</td>
                    <td className="px-5 py-3 font-mono">{sem.status}</td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => openModal('SEMESTER', sem)}><Edit3 className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {/* SUBJECTS TAB */}
      {activeTab === 'SUBJECTS' && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase">
              <tr>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Subject Name</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Semester</th>
                <th className="px-5 py-3">Credits</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {subjects.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">No subjects created yet.</td></tr>
              ) : (
                subjects.map((sub) => (
                  <tr key={sub._id}>
                    <td className="px-5 py-3 font-mono font-bold text-primary">{sub.code}</td>
                    <td className="px-5 py-3 font-semibold flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5 text-muted-foreground" />{sub.name}</td>
                    <td className="px-5 py-3">{sub.departmentId?.name || '—'}</td>
                    <td className="px-5 py-3">{sub.semesterId?.name || '—'}</td>
                    <td className="px-5 py-3 font-mono">{sub.credits}</td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => openModal('SUBJECT', sub)}><Edit3 className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {/* CREATE / EDIT MODAL */}
      {modalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {editingItem ? `Edit ${modalType}` : `Create ${modalType}`}
              </h2>
              <button onClick={() => setModalType(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-3 text-xs">
              {modalType === 'SESSION' && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Session Name *</label>
                    <input required value={formState.name || ''} onChange={(e) => setFormState({ ...formState, name: e.target.value })} placeholder="2026-2027" className="w-full px-3 py-2 rounded border border-border bg-background" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Session Code *</label>
                    <input required value={formState.code || ''} onChange={(e) => setFormState({ ...formState, code: e.target.value.toUpperCase() })} placeholder="AY-2026-27" className="w-full px-3 py-2 rounded border border-border bg-background font-mono" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Start Date *</label>
                      <input type="date" required value={formState.startDate || ''} onChange={(e) => setFormState({ ...formState, startDate: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">End Date *</label>
                      <input type="date" required value={formState.endDate || ''} onChange={(e) => setFormState({ ...formState, endDate: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Status</label>
                    <select value={formState.status || 'ACTIVE'} onChange={(e) => setFormState({ ...formState, status: e.target.value, isActive: e.target.value === 'ACTIVE' })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="UPCOMING">UPCOMING</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>
                </>
              )}

              {modalType === 'SEMESTER' && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Academic Session *</label>
                    <select required value={formState.academicSessionId || ''} onChange={(e) => setFormState({ ...formState, academicSessionId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="">Select Session...</option>
                      {sessions.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Semester Name *</label>
                      <input required value={formState.name || ''} onChange={(e) => setFormState({ ...formState, name: e.target.value })} placeholder="Fall Semester 1" className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Number *</label>
                      <input type="number" min={1} required value={formState.number || 1} onChange={(e) => setFormState({ ...formState, number: Number(e.target.value) })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Start Date *</label>
                      <input type="date" required value={formState.startDate || ''} onChange={(e) => setFormState({ ...formState, startDate: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">End Date *</label>
                      <input type="date" required value={formState.endDate || ''} onChange={(e) => setFormState({ ...formState, endDate: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Status</label>
                    <select value={formState.status || 'ACTIVE'} onChange={(e) => setFormState({ ...formState, status: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="UPCOMING">UPCOMING</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>
                </>
              )}

              {modalType === 'SUBJECT' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Subject Name *</label>
                      <input required value={formState.name || ''} onChange={(e) => setFormState({ ...formState, name: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Code *</label>
                      <input required value={formState.code || ''} onChange={(e) => setFormState({ ...formState, code: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded border border-border bg-background font-mono" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Department *</label>
                    <select required value={formState.departmentId || ''} onChange={(e) => setFormState({ ...formState, departmentId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="">Select Department...</option>
                      {departments.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.code})</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Semester</label>
                      <select value={formState.semesterId || ''} onChange={(e) => setFormState({ ...formState, semesterId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                        <option value="">Optional</option>
                        {semesters.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Credits</label>
                      <input type="number" min={0} value={formState.credits ?? 3} onChange={(e) => setFormState({ ...formState, credits: Number(e.target.value) })} className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                  </div>
                </>
              )}

              {modalType === 'BATCH' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Batch Name *</label>
                      <input required value={formState.name || ''} onChange={(e) => setFormState({ ...formState, name: e.target.value })} placeholder="Class of 2026" className="w-full px-3 py-2 rounded border border-border bg-background" />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Batch Code *</label>
                      <input required value={formState.code || ''} onChange={(e) => setFormState({ ...formState, code: e.target.value.toUpperCase() })} placeholder="BATCH-2026-CS" className="w-full px-3 py-2 rounded border border-border bg-background font-mono" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Department *</label>
                    <select required value={formState.departmentId || ''} onChange={(e) => setFormState({ ...formState, departmentId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="">Select Department...</option>
                      {departments.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Academic Session *</label>
                    <select required value={formState.academicSessionId || ''} onChange={(e) => setFormState({ ...formState, academicSessionId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="">Select Session...</option>
                      {sessions.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Semester</label>
                    <select value={formState.semesterId || ''} onChange={(e) => setFormState({ ...formState, semesterId: e.target.value })} className="w-full px-3 py-2 rounded border border-border bg-background">
                      <option value="">Optional</option>
                      {semesters.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                    </select>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setModalType(null)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={submitting}>{submitting ? 'Saving...' : 'Save'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* COHORT STUDENTS MODAL */}
      {cohortModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-lg p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {cohortModal.batch.name} ({cohortModal.batch.code}) — Students
              </h2>
              <button onClick={() => setCohortModal(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            {cohortModal.students.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No students assigned to this batch yet.</p>
            ) : (
              <div className="divide-y divide-border/60 text-xs">
                {cohortModal.students.map((st) => (
                  <div key={st._id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-foreground">{st.name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">{st.email}</div>
                    </div>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-muted/50">{st.studentId || st.status}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
