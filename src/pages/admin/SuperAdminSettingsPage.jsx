import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { superAdminService } from '../../services/superAdminService';
import { Settings, Cpu, RefreshCw, AlertCircle, Shield } from 'lucide-react';

export default function SuperAdminSettingsPage() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.getSettings();
      setConfig(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load platform configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const limits = config?.executionLimits || {};

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Settings className="h-6 w-6 text-primary" />
            <span>Global Platform Infrastructure Configuration</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Server-enforced Docker sandbox resource limits and runtime environment configuration.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={fetchSettings} disabled={loading} className="gap-1.5 self-start">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider font-mono flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            <span>Docker Sandbox Enforcement Policy</span>
          </h3>
          <span className="text-[11px] font-mono text-muted-foreground">
            NODE_ENV: {config?.environment || '—'}
          </span>
        </div>

        {loading ? (
          <p className="text-xs text-muted-foreground">Loading server configuration...</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-lg bg-muted/20 border border-border">
              <div className="text-muted-foreground">Default Memory Limit</div>
              <div className="font-mono font-bold text-foreground mt-1">{limits.memoryMb ?? '—'} MB (Max {limits.maxMemoryMb ?? '—'} MB)</div>
            </div>
            <div className="p-3 rounded-lg bg-muted/20 border border-border">
              <div className="text-muted-foreground">Execution Timeout</div>
              <div className="font-mono font-bold text-foreground mt-1">{limits.timeoutMs ?? '—'} ms (Max {limits.maxTimeoutMs ?? '—'} ms)</div>
            </div>
            <div className="p-3 rounded-lg bg-muted/20 border border-border">
              <div className="text-muted-foreground">CPU & Process Limits</div>
              <div className="font-mono font-bold text-foreground mt-1">{limits.cpuLimit ?? '—'} CPU · {limits.pidsLimit ?? '—'} PIDs</div>
            </div>
            <div className="p-3 rounded-lg bg-muted/20 border border-border">
              <div className="text-muted-foreground">Concurrency & Rate Cap</div>
              <div className="font-mono font-bold text-foreground mt-1">{limits.maxConcurrentExecutions ?? '—'} concurrent · {limits.maxRequestsPerMinute ?? '—'} req/min</div>
            </div>
          </div>
        )}

        <div className="p-3 rounded-lg bg-muted/30 border border-border text-[11px] text-muted-foreground flex items-start gap-2">
          <Shield className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <span>
            Sandbox resource caps are enforced server-side via environment variables (<code className="font-mono">EXECUTION_MEMORY_MB</code>, <code className="font-mono">EXECUTION_TIMEOUT_MS</code>, <code className="font-mono">EXECUTION_PIDS_LIMIT</code>) in <code className="font-mono">executionSecurity.js</code> and cannot be weakened from the browser.
          </span>
        </div>
      </Card>
    </div>
  );
}
