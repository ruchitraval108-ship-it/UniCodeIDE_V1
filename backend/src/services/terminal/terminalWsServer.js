import { WebSocketServer } from 'ws';
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { verifyToken } from '../../utils/jwt.js';
import { Workspace } from '../../models/Workspace.js';
import { Exam } from '../../models/Exam.js';
import {
  checkExecutionEngineHealth,
  stageWorkspaceFiles,
  cleanupStageDirectory,
} from '../execution/dockerService.js';
import { SAFE_ENV_VARS, sanitizeVirtualPath } from '../execution/executionSecurity.js';
import { TERMINAL_DEFAULTS } from './terminalService.js';

function getId(val) {
  return (val?._id || val?.id || val)?.toString();
}

function sendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function buildWindowsCompatRc() {
  return `export PS1='C:\\\\workspace> '
alias cls='clear'
alias dir='ls -l'
alias type='cat'
alias del='rm -f'
alias copy='cp'
alias move='mv'
alias python='python3'

command_not_found_handle() {
  local cmd="$1"
  shift
  if [ -f "$cmd" ]; then
    case "$cmd" in
      *.js|*.mjs|*.cjs) node "$cmd" "$@" ; return $? ;;
      *.py) python3 "$cmd" "$@" ; return $? ;;
      *.c) gcc "$cmd" -o _out && ./_out "$@" ; return $? ;;
      *.cpp|*.cc|*.cxx) g++ "$cmd" -o _out && ./_out "$@" ; return $? ;;
      *.java)
        local cls="\${cmd##*/}"
        cls="\${cls%.java}"
        javac "$cmd" && java "$cls" "$@"
        return $?
        ;;
      *.sh|*.bash) bash "$cmd" "$@" ; return $? ;;
    esac
  fi
  echo "'$cmd' is not recognized as an internal or external command, operable program or batch file." >&2
  return 127
}
`;
}

