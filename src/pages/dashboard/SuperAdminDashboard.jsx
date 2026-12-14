import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { superAdminService } from '../../services/superAdminService';
import { DashboardHeader } from '../../components/dashboard/DashboardHeader';
import { StatCard } from '../../components/dashboard/StatCard';
import { QuickActions } from '../../components/dashboard/QuickActions';
import { RecentActivity } from '../../components/dashboard/RecentActivity';
import { Button } from '../../components/ui/Button';
import {
  Building2,
  Users,
  Activity,
  BookOpen,
  PlusCircle,
  Server,
  BarChart3,
  Settings,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

export default function SuperAdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [analytics, setAnalytics] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, healthRes] = await Promise.all([
        superAdminService.getAnalytics(),
        superAdminService.getHealth(),
      ]);
      setAnalytics(analyticsRes.data || null);
      setHealth(healthRes.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load platform dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const totals = analytics?.totals || {};

  const quickActions = [
    {
      title: 'Manage Universities',
      description: 'Onboard, edit, and activate/suspend university tenants',
      icon: PlusCircle,
      onClick: () => navigate('/app/super-admin/universities'),
    },
    {
      title: 'Platform Users',
      description: 'Manage global users, university admins, and RBAC roles',
      icon: Users,
      onClick: () => navigate('/app/super-admin/users'),
    },
    {
      title: 'System Health',
      description: 'Inspect live MongoDB and Docker execution status',
      icon: Server,
      onClick: () => navigate('/app/super-admin/health'),
    },
    {
      title: 'Platform Analytics',
      description: 'Review real-time platform counts and role distribution',
      icon: BarChart3,
      onClick: () => navigate('/app/super-admin/analytics'),
    },
  ];

  const recentActivities = (analytics?.recentUniversities || []).map((uni) => ({
    icon: Building2,
    description: `${uni.name} (${uni.code}) — ${uni.plan} plan (${uni.status})`,
    time: new Date(uni.createdAt).toLocaleDateString(),
    meta: `Code: ${uni.code}`,
  }));

  return (
    <div className="space-y-6">
      <DashboardHeader
        title={`Platform Control, ${user?.name?.split(' ')[0] || 'Admin'}`}
        subtitle="Global multi-tenant operations, university provisioning, and live infrastructure telemetry"
        badge="SUPER ADMIN"
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button size="sm" onClick={() => navigate('/app/super-admin/settings')} className="gap-1.5">
              <Settings className="h-3.5 w-3.5" />
              <span>Config</span>
            </Button>
          </div>
        }
      />

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Universities"
          value={loading ? '—' : String(totals.universities ?? 0)}
          subtext={`${totals.activeUniversities ?? 0} Active tenants`}
          icon={Building2}
        />
        <StatCard
          label="Platform Users"
          value={loading ? '—' : String(totals.users ?? 0)}
          subtext={`${totals.teachers ?? 0} Teachers · ${totals.students ?? 0} Students`}
          icon={Users}
        />
        <StatCard
          label="Courses & Exams"
          value={loading ? '—' : `${totals.courses ?? 0} / ${totals.exams ?? 0}`}
          subtext={`${totals.submissions ?? 0} Assignment submissions`}
          icon={BookOpen}
        />
        <StatCard
          label="System Health"
          value={loading ? '—' : (health?.status || 'UNKNOWN')}
          subtext={
            health?.subsystems?.find((s) => s.name.includes('Docker'))?.status === 'OPERATIONAL'
              ? 'DB & Docker Ready'
              : 'DB Ready · Docker Unavailable'
          }
          icon={Activity}
        />
      </div>

      <QuickActions actions={quickActions} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RecentActivity
          title="Recently Onboarded Universities"
          items={recentActivities}
          emptyMessage="No universities onboarded yet."
        />
        <RecentActivity
          title="Live Subsystem Status"
          items={(health?.subsystems || []).map((sub) => ({
            icon: Server,
            description: `${sub.name}: ${sub.status}`,
            time: health?.environment || '',
            meta: sub.details,
          }))}
          emptyMessage="Health telemetry unavailable."
        />
      </div>
    </div>
  );
}
