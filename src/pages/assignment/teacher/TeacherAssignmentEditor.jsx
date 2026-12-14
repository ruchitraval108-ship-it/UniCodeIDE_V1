import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { assignmentService } from '../../../services/assignmentService';
import { lmsService } from '../../../services/lmsService';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import {
  ArrowLeft,
  Save,
  Send,
  Eye,
  Edit3,
  Plus,
  Trash2,
  Code2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  X,
  FileCode2,
  FileText,
  ShieldAlert,
  Upload,
  Paperclip,
} from 'lucide-react';

const formatAttachmentSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const LANGUAGES = [
  { value: 'PYTHON', label: 'Python 3.11' },
  { value: 'JAVASCRIPT', label: 'JavaScript (Node 20)' },
  { value: 'TYPESCRIPT', label: 'TypeScript (5.x)' },
  { value: 'JAVA', label: 'Java 17 (Temurin)' },
  { value: 'C', label: 'C (GCC 14)' },
  { value: 'CPP', label: 'C++ (GCC 14)' },
  { value: 'CSHARP', label: 'C# (.NET 8.0)' },
  { value: 'GO', label: 'Go 1.22' },
  { value: 'RUST', label: 'Rust 1.77' },
  { value: 'SQL', label: 'SQL (SQLite 3 / ANSI)' },
  { value: 'PHP', label: 'PHP (8.2 CLI)' },
  { value: 'RUBY', label: 'Ruby (3.2)' },
  { value: 'KOTLIN', label: 'Kotlin (JVM)' },
  { value: 'SWIFT', label: 'Swift (5.9 Linux)' },
  { value: 'DART', label: 'Dart (3.x SDK)' },
  { value: 'R', label: 'R (GNU Rscript)' },
  { value: 'BASH', label: 'Bash / Shell (5.2)' },
  { value: 'SCALA', label: 'Scala (3.x CLI)' },
  { value: 'LUA', label: 'Lua (5.4)' },
  { value: 'PERL', label: 'Perl (5.38)' },
];

