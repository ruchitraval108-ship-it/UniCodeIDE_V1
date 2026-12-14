import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { superAdminService } from '../../services/superAdminService';
import { Activity, CheckCircle2, AlertTriangle, RefreshCw, AlertCircle } from 'lucide-react';

export default function SuperAdminHealthPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.getHealth();
      setHealth(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to probe platform health');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Activity className="h-6 w-6 text-emerald-500" />
            <span>Infrastructure Health & Service Status</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Live probe of Express API Gateway, MongoDB persistence, and Docker Container Sandbox daemon.
          </p>
        </div>

        <Button size="sm" variant="outline" className="gap-2 self-start" onClick={fetchHealth} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Re-verify Health</span>
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {health && (
        <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold">Overall Status:</span>
            <span className="font-mono font-bold text-emerald-500">{health.status}</span>
            <span className="text-muted-foreground">· Environment: {health.environment}</span>
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            Uptime: {health.uptimeSeconds}s · Heap: {health.memoryMb?.heapUsed} MB / RSS: {health.memoryMb?.rss} MB
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <Card className="p-6 text-xs text-muted-foreground col-span-2">Probing backend services...</Card>
        ) : (
          (health?.subsystems || []).map((sub) => {
            const isOk = sub.status === 'OPERATIONAL';
            return (
              <Card key={sub.name} className="p-5 space-y-3 border-border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-foreground">{sub.name}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold flex items-center gap-1 ${
                      isOk
                        ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                        : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                    }`}
                  >
                    {isOk ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {sub.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{sub.details}</p>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
