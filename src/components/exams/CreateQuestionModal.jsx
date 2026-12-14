import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Code2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { examService } from '../../services/examService';

const LANGUAGE_OPTIONS = [
  'PYTHON',
  'JAVASCRIPT',
  'TYPESCRIPT',
  'JAVA',
  'CPP',
  'C',
  'GO',
  'RUST',
  'CSHARP',
];

const DEFAULT_STARTER = {
  PYTHON: 'def solve():\n    # Write your solution here\n    pass\n\nif __name__ == "__main__":\n    solve()\n',
  JAVASCRIPT: 'function solve() {\n  // Write your solution here\n}\n\nsolve();\n',
  TYPESCRIPT: 'function solve(): void {\n  // Write your solution here\n}\n\nsolve();\n',
  JAVA: 'public class Main {\n    public static void main(String[] args) {\n        // Write your solution here\n    }\n}\n',
  CPP: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution here\n    return 0;\n}\n',
  C: '#include <stdio.h>\n\nint main() {\n    // Write your solution here\n    return 0;\n}\n',
  GO: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("")\n}\n',
  RUST: 'fn main() {\n    // Write your solution here\n}\n',
  CSHARP: 'using System;\n\nclass Program {\n    static void Main() {\n        // Write your solution here\n    }\n}\n',
};

export function CreateQuestionModal({ isOpen, courseId = null, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [constraints, setConstraints] = useState('');
  const [difficulty, setDifficulty] = useState('MEDIUM');
  const [marks, setMarks] = useState(10);
  const [language, setLanguage] = useState('PYTHON');
  const [starterCode, setStarterCode] = useState(DEFAULT_STARTER.PYTHON);
  const [testCases, setTestCases] = useState([
    { name: 'Sample Case 1', input: '', expectedOutput: '', points: 10, isHidden: false },
  ]);
  const [attachImmediately, setAttachImmediately] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleLanguageChange = (newLang) => {
    const prevDefault = DEFAULT_STARTER[language] || '';
    setLanguage(newLang);
    if (!starterCode.trim() || starterCode === prevDefault) {
      setStarterCode(DEFAULT_STARTER[newLang] || '');
    }
  };

  const handleAddTestCase = () => {
    setTestCases((prev) => [
      ...prev,
      {
        name: `Test Case ${prev.length + 1}`,
        input: '',
        expectedOutput: '',
        points: 5,
        isHidden: false,
      },
    ]);
  };

  const handleRemoveTestCase = (index) => {
    setTestCases((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateTestCase = (index, field, value) => {
    setTestCases((prev) =>
      prev.map((tc, idx) => (idx === index ? { ...tc, [field]: value } : tc))
    );
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setInstructions('');
    setConstraints('');
    setDifficulty('MEDIUM');
    setMarks(10);
    setLanguage('PYTHON');
    setStarterCode(DEFAULT_STARTER.PYTHON);
    setTestCases([
      { name: 'Sample Case 1', input: '', expectedOutput: '', points: 10, isHidden: false },
    ]);
    setAttachImmediately(true);
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !description.trim()) {
      setError('Question title and problem description are required.');
      return;
    }

    const validTestCases = testCases
      .filter((tc) => tc.expectedOutput.trim().length > 0)
      .map((tc, idx) => ({
        name: tc.name.trim() || `Test Case ${idx + 1}`,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        points: Math.max(0, Number(tc.points) || 0),
        isHidden: Boolean(tc.isHidden),
      }));

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        constraints: constraints.trim(),
        type: 'CODING',
        difficulty,
        marks: Math.max(1, Number(marks) || 10),
        allowedLanguages: [language],
        starterCode: { [language]: starterCode },
        testCases: validTestCases,
        ...(courseId ? { courseId } : {}),
      };

      const res = await examService.createQuestion(payload);
      if (res?.question) {
        onCreated(res.question, attachImmediately);
        resetForm();
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to create question');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto text-left">
      <div className="relative w-full max-w-2xl my-auto bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Code2 className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-base font-bold text-foreground">Create Question Bank Problem</h2>
              <p className="text-[11px] text-muted-foreground">
                Save a reusable coding problem to your university Question Bank library.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-medium text-muted-foreground mb-1">
              Question Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Two Sum, Binary Search, Palindrome Check"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-muted-foreground mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="EASY">EASY</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HARD">HARD</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Default Marks</label>
              <input
                type="number"
                min={1}
                value={marks}
                onChange={(e) => setMarks(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-muted-foreground mb-1">
              Problem Description <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the problem statement clearly..."
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-muted-foreground mb-1">
                Instructions (Optional)
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Input/output format or function signature notes..."
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block font-medium text-muted-foreground mb-1">
                Constraints (Optional)
              </label>
              <textarea
                rows={2}
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="e.g. 1 <= N <= 10^5"
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-muted-foreground mb-1">
              Starter Code ({language})
            </label>
            <textarea
              rows={4}
              value={starterCode}
              onChange={(e) => setStarterCode(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground font-mono text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Test Cases */}
          <div className="space-y-2 pt-2 border-t border-border">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">
                Test Cases (Optional — leave Expected Output blank to skip)
              </span>
              <button
                type="button"
                onClick={handleAddTestCase}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted text-foreground font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Test Case</span>
              </button>
            </div>

            <div className="space-y-2">
              {testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-border bg-muted/20 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={tc.name}
                      onChange={(e) => handleUpdateTestCase(idx, 'name', e.target.value)}
                      placeholder={`Test Case ${idx + 1}`}
                      className="flex-1 px-2.5 py-1.5 rounded border border-border bg-background text-foreground"
                    />
                    <input
                      type="number"
                      min={0}
                      value={tc.points}
                      onChange={(e) =>
                        handleUpdateTestCase(idx, 'points', parseInt(e.target.value, 10) || 0)
                      }
                      className="w-20 px-2.5 py-1.5 rounded border border-border bg-background text-foreground font-mono"
                      title="Points"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tc.isHidden}
                        onChange={(e) => handleUpdateTestCase(idx, 'isHidden', e.target.checked)}
                        className="rounded border-border text-primary"
                      />
                      <span>Hidden</span>
                    </label>
                    {testCases.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTestCase(idx)}
                        className="p-1 text-red-500 hover:bg-red-500/10 rounded"
                        title="Remove Test Case"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <textarea
                      rows={2}
                      value={tc.input}
                      onChange={(e) => handleUpdateTestCase(idx, 'input', e.target.value)}
                      placeholder="Standard Input (stdin)"
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-background text-foreground font-mono text-[11px]"
                    />
                    <textarea
                      rows={2}
                      value={tc.expectedOutput}
                      onChange={(e) => handleUpdateTestCase(idx, 'expectedOutput', e.target.value)}
                      placeholder="Expected Output (stdout)"
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-background text-foreground font-mono text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={attachImmediately}
              onChange={(e) => setAttachImmediately(e.target.checked)}
              className="rounded border-border text-primary"
            />
            <span className="text-foreground font-medium">
              Attach this question to the current exam immediately after saving
            </span>
          </label>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-semibold disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Question'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