export default function TeacherAssignmentEditor() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(assignmentId);

  const [courses, setCourses] = useState([]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);
  const [previewInstructions, setPreviewInstructions] = useState(false);

  // Assignment attachments state
  const [attachments, setAttachments] = useState([]);
  const [isAttachmentModalOpen, setIsAttachmentModalOpen] = useState(false);
  const [editingAttachmentId, setEditingAttachmentId] = useState(null);
  const [selectedAttachmentFile, setSelectedAttachmentFile] = useState(null);
  const [attachmentForm, setAttachmentForm] = useState({
    title: '',
    description: '',
    status: 'PUBLISHED',
  });
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentProgress, setAttachmentProgress] = useState(0);
  const [attachmentError, setAttachmentError] = useState(null);

  // Form State
  const [form, setForm] = useState({
    title: '',
    courseId: '',
    moduleId: '',
    description: '',
    instructions: '',
    type: 'CODING',
    programmingLanguage: 'PYTHON',
    difficulty: 'MEDIUM',
    totalMarks: 100,
    passingMarks: 40,
    dueDate: '',
    allowLateSubmission: false,
    latePenaltyPercent: 10,
    starterCode: '',
    maxAttempts: 3,
    testCases: [],
    exercises: [],
    completionRule: 'ALL_PASSED',
  });

  const showNotification = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  };

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const cRes = await lmsService.getCourses({ myCourses: 'true' });
        const courseList = cRes.courses || [];
        setCourses(courseList);

        if (isEditing) {
          const asgRes = await assignmentService.getAssignment(assignmentId);
          if (asgRes.success) {
            const a = asgRes.assignment;
            const dueFormatted = a.dueDate
              ? new Date(a.dueDate).toISOString().slice(0, 16)
              : '';

            setForm({
              title: a.title || '',
              courseId: a.courseId?._id || a.courseId || '',
              moduleId: a.moduleId?._id || a.moduleId || '',
              description: a.description || '',
              instructions: a.instructions || '',
              type: a.type || 'CODING',
              programmingLanguage: a.programmingLanguage || 'PYTHON',
              difficulty: a.difficulty || 'MEDIUM',
              totalMarks: a.totalMarks || 100,
              passingMarks: a.passingMarks || 40,
              dueDate: dueFormatted,
              allowLateSubmission: a.allowLateSubmission || false,
              latePenaltyPercent: a.latePenaltyPercent || 0,
              starterCode: a.starterCode || '',
              maxAttempts: a.maxAttempts || 3,
              testCases: a.testCases || [],
              exercises: a.exercises || [],
              completionRule: a.completionRule || 'ALL_PASSED',
            });
            setAttachments(a.resources || []);

            // Fetch modules for this course
            if (a.courseId?._id || a.courseId) {
              const currRes = await lmsService.getCourseCurriculum(a.courseId?._id || a.courseId);
              if (currRes.success) setModules(currRes.curriculum || []);
            }
          }
        } else if (courseList.length > 0) {
          const defaultCourse = courseList[0]._id;
          // Set due date 7 days from now as default
          const defaultDue = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
            .toISOString()
            .slice(0, 16);

          setForm((prev) => ({
            ...prev,
            courseId: defaultCourse,
            dueDate: defaultDue,
            starterCode: '# Write your solution below\n\ndef solution():\n    pass\n',
          }));

          const currRes = await lmsService.getCourseCurriculum(defaultCourse);
          if (currRes.success) setModules(currRes.curriculum || []);
        }
      } catch (err) {
        showNotification(err.message || 'Failed to initialize editor', 'error');
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [assignmentId, isEditing]);

  const handleCourseChange = async (e) => {
    const cId = e.target.value;
    setForm((prev) => ({ ...prev, courseId: cId, moduleId: '' }));
    if (cId) {
      try {
        const currRes = await lmsService.getCourseCurriculum(cId);
        if (currRes.success) setModules(currRes.curriculum || []);
      } catch {
        setModules([]);
      }
    } else {
      setModules([]);
    }
  };

  const handleAddTestCase = () => {
    setForm((prev) => ({
      ...prev,
      testCases: [
        ...prev.testCases,
        {
          name: `Test Case ${prev.testCases.length + 1}`,
          input: '',
          expectedOutput: '',
          points: 10,
          isHidden: false,
        },
      ],
    }));
  };

  const handleRemoveTestCase = (index) => {
    setForm((prev) => ({
      ...prev,
      testCases: prev.testCases.filter((_, idx) => idx !== index),
    }));
  };

  const handleTestCaseChange = (index, field, value) => {
    setForm((prev) => {
      const updated = [...prev.testCases];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, testCases: updated };
    });
  };

  const handleAddExercise = () => {
    setForm((prev) => ({
      ...prev,
      exercises: [
        ...(prev.exercises || []),
        {
          title: `Exercise ${(prev.exercises || []).length + 1}`,
          description: '',
          instructions: '',
          programmingLanguage: prev.programmingLanguage || 'PYTHON',
          starterCode: '',
          marks: 10,
          order: (prev.exercises || []).length + 1,
          isRequired: true,
          testCases: [],
        },
      ],
    }));
  };

  const handleUpdateExercise = (index, field, value) => {
    setForm((prev) => {
      const next = [...(prev.exercises || [])];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, exercises: next };
    });
  };

  const handleMoveExercise = (index, direction) => {
    setForm((prev) => {
      const next = [...(prev.exercises || [])];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return {
        ...prev,
        exercises: next.map((ex, idx) => ({ ...ex, order: idx + 1 })),
      };
    });
  };

  const handleRemoveExercise = (index) => {
    setForm((prev) => ({
      ...prev,
      exercises: (prev.exercises || [])
        .filter((_, idx) => idx !== index)
        .map((ex, idx) => ({ ...ex, order: idx + 1 })),
    }));
  };

  const handleAddExerciseTestCase = (exIdx) => {
    setForm((prev) => {
      const next = [...(prev.exercises || [])];
      const tcs = next[exIdx].testCases || [];
      next[exIdx] = {
        ...next[exIdx],
        testCases: [
          ...tcs,
          { name: `Test ${tcs.length + 1}`, input: '', expectedOutput: '', points: 10, isHidden: false },
        ],
      };
      return { ...prev, exercises: next };
    });
  };

  const handleUpdateExerciseTestCase = (exIdx, tcIdx, field, value) => {
    setForm((prev) => {
      const next = [...(prev.exercises || [])];
      const tcs = [...(next[exIdx].testCases || [])];
      tcs[tcIdx] = { ...tcs[tcIdx], [field]: value };
      next[exIdx] = { ...next[exIdx], testCases: tcs };
      return { ...prev, exercises: next };
    });
  };

  const handleRemoveExerciseTestCase = (exIdx, tcIdx) => {
    setForm((prev) => {
      const next = [...(prev.exercises || [])];
      next[exIdx] = {
        ...next[exIdx],
        testCases: (next[exIdx].testCases || []).filter((_, i) => i !== tcIdx),
      };
      return { ...prev, exercises: next };
    });
  };

  const handleSubmit = async (targetStatus) => {
    if (!form.title.trim()) {
      showNotification('Assignment title is required', 'error');
      return;
    }
    if (!form.courseId) {
      showNotification('Please associate a course', 'error');
      return;
    }
    if (!form.dueDate) {
      showNotification('A valid due date is required', 'error');
      return;
    }
    if (form.passingMarks > form.totalMarks) {
      showNotification('Passing marks cannot exceed total marks', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        ...form,
        status: targetStatus,
        totalMarks: Number(form.totalMarks),
        passingMarks: Number(form.passingMarks),
        maxAttempts: Number(form.maxAttempts),
        latePenaltyPercent: Number(form.latePenaltyPercent),
        moduleId: form.moduleId || null,
      };

      if (isEditing) {
        await assignmentService.updateAssignment(assignmentId, payload);
        showNotification('Assignment updated successfully');
      } else {
        await assignmentService.createAssignment(payload);
        showNotification('Assignment created successfully');
      }

      navigate('/app/teacher/assignments');
    } catch (err) {
      showNotification(err.message || 'Failed to save assignment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAttachmentModal = () => {
    setEditingAttachmentId(null);
    setSelectedAttachmentFile(null);
    setAttachmentForm({ title: '', description: '', status: 'PUBLISHED' });
    setUploadingAttachment(false);
    setAttachmentProgress(0);
    setAttachmentError(null);
  };

  const handleOpenNewAttachment = () => {
    resetAttachmentModal();
    setIsAttachmentModalOpen(true);
  };

  const handleOpenEditAttachment = (att) => {
    resetAttachmentModal();
    setEditingAttachmentId(att._id);
    setAttachmentForm({
      title: att.title || '',
      description: att.description || '',
      status: att.status || 'PUBLISHED',
    });
    setIsAttachmentModalOpen(true);
  };

  const uploadLargeAttachmentViaPresign = async (file) => {
    const presignRes = await assignmentService.presignAssignmentResourceUpload(assignmentId, {
      originalName: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileSize: file.size,
    });

    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', presignRes.uploadUrl);
      if (file.type) xhr.setRequestHeader('Content-Type', file.type);
      if (xhr.upload) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            setAttachmentProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Direct upload failed with status ${xhr.status}`));
      };
      xhr.onerror = () => reject(new Error('Network error during direct upload'));
      xhr.send(file);
    });

    return assignmentService.confirmAssignmentResourceUpload(assignmentId, {
      storageKey: presignRes.key,
      originalName: file.name,
      mimeType: file.type || 'application/octet-stream',
      title: attachmentForm.title.trim(),
      description: attachmentForm.description.trim(),
      status: attachmentForm.status,
    });
  };

  const handleSaveAttachment = async (e) => {
    e.preventDefault();
    if (!attachmentForm.title.trim()) return;
    setAttachmentError(null);

    try {
      setUploadingAttachment(true);
      if (selectedAttachmentFile) {
        setAttachmentProgress(0);
        const usePresign = selectedAttachmentFile.size > 15 * 1024 * 1024;
        const res = usePresign
          ? await uploadLargeAttachmentViaPresign(selectedAttachmentFile)
          : await assignmentService.uploadAssignmentResource(assignmentId, {
              file: selectedAttachmentFile,
              title: attachmentForm.title.trim(),
              description: attachmentForm.description.trim(),
              status: attachmentForm.status,
              resourceId: editingAttachmentId || undefined,
              onProgress: (pct) => setAttachmentProgress(pct),
            });
        if (res?.assignment?.resources) {
          setAttachments(res.assignment.resources);
        }
        showNotification(`Uploaded "${selectedAttachmentFile.name}"`);
      } else if (editingAttachmentId) {
        const res = await assignmentService.updateAssignmentResource(
          assignmentId,
          editingAttachmentId,
          {
            title: attachmentForm.title.trim(),
            description: attachmentForm.description.trim(),
            status: attachmentForm.status,
          }
        );
        if (res?.assignment?.resources) {
          setAttachments(res.assignment.resources);
        }
        showNotification('Attachment details updated');
      } else {
        setAttachmentError('Please select a file to upload.');
        return;
      }

      setIsAttachmentModalOpen(false);
      resetAttachmentModal();
    } catch (err) {
      setAttachmentError(err.message || 'Failed to save attachment');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleDeleteAttachment = async (att) => {
    if (!window.confirm(`Delete attachment "${att.title}"? This will remove the file from storage.`)) {
      return;
    }
    try {
      const res = await assignmentService.deleteAssignmentResource(assignmentId, att._id);
      if (res?.assignment?.resources) {
        setAttachments(res.assignment.resources);
      } else {
        setAttachments((prev) => prev.filter((item) => item._id !== att._id));
      }
      showNotification('Attachment deleted');
    } catch (err) {
      showNotification(err.message || 'Failed to delete attachment', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse p-6">
        <div className="h-6 w-36 bg-muted rounded" />
        <div className="h-44 bg-card rounded-xl border border-border" />
        <div className="h-80 bg-card rounded-xl border border-border" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`p-4 rounded-lg flex items-center justify-between border ${
            notification.type === 'error'
              ? 'bg-destructive/10 border-destructive/30 text-destructive'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            {notification.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{notification.msg}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/app/teacher/assignments"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Assignments</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileCode2 className="w-6 h-6 text-primary" />
            {isEditing ? 'Edit Assignment' : 'Create New Assignment'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={() => handleSubmit('DRAFT')}
            className="gap-1.5 text-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save as Draft</span>
          </Button>

          <Button
            size="sm"
            disabled={submitting}
            onClick={() => handleSubmit('PUBLISHED')}
            className="gap-1.5 text-xs shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Publishing...' : 'Publish to Students'}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-6">
        {/* Section 1: Basic Information */}
        <Card className="p-6 space-y-4">
          <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted-foreground">
            1. Basic Information
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Assignment Title *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Assignment 03: Binary Tree In-Order Traversal"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Course *
              </label>
              <select
                required
                value={form.courseId}
                onChange={handleCourseChange}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary"
              >
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.code} - {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Associated Module (Optional)
              </label>
              <select
                value={form.moduleId}
                onChange={(e) => setForm({ ...form, moduleId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary"
              >
                <option value="">Course Level (No specific module)</option>
                {modules.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Brief Overview / Summary
            </label>
            <textarea
              rows={2}
              placeholder="A short 1-2 sentence description shown in course listings..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
            />
          </div>
        </Card>

        {/* Section 2: Programming Configuration */}
        <Card className="p-6 space-y-4">
          <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted-foreground">
            2. Programming Configuration
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Programming Language *
              </label>
              <select
                value={form.programmingLanguage}
                onChange={(e) => setForm({ ...form, programmingLanguage: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Difficulty Level
              </label>
              <select
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary"
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">
                Starter Code Template
              </label>
              <span className="text-[11px] text-muted-foreground font-mono">
                Pre-populated in student workspace
              </span>
            </div>
            <textarea
              rows={8}
              value={form.starterCode}
              onChange={(e) => setForm({ ...form, starterCode: e.target.value })}
              placeholder="# Provide function signature and boilerplate code..."
              className="w-full p-3 font-mono text-xs rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary leading-relaxed"
            />
          </div>
        </Card>

        {/* Section 3: Detailed Problem Instructions */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              3. Instructions & Problem Statement (Markdown)
            </h3>
            <button
              type="button"
              onClick={() => setPreviewInstructions(!previewInstructions)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                previewInstructions
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background hover:bg-muted border-border text-foreground'
              }`}
            >
              {previewInstructions ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{previewInstructions ? 'Edit Markdown' : 'Preview Format'}</span>
            </button>
          </div>

          {previewInstructions ? (
            <div className="p-5 rounded-lg border border-border bg-background/50 prose prose-neutral dark:prose-invert max-w-none text-xs leading-relaxed min-h-[220px]">
              <div className="whitespace-pre-wrap">{form.instructions || 'No instructions written yet.'}</div>
            </div>
          ) : (
            <textarea
              rows={10}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder="### Objective&#10;Describe problem requirements, mathematical constraints, and input/output examples..."
              className="w-full p-4 font-mono text-xs rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary leading-relaxed"
            />
          )}
        </Card>

        {/* Section 4: Evaluation, Deadlines & Policy */}
        <Card className="p-6 space-y-4">
          <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted-foreground">
            4. Evaluation & Submission Policies
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Total Marks *
              </label>
              <input
                type="number"
                min="1"
                required
                value={form.totalMarks}
                onChange={(e) => setForm({ ...form, totalMarks: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Passing Marks *
              </label>
              <input
                type="number"
                min="0"
                required
                value={form.passingMarks}
                onChange={(e) => setForm({ ...form, passingMarks: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Max Allowed Attempts *
              </label>
              <input
                type="number"
                min="1"
                max="10"
                required
                value={form.maxAttempts}
                onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Submission Deadline *
              </label>
              <input
                type="datetime-local"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary font-mono"
              />
            </div>

            <div className="space-y-3 pt-6">
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowLateSubmission}
                  onChange={(e) => setForm({ ...form, allowLateSubmission: e.target.checked })}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Allow Late Submissions</span>
              </label>

              {form.allowLateSubmission && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Late Penalty:</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.latePenaltyPercent}
                    onChange={(e) => setForm({ ...form, latePenaltyPercent: e.target.value })}
                    className="w-20 px-2 py-1 text-xs rounded border border-border bg-background text-foreground font-mono"
                  />
                  <span>% deduction</span>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Section 5: Test Case Architecture Foundation */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted-foreground">
                5. Test Cases Foundation
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Saved for automated evaluation when Docker container sandbox is enabled.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddTestCase}
              className="text-xs gap-1 h-7"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Test Case</span>
            </Button>
          </div>

          <div className="space-y-3">
            {form.testCases.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-border rounded-lg bg-background text-xs text-muted-foreground">
                No test cases defined yet. Click "Add Test Case" to establish inputs and expected outputs.
              </div>
            ) : (
              form.testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg border border-border bg-muted/20 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <input
                      type="text"
                      value={tc.name}
                      onChange={(e) => handleTestCaseChange(idx, 'name', e.target.value)}
                      placeholder="Test Case Name"
                      className="text-xs font-bold bg-transparent border-0 border-b border-border/60 text-foreground focus:outline-hidden focus:border-primary w-48"
                    />

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tc.isHidden}
                          onChange={(e) => handleTestCaseChange(idx, 'isHidden', e.target.checked)}
                          className="rounded border-border text-primary"
                        />
                        <span>Hidden Test</span>
                      </label>

                      <div className="flex items-center gap-1 text-xs font-mono text-muted-foreground">
                        <span>Pts:</span>
                        <input
                          type="number"
                          min="0"
                          value={tc.points}
                          onChange={(e) => handleTestCaseChange(idx, 'points', Number(e.target.value))}
                          className="w-14 px-1.5 py-0.5 text-xs rounded border border-border bg-background text-foreground"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveTestCase(idx)}
                        className="text-muted-foreground hover:text-destructive cursor-pointer p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <span className="font-mono text-[10px] text-muted-foreground uppercase">
                        Input
                      </span>
                      <textarea
                        rows={2}
                        value={tc.input}
                        onChange={(e) => handleTestCaseChange(idx, 'input', e.target.value)}
                        placeholder="e.g. [1, 2, 3]"
                        className="w-full p-2 font-mono text-xs rounded border border-border bg-background text-foreground resize-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="font-mono text-[10px] text-muted-foreground uppercase">
                        Expected Output *
                      </span>
                      <textarea
                        rows={2}
                        value={tc.expectedOutput}
                        onChange={(e) => handleTestCaseChange(idx, 'expectedOutput', e.target.value)}
                        placeholder="e.g. 6"
                        className="w-full p-2 font-mono text-xs rounded border border-border bg-background text-foreground resize-none"
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Multi-Exercise Coding Lab Builder (Optional for CODING type) */}
        {form.type === 'CODING' && (
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Multi-Exercise Coding Lab Configuration
                </h3>
                <p className="text-xs text-muted-foreground">
                  Add multiple ordered exercises for a Coding Lab, or leave empty for a standalone coding assignment.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={form.completionRule}
                  onChange={(e) => setForm({ ...form, completionRule: e.target.value })}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground"
                >
                  <option value="ALL_PASSED">Completion Rule: ALL_PASSED</option>
                  <option value="ALL_SUBMITTED">Completion Rule: ALL_SUBMITTED</option>
                </select>
                <Button type="button" size="sm" variant="outline" onClick={handleAddExercise}>
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  <span>Add Exercise</span>
                </Button>
              </div>
            </div>

            {form.exercises?.length > 0 ? (
              <div className="space-y-4">
                {form.exercises.map((ex, exIdx) => (
                  <div key={ex._id || exIdx} className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-primary">
                        Exercise #{exIdx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMoveExercise(exIdx, -1)}
                          disabled={exIdx === 0}
                          className="px-2 py-0.5 text-[11px] rounded border border-border hover:bg-muted disabled:opacity-40"
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveExercise(exIdx, 1)}
                          disabled={exIdx === form.exercises.length - 1}
                          className="px-2 py-0.5 text-[11px] rounded border border-border hover:bg-muted disabled:opacity-40"
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveExercise(exIdx)}
                          className="p-1 text-destructive hover:bg-destructive/10 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={ex.title}
                        onChange={(e) => handleUpdateExercise(exIdx, 'title', e.target.value)}
                        placeholder="Exercise Title"
                        className="px-3 py-1.5 text-xs rounded border border-border bg-background text-foreground"
                      />
                      <select
                        value={ex.programmingLanguage}
                        onChange={(e) =>
                          handleUpdateExercise(exIdx, 'programmingLanguage', e.target.value)
                        }
                        className="px-3 py-1.5 text-xs rounded border border-border bg-background text-foreground"
                      >
                        {LANGUAGES.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          value={ex.marks}
                          onChange={(e) =>
                            handleUpdateExercise(exIdx, 'marks', Number(e.target.value) || 10)
                          }
                          className="w-24 px-3 py-1.5 text-xs rounded border border-border bg-background text-foreground"
                        />
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={ex.isRequired !== false}
                            onChange={(e) =>
                              handleUpdateExercise(exIdx, 'isRequired', e.target.checked)
                            }
                          />
                          <span>Required</span>
                        </label>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={ex.instructions || ex.description || ''}
                      onChange={(e) => handleUpdateExercise(exIdx, 'instructions', e.target.value)}
                      placeholder="Exercise instructions..."
                      className="w-full p-2 text-xs rounded border border-border bg-background text-foreground"
                    />

                    <textarea
                      rows={3}
                      value={ex.starterCode || ''}
                      onChange={(e) => handleUpdateExercise(exIdx, 'starterCode', e.target.value)}
                      placeholder="Exercise starter code..."
                      className="w-full p-2 font-mono text-xs rounded border border-border bg-background text-foreground"
                    />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono text-muted-foreground">
                          Exercise Test Cases ({ex.testCases?.length || 0})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddExerciseTestCase(exIdx)}
                          className="px-2 py-1 text-[11px] rounded border border-border hover:bg-muted"
                        >
                          + Add Test Case
                        </button>
                      </div>
                      {(ex.testCases || []).map((tc, tcIdx) => (
                        <div key={tcIdx} className="p-2.5 rounded border border-border bg-background space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={tc.name}
                              onChange={(e) =>
                                handleUpdateExerciseTestCase(exIdx, tcIdx, 'name', e.target.value)
                              }
                              className="flex-1 px-2 py-1 text-xs rounded border border-border bg-background"
                            />
                            <label className="flex items-center gap-1 text-[11px]">
                              <input
                                type="checkbox"
                                checked={tc.isHidden}
                                onChange={(e) =>
                                  handleUpdateExerciseTestCase(
                                    exIdx,
                                    tcIdx,
                                    'isHidden',
                                    e.target.checked
                                  )
                                }
                              />
                              <span>Hidden</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleRemoveExerciseTestCase(exIdx, tcIdx)}
                              className="text-destructive text-xs px-1"
                            >
                              Remove
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={tc.input}
                              onChange={(e) =>
                                handleUpdateExerciseTestCase(exIdx, tcIdx, 'input', e.target.value)
                              }
                              placeholder="stdin"
                              className="px-2 py-1 font-mono text-xs rounded border border-border bg-background"
                            />
                            <input
                              type="text"
                              value={tc.expectedOutput}
                              onChange={(e) =>
                                handleUpdateExerciseTestCase(
                                  exIdx,
                                  tcIdx,
                                  'expectedOutput',
                                  e.target.value
                                )
                              }
                              placeholder="expected stdout"
                              className="px-2 py-1 font-mono text-xs rounded border border-border bg-background"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">
                No sub-exercises added. This activity will behave as a single-exercise coding assignment.
              </p>
            )}
          </Card>
        )}

        {/* Assignment Reference Attachments */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider font-mono text-muted-foreground flex items-center gap-2">
              <Paperclip className="w-4 h-4 text-primary" />
              <span>Assignment Attachments ({attachments.length})</span>
            </h2>
            {isEditing && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenNewAttachment}
                className="text-xs h-7 px-2.5 gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Attachment</span>
              </Button>
            )}
          </div>

          {!isEditing ? (
            <p className="text-xs text-muted-foreground italic">
              Save this assignment as a draft first to upload PDF specs, starter code files, or lecture videos.
            </p>
          ) : attachments.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">
              No attachments uploaded yet. Upload reference PDFs, datasets, starter files, or videos for students.
            </p>
          ) : (
            <div className="space-y-2">
              {attachments.map((att) => (
                <div
                  key={att._id}
                  className="p-3 rounded-lg border border-border bg-muted/20 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground truncate">{att.title}</span>
                      <span className="text-[10px] font-mono text-muted-foreground uppercase">
                        ({att.type || 'FILE'})
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          att.status === 'DRAFT'
                            ? 'bg-amber-500/10 text-amber-500'
                            : 'bg-emerald-500/10 text-emerald-500'
                        }`}
                      >
                        {att.status || 'PUBLISHED'}
                      </span>
                    </div>
                    {att.description && (
                      <p className="text-[11px] text-muted-foreground truncate">{att.description}</p>
                    )}
                    {att.originalName && (
                      <p className="text-[11px] font-mono text-muted-foreground truncate">
                        {att.originalName}
                        {att.fileSize ? ` (${formatAttachmentSize(att.fileSize)})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditAttachment(att)}
                      className="text-muted-foreground hover:text-primary cursor-pointer p-1"
                      title="Edit Attachment"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAttachment(att)}
                      className="text-muted-foreground hover:text-destructive cursor-pointer p-1"
                      title="Delete Attachment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Bottom Save / Publish Bar */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => handleSubmit('DRAFT')}
          >
            Save as Draft
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('PUBLISHED')}
            className="shadow-xs"
          >
            {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish Assignment'}
          </Button>
        </div>
      </div>

      {/* Upload / Edit Attachment Modal */}
      {isAttachmentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-card border border-border rounded-xl shadow-xl overflow-hidden animate-fade-up">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="font-semibold text-foreground text-base">
                {editingAttachmentId ? 'Edit Assignment Attachment' : 'Upload Assignment Attachment'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAttachmentModalOpen(false);
                  resetAttachmentModal();
                }}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAttachment} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono">
                  Attachment Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Lab Specification PDF"
                  value={attachmentForm.title}
                  onChange={(e) => setAttachmentForm({ ...attachmentForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Short instructions or notes for students..."
                  value={attachmentForm.description}
                  onChange={(e) =>
                    setAttachmentForm({ ...attachmentForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono">
                  Visibility
                </label>
                <select
                  value={attachmentForm.status}
                  onChange={(e) => setAttachmentForm({ ...attachmentForm, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary"
                >
                  <option value="PUBLISHED">Published (Visible to Students)</option>
                  <option value="DRAFT">Draft (Hidden from Students)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono">
                  {editingAttachmentId ? 'Replace File (Optional)' : 'Select File *'}
                </label>
                <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-border bg-muted/20 hover:bg-muted/40 cursor-pointer text-xs">
                  <Upload className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate text-foreground">
                    {selectedAttachmentFile
                      ? `${selectedAttachmentFile.name} (${formatAttachmentSize(selectedAttachmentFile.size)})`
                      : 'Choose PDF, doc, code, or video file...'}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.txt,.doc,.docx,.py,.js,.ts,.java,.cpp,.c,.html,.css,.json,.mp4,.webm"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setSelectedAttachmentFile(file);
                      setAttachmentError(null);
                      if (file && !attachmentForm.title.trim()) {
                        setAttachmentForm((prev) => ({
                          ...prev,
                          title: file.name.replace(/\.[^/.]+$/, ''),
                        }));
                      }
                    }}
                  />
                </label>
              </div>

              {uploadingAttachment && selectedAttachmentFile && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono text-muted-foreground">
                    <span>Uploading attachment...</span>
                    <span>{attachmentProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-150"
                      style={{ width: `${attachmentProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {attachmentError && (
                <div className="p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
                  {attachmentError}
                </div>
              )}

              <div className="pt-4 flex items-center justify-end gap-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingAttachment}
                  onClick={() => {
                    setIsAttachmentModalOpen(false);
                    resetAttachmentModal();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={uploadingAttachment}>
                  {uploadingAttachment
                    ? selectedAttachmentFile
                      ? `Uploading ${attachmentProgress}%`
                      : 'Saving...'
                    : editingAttachmentId
                      ? 'Save Attachment'
                      : 'Upload Attachment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
