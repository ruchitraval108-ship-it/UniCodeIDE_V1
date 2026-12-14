import { ENV } from '../../config/env.js';
import { EXECUTION_DEFAULTS, sanitizeVirtualPath, truncateOutput } from './executionSecurity.js';
import { LANGUAGE_RUNTIMES, resolveEntryFile } from './languageRuntimes.js';

const PISTON_LANGUAGE_MAP = {
  PYTHON: { language: 'python', aliases: ['python3', 'py'] },
  JAVASCRIPT: { language: 'javascript', aliases: ['node', 'js'] },
  TYPESCRIPT: { language: 'typescript', aliases: ['ts'] },
  JAVA: { language: 'java', aliases: [] },
  C: { language: 'c', aliases: ['gcc'] },
  CPP: { language: 'c++', aliases: ['cpp', 'g++'] },
  CSHARP: { language: 'csharp', aliases: ['csharp.net', 'cs'] },
  GO: { language: 'go', aliases: ['golang'] },
  RUST: { language: 'rust', aliases: ['rs'] },
  SQL: { language: 'python', aliases: ['python3'] },
  PHP: { language: 'php', aliases: [] },
  RUBY: { language: 'ruby', aliases: ['rb'] },
  KOTLIN: { language: 'kotlin', aliases: ['kt'] },
  SWIFT: { language: 'swift', aliases: [] },
  DART: { language: 'dart', aliases: [] },
  R: { language: 'rscript', aliases: ['r'] },
  BASH: { language: 'bash', aliases: ['sh'] },
  SCALA: { language: 'scala', aliases: [] },
  LUA: { language: 'lua', aliases: [] },
  PERL: { language: 'perl', aliases: ['pl'] },
};

let runtimesCache = {
  fetchedAt: 0,
  runtimes: [],
  error: null,
};

function buildSqlRunnerScript(sqlEntryFile) {
  return `import sqlite3
import os
import sys

def run():
    sql_file = ${JSON.stringify(sqlEntryFile)}
    if not os.path.exists(sql_file):
        print(f"Error: SQL file '{sql_file}' not found.", file=sys.stderr)
        sys.exit(1)

    with open(sql_file, 'r', encoding='utf-8') as f:
        sql_content = f.read()

    conn = sqlite3.connect(':memory:')
    cursor = conn.cursor()

    cursor.executescript("""
    CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        department TEXT NOT NULL,
        gpa REAL
    );
    INSERT INTO students (id, name, department, gpa) VALUES
        (1, 'Alex Mercer', 'Computer Science', 3.85),
        (2, 'Maya Lin', 'Data Science', 3.92),
        (3, 'Liam Chen', 'Software Engineering', 3.78),
        (4, 'Sofia Patel', 'Information Systems', 3.65);

    CREATE TABLE IF NOT EXISTS courses (
        id INTEGER PRIMARY KEY,
        code TEXT NOT NULL,
        title TEXT NOT NULL,
        credits INTEGER NOT NULL
    );
    INSERT INTO courses (id, code, title, credits) VALUES
        (101, 'CS101', 'Data Structures & Algorithms', 4),
        (102, 'CS202', 'Database Management Systems', 3),
        (103, 'CS303', 'Distributed Systems', 4);

    CREATE TABLE IF NOT EXISTS enrollments (
        student_id INTEGER,
        course_id INTEGER,
        grade TEXT,
        FOREIGN KEY(student_id) REFERENCES students(id),
        FOREIGN KEY(course_id) REFERENCES courses(id)
    );
    INSERT INTO enrollments (student_id, course_id, grade) VALUES
        (1, 101, 'A'),
        (1, 102, 'A-'),
        (2, 102, 'A'),
        (3, 101, 'B+'),
        (4, 103, 'A');
    """)
    conn.commit()

    statements = [s.strip() for s in sql_content.split(';') if s.strip()]
    if not statements:
        print("[SQL] Query executed: (empty query)")
        return

    for stmt in statements:
        try:
            cursor.execute(stmt)
            if cursor.description:
                cols = [col[0] for col in cursor.description]
                rows = cursor.fetchall()
                col_widths = [len(c) for c in cols]
                for row in rows:
                    for i, val in enumerate(row):
                        col_widths[i] = max(col_widths[i], len(str(val)))

                header_line = " | ".join(c.ljust(col_widths[i]) for i, c in enumerate(cols))
                sep_line = "-+-".join("-" * col_widths[i] for i in range(len(cols)))

                print(header_line)
                print(sep_line)
                for row in rows:
                    row_line = " | ".join(str(val).ljust(col_widths[i]) for i, val in enumerate(row))
                    print(row_line)
                print(f"({len(rows)} row{'s' if len(rows) != 1 else ''})\\n")
            else:
                conn.commit()
                affected = cursor.rowcount
                if affected >= 0:
                    print(f"Query OK, {affected} row{'s' if affected != 1 else ''} affected\\n")
                else:
                    print("Query OK\\n")
        except sqlite3.OperationalError as e:
            print(f"SQL Syntax Error: {e}", file=sys.stderr)
            sys.exit(1)
        except Exception as e:
            print(f"SQL Execution Error: {e}", file=sys.stderr)
            sys.exit(1)

    conn.close()

if __name__ == '__main__':
    run()
`;
}

