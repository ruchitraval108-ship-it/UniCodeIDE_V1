import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { Play, RefreshCw, Square, Trash2 } from 'lucide-react';
import { API_BASE_URL, getStoredToken } from '../../services/api';

function getTerminalWsUrl(workspaceId) {
  const token = getStoredToken() || '';
  const httpBase = API_BASE_URL.replace(/\/api\/?$/, '');
  const wsBase = httpBase.replace(/^http/i, 'ws');
  return `${wsBase}/ws/terminal?token=${encodeURIComponent(token)}&workspaceId=${encodeURIComponent(workspaceId)}`;
}

function getQuickRunCommand(activeFilePath = '') {
  const file = activeFilePath || 'main.py';
  const ext = file.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'py':
      return `python3 "${file}"`;
    case 'js':
    case 'mjs':
    case 'cjs':
      return `node "${file}"`;
    case 'c':
      return `gcc "${file}" -o main && ./main`;
    case 'cpp':
    case 'cc':
    case 'cxx':
      return `g++ "${file}" -o main && ./main`;
    case 'java': {
      const cls = file.split('/').pop().replace(/\.java$/i, '');
      return `javac "${file}" && java ${cls}`;
    }
    case 'sh':
    case 'bash':
      return `bash "${file}"`;
    default:
      return null;
  }
}

