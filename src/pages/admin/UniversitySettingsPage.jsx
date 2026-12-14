import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { universityService } from '../../services/universityService';
import {
  Settings,
  Save,
  CheckCircle2,
  Building2,
  Network,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export default function UniversitySettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const [universityCode, setUniversityCode] = useState('');
  const [platformPlan, setPlatformPlan] = useState('');
  const [platformStatus, setPlatformStatus] = useState('');

  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [website, setWebsite] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [allowStudentSelfSignup, setAllowStudentSelfSignup] = useState(true);
  const [labSubnet, setLabSubnet] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await universityService.getSettings();
      const u = res.data?.university;
      if (u) {
        setUniversityCode(u.code || '');
        setPlatformPlan(u.plan || '');
        setPlatformStatus(u.status || '');
        setName(u.name || '');
        setDomain(u.domain || '');
        setPhone(u.phone || '');
        setAddress(u.address || '');
        setWebsite(u.website || '');
        setContactPerson(u.contactPerson || '');
        setAllowStudentSelfSignup(u.settings?.allowStudentSelfSignup !== false);
        setLabSubnet(u.settings?.labSubnet || '');
      }
    } catch (err) {
      setError(err.message || 'Failed to load university settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await universityService.updateSettings({
        name,
        domain,
        phone,
        address,
        website,
        contactPerson,
        settings: {
          allowStudentSelfSignup,
          labSubnet,
        },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Settings className="h-6 w-6 text-primary" />
            <span>Campus & Institution Settings</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Configure university domain policies, campus computer lab networks, and institutional identity.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={loadSettings} disabled={loading} className="gap-1.5 self-start">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Reload</span>
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {saved && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Institution settings saved to database!</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider font-mono flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <span>Institution Profile</span>
            </h3>
            <span className="text-[11px] font-mono text-muted-foreground">
              Code: {universityCode || '—'} · Plan: {platformPlan || '—'} · Status: {platformStatus || '—'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">University Legal Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-card text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">Authorized Email Domain</label>
              <input
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="meridian.edu"
                className="w-full px-3 py-2 rounded-lg border border-border bg-card text-foreground font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">Contact Person</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-card text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-card text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">Website</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-card text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-card text-foreground"
              />
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider font-mono flex items-center gap-2 border-b border-border pb-3">
            <Network className="h-4 w-4 text-primary" />
            <span>Enrollment & Lab Network Policies</span>
          </h3>

          <div className="space-y-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowStudentSelfSignup}
                onChange={(e) => setAllowStudentSelfSignup(e.target.checked)}
              />
              <span className="font-medium text-foreground">Allow student self-registration with university code</span>
            </label>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">Campus Lab CIDR Subnet Whitelist</label>
              <input
                type="text"
                value={labSubnet}
                onChange={(e) => setLabSubnet(e.target.value)}
                placeholder="10.14.0.0/16"
                className="w-full font-mono px-3 py-2 rounded-lg border border-border bg-card text-foreground"
              />
            </div>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={saving || loading} className="gap-2">
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