async function fetchPistonRuntimes(force = false) {
  const now = Date.now();
  if (!force && runtimesCache.runtimes.length > 0 && now - runtimesCache.fetchedAt < 300000) {
    return runtimesCache;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(`${ENV.PISTON_API_URL}/runtimes`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Piston runtimes request failed (${res.status})`);
    }
    const data = await res.json();
    runtimesCache = {
      fetchedAt: now,
      runtimes: Array.isArray(data) ? data : [],
      error: null,
    };
  } catch (err) {
    runtimesCache = {
      fetchedAt: now,
      runtimes: runtimesCache.runtimes,
      error: err.message || 'Piston execution service unreachable',
    };
  } finally {
    clearTimeout(timer);
  }

  return runtimesCache;
}

export async function checkPistonHealth(force = false) {
  const cache = await fetchPistonRuntimes(force);
  const available = Array.isArray(cache.runtimes) && cache.runtimes.length > 0 && !cache.error;

  return {
    isAvailable: available,
    engine: 'piston',
    url: ENV.PISTON_API_URL,
    runtimeCount: cache.runtimes?.length || 0,
    error: cache.error,
  };
}

function resolvePistonRuntime(langUpper, availableRuntimes = []) {
  const mapping = PISTON_LANGUAGE_MAP[langUpper];
  if (!mapping) {
    throw new Error(`Language '${langUpper}' is not mapped for Piston execution`);
  }

  const candidates = [mapping.language, ...(mapping.aliases || [])];
  for (const candidate of candidates) {
    const match = availableRuntimes.find(
      (r) =>
        r.language === candidate ||
        (Array.isArray(r.aliases) && r.aliases.includes(candidate))
    );
    if (match) {
      return { language: match.language, version: match.version };
    }
  }

  return { language: mapping.language, version: '*' };
}

/**
 * Executes code via Piston remote execution API
 */
export async function runPistonSandbox({
  language,
  files = [],
  stdinInput = '',
  entryFile: customEntryFile = null,
  timeoutMs = EXECUTION_DEFAULTS.TIMEOUT_MS,
}) {
  const langUpper = (language || '').toUpperCase();
  const runtime = LANGUAGE_RUNTIMES[langUpper];
  if (!runtime) {
    throw new Error(`Unsupported programming language: ${language}`);
  }

  const entryFile = customEntryFile || resolveEntryFile(files, langUpper);
  const { runtimes } = await fetchPistonRuntimes(false);
  const pistonRuntime = resolvePistonRuntime(langUpper, runtimes);

  const sanitizedFiles = (files || []).map((f) => ({
    name: sanitizeVirtualPath(f.path),
    content: f.content || '',
  }));

  let orderedFiles = sanitizedFiles;

  if (langUpper === 'SQL') {
    orderedFiles = [
      { name: '_sql_runner.py', content: buildSqlRunnerScript(entryFile) },
      ...sanitizedFiles,
    ];
  } else {
    // Piston executes the first file in the array as the entrypoint
    const entryIndex = sanitizedFiles.findIndex((f) => f.name === entryFile);
    if (entryIndex > 0) {
      const [entry] = sanitizedFiles.splice(entryIndex, 1);
      orderedFiles = [entry, ...sanitizedFiles];
    }
  }

  const effectiveTimeoutMs = Math.min(
    Math.max(timeoutMs, runtime.timeoutMs || EXECUTION_DEFAULTS.TIMEOUT_MS),
    EXECUTION_DEFAULTS.MAX_TIMEOUT_MS
  );

  const startTime = Date.now();
  const controller = new AbortController();
  const networkTimer = setTimeout(() => controller.abort(), effectiveTimeoutMs + 10000);

  try {
    const response = await fetch(`${ENV.PISTON_API_URL}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        language: pistonRuntime.language,
        version: pistonRuntime.version,
        files: orderedFiles,
        stdin: stdinInput || '',
        compile_timeout: Math.min(effectiveTimeoutMs, 10000),
        run_timeout: Math.min(effectiveTimeoutMs, 10000),
      }),
    });

    const data = await response.json();
    const durationMs = Date.now() - startTime;

    if (!response.ok) {
      throw new Error(data?.message || `Piston API error (${response.status})`);
    }

    const compile = data.compile || null;
    const run = data.run || {};

    const compileOutput = compile
      ? [compile.stdout, compile.stderr].filter(Boolean).join('\n').trim()
      : '';

    if (compile && compile.code !== 0) {
      const truncatedErr = truncateOutput(compile.stderr || compile.stdout || 'Compilation failed');
      return {
        status: 'COMPILE_ERROR',
        exitCode: compile.code ?? 1,
        signal: compile.signal || null,
        stdout: '',
        stderr: truncatedErr.text,
        compileOutput,
        durationMs,
        timedOut: compile.status === 'TO',
        outputLimitExceeded: truncatedErr.truncated,
      };
    }

    const rawStdout = run.stdout || '';
    const rawStderr = run.stderr || '';
    const timedOut = run.status === 'TO' || run.signal === 'SIGKILL';

    const truncatedStdout = truncateOutput(rawStdout);
    const truncatedStderr = truncateOutput(rawStderr);
    const outputLimitExceeded = truncatedStdout.truncated || truncatedStderr.truncated;

    let finalStatus = 'PASSED';
    if (timedOut) {
      finalStatus = 'TIMEOUT';
    } else if (outputLimitExceeded) {
      finalStatus = 'OUTPUT_LIMIT';
    } else if ((run.code ?? 0) !== 0) {
      const errText = `${rawStderr}\n${rawStdout}`.toLowerCase();
      if (
        (langUpper === 'SQL' && errText.includes('syntax error')) ||
        (langUpper === 'PHP' && (errText.includes('parse error') || errText.includes('syntax error'))) ||
        (langUpper === 'PERL' && errText.includes('syntax error')) ||
        (langUpper === 'BASH' && (errText.includes('syntax error') || errText.includes('unexpected end of file'))) ||
        (langUpper === 'SCALA' && (errText.includes('error:') || errText.includes('compilation failed')))
      ) {
        finalStatus = 'COMPILE_ERROR';
      } else {
        finalStatus = 'RUNTIME_ERROR';
      }
    }

    return {
      status: finalStatus,
      exitCode: timedOut ? 124 : (run.code ?? 0),
      signal: run.signal || (timedOut ? 'SIGKILL' : null),
      stdout: truncatedStdout.text,
      stderr: truncatedStderr.text,
      compileOutput,
      durationMs,
      timedOut,
      outputLimitExceeded,
    };
  } finally {
    clearTimeout(networkTimer);
  }
}