export function InteractiveTerminal({ workspaceId, files = [], activeFilePath = '' }) {
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitAddonRef = useRef(null);
  const wsRef = useRef(null);

  const [status, setStatus] = useState('disconnected'); // disconnected | connecting | connected | error
  const [errorMsg, setErrorMsg] = useState('');

  const connect = useCallback(() => {
    if (!workspaceId || !termRef.current) return;

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setStatus('connecting');
    setErrorMsg('');
    const term = termRef.current;
    term.writeln('\x1b[90mConnecting to UniCodeIDE Sandbox Terminal...\x1b[0m');

    const ws = new WebSocket(getTerminalWsUrl(workspaceId));
    wsRef.current = ws;

    ws.onopen = () => {
      fitAddonRef.current?.fit();
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          setStatus('connected');
          term.writeln(`\x1b[32mConnected (${msg.engine || 'sandbox'}). Type commands or run your code interactively.\x1b[0m`);
          ws.send(JSON.stringify({ type: 'syncFiles', files }));
          term.focus();
        } else if (msg.type === 'output' && typeof msg.data === 'string') {
          term.write(msg.data);
        } else if (msg.type === 'error') {
          setStatus('error');
          setErrorMsg(msg.message || 'Terminal error');
          term.writeln(`\r\n\x1b[31m[Error: ${msg.message}]\x1b[0m`);
        }
      } catch {
        // ignore malformed message
      }
    };

    ws.onclose = () => {
      setStatus((prev) => (prev === 'error' ? prev : 'disconnected'));
    };

    ws.onerror = () => {
      setStatus('error');
      setErrorMsg('Unable to connect to WebSocket terminal.');
    };
  }, [workspaceId]);

  // Initialize xterm instance once
  useEffect(() => {
    if (!containerRef.current) return;

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 12,
      fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, Consolas, monospace",
      theme: {
        background: '#09090b',
        foreground: '#e4e4e7',
        cursor: '#10b981',
        selectionBackground: 'rgba(16, 185, 129, 0.25)',
      },
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    // Support Ctrl+C (copy when selected, SIGINT otherwise) and Ctrl+V / Ctrl+Shift+V paste
    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== 'keydown') return true;

      const isCtrlOrMeta = ev.ctrlKey || ev.metaKey;
      const key = ev.key.toLowerCase();

      if (isCtrlOrMeta && key === 'c' && (term.hasSelection() || ev.shiftKey)) {
        const selected = term.getSelection();
        if (selected) {
          navigator.clipboard?.writeText(selected).catch(() => {});
          term.clearSelection();
        }
        return false;
      }

      if (isCtrlOrMeta && key === 'v') {
        navigator.clipboard
          ?.readText()
          .then((text) => {
            if (text && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'input', data: text }));
            }
          })
          .catch(() => {});
        return false;
      }

      return true;
    });

    const disposable = term.onData((data) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      try {
        fitAddon.fit();
      } catch {
        // ignore
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      disposable.dispose();
      resizeObserver.disconnect();
      if (wsRef.current) {
        wsRef.current.close();
      }
      term.dispose();
    };
  }, []);

  // Auto-connect when workspaceId is ready
  useEffect(() => {
    if (workspaceId && termRef.current) {
      connect();
    }
  }, [workspaceId, connect]);

  // Sync edited workspace files to staged terminal directory (debounced)
  useEffect(() => {
    if (status !== 'connected' || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    const timer = setTimeout(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'syncFiles', files }));
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [files, status]);

  const handleDisconnect = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setStatus('disconnected');
  };

  const handleRunActiveInTerminal = () => {
    const cmd = getQuickRunCommand(activeFilePath);
    if (!cmd) {
      termRef.current?.writeln(`\r\n\x1b[33m[No direct terminal command for ${activeFilePath || 'this file'}]\x1b[0m`);
      return;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'syncFiles', files }));
      wsRef.current.send(JSON.stringify({ type: 'runCommand', command: cmd }));
      termRef.current?.focus();
    } else {
      connect();
    }
  };

  const handleClear = () => {
    termRef.current?.clear();
  };

  const quickCmd = getQuickRunCommand(activeFilePath);

  return (
    <div className="flex flex-col h-full min-h-[160px] gap-2">
      {/* Terminal Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-muted/30 border border-border/60">
        <div className="flex items-center gap-2 text-[11px]">
          <span
            className={`h-2 w-2 rounded-full ${
              status === 'connected'
                ? 'bg-emerald-500'
                : status === 'connecting'
                ? 'bg-amber-500 animate-pulse'
                : 'bg-rose-500'
            }`}
          />
          <span className="font-mono font-medium text-foreground capitalize">{status}</span>
          {errorMsg && <span className="text-rose-400 truncate max-w-[260px]">— {errorMsg}</span>}
        </div>

        <div className="flex items-center gap-1.5">
          {quickCmd && (
            <button
              type="button"
              onClick={handleRunActiveInTerminal}
              disabled={status !== 'connected'}
              className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 disabled:opacity-40 text-[11px] font-medium cursor-pointer transition-colors"
              title={`Run: ${quickCmd}`}
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Run {activeFilePath?.split('/').pop() || 'file'} here</span>
            </button>
          )}

          <button
            type="button"
            onClick={connect}
            className="flex items-center gap-1 px-2 py-1 rounded bg-muted hover:bg-muted/80 text-foreground text-[11px] font-medium cursor-pointer transition-colors"
            title="Start or reconnect shell session"
          >
            <RefreshCw className={`h-3 w-3 ${status === 'connecting' ? 'animate-spin' : ''}`} />
            <span>{status === 'connected' ? 'Reconnect' : 'Connect'}</span>
          </button>

          {status === 'connected' && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="flex items-center gap-1 px-2 py-1 rounded bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 text-[11px] font-medium cursor-pointer transition-colors"
              title="Terminate terminal session"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleClear}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground text-[11px] cursor-pointer transition-colors"
            title="Clear terminal screen"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* XTerm Container */}
      <div
        ref={containerRef}
        onClick={() => termRef.current?.focus()}
        onContextMenu={(e) => {
          e.preventDefault();
          const term = termRef.current;
          if (!term) return;
          if (term.hasSelection()) {
            navigator.clipboard?.writeText(term.getSelection()).catch(() => {});
            term.clearSelection();
          } else {
            navigator.clipboard
              ?.readText()
              .then((text) => {
                if (text && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({ type: 'input', data: text }));
                }
              })
              .catch(() => {});
          }
          term.focus();
        }}
        className="flex-1 w-full min-h-[130px] rounded-lg bg-[#09090b] border border-border p-1.5 overflow-hidden cursor-text"
      />
    </div>
  );
}