async function spawnInteractiveShell(stageDir) {
  const safeEnv = {
    ...SAFE_ENV_VARS,
    PATH: process.env.PATH || SAFE_ENV_VARS.PATH,
    HOME: stageDir,
    TERM: 'xterm-256color',
  };

  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/Q'], {
      cwd: stageDir,
      env: safeEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
  }

  // Write Windows-compatible bashrc (cls, dir, type, del, copy, move, and direct file execution)
  await fs.writeFile(path.join(stageDir, '.bashrc'), buildWindowsCompatRc(), 'utf8');

  // On Linux/Railway Alpine, Python's stdlib pty gives a real PTY with zero native npm addons
  const ptyScript = [
    'import pty, os',
    'shell = ["/bin/bash", "--rcfile", ".bashrc"] if os.path.exists("/bin/bash") else ["/bin/sh"]',
    'pty.spawn(shell)',
  ].join('; ');

  return spawn('python3', ['-c', ptyScript], {
    cwd: stageDir,
    env: safeEnv,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

export function attachTerminalWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/ws/terminal') {
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, _req, url) => {
    const token = url.searchParams.get('token') || '';
    const workspaceId = url.searchParams.get('workspaceId') || '';

    let child = null;
    let stageDir = null;
    let idleTimer = null;
    let maxLifeTimer = null;
    let cleanedUp = false;

    const cleanup = async (reason = '') => {
      if (cleanedUp) return;
      cleanedUp = true;

      if (idleTimer) clearTimeout(idleTimer);
      if (maxLifeTimer) clearTimeout(maxLifeTimer);

      if (child) {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        child = null;
      }

      await cleanupStageDirectory(stageDir);
      stageDir = null;

      if (ws.readyState === ws.OPEN) {
        if (reason) {
          sendJson(ws, { type: 'output', data: `\r\n\x1b[33m[Session closed: ${reason}]\x1b[0m\r\n` });
        }
        ws.close();
      }
    };

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        cleanup('Idle timeout reached');
      }, TERMINAL_DEFAULTS.IDLE_TIMEOUT_MS);
    };

    try {
      if (!token || !workspaceId) {
        sendJson(ws, { type: 'error', message: 'Missing authentication token or workspaceId.' });
        return cleanup();
      }

      let decoded;
      try {
        decoded = verifyToken(token);
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid or expired authentication token.' });
        return cleanup();
      }

      const workspace = await Workspace.findById(workspaceId);
      if (!workspace) {
        sendJson(ws, { type: 'error', message: 'Workspace not found.' });
        return cleanup();
      }

      const userId = getId(decoded);
      const userUnivId = getId(decoded.universityId);
      if (workspace.universityId && userUnivId && workspace.universityId.toString() !== userUnivId) {
        sendJson(ws, { type: 'error', message: 'Cross-tenant terminal access denied.' });
        return cleanup();
      }

      if (decoded.role === 'STUDENT' && workspace.ownerId.toString() !== userId) {
        sendJson(ws, { type: 'error', message: 'Unauthorized workspace terminal access.' });
        return cleanup();
      }

      if (workspace.type === 'EXAM' && workspace.examId) {
        const exam = await Exam.findById(workspace.examId);
        if (exam && !exam.allowTerminal) {
          sendJson(ws, { type: 'error', message: 'Terminal access is disabled for this examination.' });
          return cleanup();
        }
      }

      const health = await checkExecutionEngineHealth();
      if (!health.isAvailable) {
        sendJson(ws, { type: 'error', message: 'Execution engine unavailable for terminal.' });
        return cleanup();
      }

      const sessionId = `term_${crypto.randomBytes(8).toString('hex')}`;
      stageDir = await stageWorkspaceFiles(sessionId, workspace.files || [], workspace.language);

      child = await spawnInteractiveShell(stageDir);
      resetIdleTimer();

      maxLifeTimer = setTimeout(() => {
        cleanup('Maximum session lifetime reached');
      }, TERMINAL_DEFAULTS.MAX_LIFETIME_MS);

      sendJson(ws, {
        type: 'ready',
        sessionId,
        engine: health.activeEngine,
      });

      child.stdout.on('data', (chunk) => {
        sendJson(ws, { type: 'output', data: chunk.toString('utf8') });
      });

      child.stderr.on('data', (chunk) => {
        sendJson(ws, { type: 'output', data: chunk.toString('utf8') });
      });

      child.on('error', (err) => {
        sendJson(ws, { type: 'error', message: err.message });
        cleanup();
      });

      child.on('close', () => {
        cleanup('Shell process exited');
      });

      ws.on('message', async (raw) => {
        resetIdleTimer();
        let msg;
        try {
          msg = JSON.parse(raw.toString('utf8'));
        } catch {
          return;
        }

        if (msg.type === 'input' && typeof msg.data === 'string' && child?.stdin) {
          child.stdin.write(msg.data);
        } else if (msg.type === 'runCommand' && typeof msg.command === 'string' && child?.stdin) {
          child.stdin.write(`${msg.command}\n`);
        } else if (msg.type === 'syncFiles' && Array.isArray(msg.files) && stageDir) {
          for (const file of msg.files) {
            try {
              const safeRel = sanitizeVirtualPath(file.path);
              const dest = path.join(stageDir, safeRel);
              await fs.mkdir(path.dirname(dest), { recursive: true });
              await fs.writeFile(dest, file.content || '', 'utf8');
            } catch {
              // Skip invalid paths
            }
          }
        } else if (msg.type === 'ping') {
          sendJson(ws, { type: 'pong' });
        }
      });

      ws.on('close', () => {
        cleanup();
      });

      ws.on('error', () => {
        cleanup();
      });
    } catch (err) {
      sendJson(ws, { type: 'error', message: err.message || 'Terminal initialization failed.' });
      await cleanup();
    }
  });

  return wss;
}
