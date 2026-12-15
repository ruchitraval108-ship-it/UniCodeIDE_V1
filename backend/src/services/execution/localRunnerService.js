import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import {
  EXECUTION_DEFAULTS,
  SAFE_ENV_VARS,
  truncateOutput,
} from './executionSecurity.js';
import { LANGUAGE_RUNTIMES, resolveEntryFile } from './languageRuntimes.js';
import { stageWorkspaceFiles, cleanupStageDirectory } from './dockerService.js';

const execAsync = promisify(exec);

const LOCAL_LANGUAGE_PROBES = {
  JAVASCRIPT: 'node --version',
  PYTHON: 'python3 --version',
  SQL: 'python3 --version',
  C: 'gcc --version',
  CPP: 'g++ --version',
  JAVA: 'javac -version',
  BASH: 'bash --version',
};

let localHealthCache = {
  checkedAt: 0,
  isAvailable: false,
  availableLanguages: [],
  error: null,
};

/**
 * Checks which compilers/runtimes are installed locally inside the container
 */
export async function checkLocalRunnerHealth(force = false) {
  const now = Date.now();
  if (!force && now - localHealthCache.checkedAt < 30000) {
    return localHealthCache;
  }

  const availableLanguages = [];
  await Promise.all(
    Object.entries(LOCAL_LANGUAGE_PROBES).map(async ([lang, cmd]) => {
      try {
        await execAsync(cmd, { timeout: 2000, windowsHide: true });
        availableLanguages.push(lang);
      } catch {
        // Runtime not installed in this container
      }
    })
  );

  localHealthCache = {
    checkedAt: now,
    isAvailable: availableLanguages.length > 0,
    availableLanguages: availableLanguages.sort(),
    error: availableLanguages.length > 0 ? null : 'No local language runtimes detected',
  };

  return localHealthCache;
}

function classifyErrorStatus(language, exitCode, stdout, stderr, timedOut, outputLimitExceeded) {
  if (timedOut) return 'TIMEOUT';
  if (outputLimitExceeded) return 'OUTPUT_LIMIT';
  if (exitCode === 0) return 'PASSED';

  const errText = `${stderr}\n${stdout}`.toLowerCase();
  const langUpper = (language || '').toUpperCase();
  if (
    (langUpper === 'SQL' && errText.includes('syntax error')) ||
    (langUpper === 'BASH' && (errText.includes('syntax error') || errText.includes('unexpected end of file')))
  ) {
    return 'COMPILE_ERROR';
  }
  return 'RUNTIME_ERROR';
}

function spawnLocalProcess({ command, cwd, timeoutMs, stdinInput = '' }) {
  return new Promise((resolve) => {
    const [bin, ...args] = command;
    const safeEnv = {
      ...SAFE_ENV_VARS,
      PATH: process.env.PATH || SAFE_ENV_VARS.PATH,
      HOME: cwd,
    };

    let stdoutData = '';
    let stderrData = '';
    let timedOut = false;
    let outputLimitExceeded = false;
    let isTerminated = false;

    const child = spawn(bin, args, {
      cwd,
      env: safeEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let timeoutTimer = null;
    if (timeoutMs > 0) {
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        isTerminated = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, timeoutMs);
    }

    if (stdinInput && child.stdin) {
      try {
        child.stdin.write(stdinInput);
        child.stdin.end();
      } catch {
        // ignore
      }
    } else if (child.stdin) {
      child.stdin.end();
    }

    child.stdout.on('data', (chunk) => {
      if (isTerminated) return;
      stdoutData += chunk.toString('utf8');
      if (Buffer.byteLength(stdoutData, 'utf8') > EXECUTION_DEFAULTS.OUTPUT_LIMIT_BYTES) {
        outputLimitExceeded = true;
        isTerminated = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }
    });

    child.stderr.on('data', (chunk) => {
      if (isTerminated) return;
      stderrData += chunk.toString('utf8');
      if (Buffer.byteLength(stderrData, 'utf8') > EXECUTION_DEFAULTS.OUTPUT_LIMIT_BYTES) {
        outputLimitExceeded = true;
        isTerminated = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }
    });

    child.on('error', (err) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      resolve({
        exitCode: 1,
        signal: null,
        stdout: '',
        stderr: err.message,
        timedOut: false,
        outputLimitExceeded: false,
      });
    });

    child.on('close', (code, signal) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      const truncatedStdout = truncateOutput(stdoutData);
      const truncatedStderr = truncateOutput(stderrData);

      resolve({
        exitCode: timedOut ? 124 : (code ?? 0),
        signal: signal || (timedOut ? 'SIGKILL' : null),
        stdout: truncatedStdout.text,
        stderr: truncatedStderr.text,
        timedOut,
        outputLimitExceeded: outputLimitExceeded || truncatedStdout.truncated || truncatedStderr.truncated,
      });
    });
  });
}

/**
 * Executes code inside an isolated temporary directory using in-container runtimes
 */
export async function runLocalSandbox({
  jobId,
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

  const health = await checkLocalRunnerHealth();
  if (!health.availableLanguages.includes(langUpper)) {
    const err = new Error(
      `${runtime.displayName} is not installed in this container. Available languages: ${health.availableLanguages.join(', ') || 'none'}.`
    );
    err.code = 'RUNTIME_NOT_INSTALLED';
    err.statusCode = 400;
    throw err;
  }

  const effectiveTimeoutMs = Math.min(
    Math.max(timeoutMs, runtime.timeoutMs || EXECUTION_DEFAULTS.TIMEOUT_MS),
    EXECUTION_DEFAULTS.MAX_TIMEOUT_MS
  );
  const entryFile = customEntryFile || resolveEntryFile(files, langUpper);
  const startTime = Date.now();
  let stageDir = null;

  try {
    stageDir = await stageWorkspaceFiles(jobId, files, langUpper);

    let compileOutput = '';
    if (runtime.isCompiled && runtime.compileCommand) {
      const compileCmd = runtime.compileCommand(entryFile);
      const compileResult = await spawnLocalProcess({
        command: compileCmd,
        cwd: stageDir,
        timeoutMs: effectiveTimeoutMs,
        stdinInput: '',
      });

      compileOutput = `${compileResult.stdout}\n${compileResult.stderr}`.trim();
      if (compileResult.exitCode !== 0) {
        return {
          status: 'COMPILE_ERROR',
          exitCode: compileResult.exitCode,
          signal: compileResult.signal,
          stdout: '',
          stderr: compileResult.stderr || compileResult.stdout || 'Compilation failed',
          compileOutput,
          durationMs: Date.now() - startTime,
          timedOut: compileResult.timedOut,
          outputLimitExceeded: compileResult.outputLimitExceeded,
        };
      }
    }

    const runCmd = runtime.runCommand(entryFile);
    const runResult = await spawnLocalProcess({
      command: runCmd,
      cwd: stageDir,
      timeoutMs: effectiveTimeoutMs,
      stdinInput,
    });

    const finalStatus = classifyErrorStatus(
      langUpper,
      runResult.exitCode,
      runResult.stdout,
      runResult.stderr,
      runResult.timedOut,
      runResult.outputLimitExceeded
    );

    return {
      status: finalStatus,
      exitCode: runResult.exitCode,
      signal: runResult.signal,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      compileOutput,
      durationMs: Date.now() - startTime,
      timedOut: runResult.timedOut,
      outputLimitExceeded: runResult.outputLimitExceeded,
    };
  } finally {
    await cleanupStageDirectory(stageDir);
  }
}
