import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { superAdminService } from '../../services/superAdminService';
import {
  Building2,
  Search,
  Plus,
  RefreshCw,
  AlertCircle,
  Edit3,
  Eye,
  X,
  CheckCircle2,
  Ban,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  SUSPENDED: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
  TRIAL: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
};

const EMPTY_FORM = {
  name: '',
  code: '',
  email: '',
  domain: '',
  phone: '',
  address: '',
  website: '',
  contactPerson: '',
  plan: 'STARTER',
  status: 'ACTIVE',
};

export default function SuperAdminUniversitiesPage() {
  const [universities, setUniversities] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingUni, setEditingUni] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [detailUni, setDetailUni] = useState(null);

  const fetchUniversities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.getUniversities({
        search: searchTerm.trim(),
        status: statusFilter,
        page,
        limit: 10,
      });
      setUniversities(res.data?.universities || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load universities');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter, page]);

  useEffect(() => {
    fetchUniversities();
  }, [fetchUniversities]);

  const openCreateModal = () => {
    setEditingUni(null);
    setFormData(EMPTY_FORM);
    setShowFormModal(true);
  };

  const openEditModal = (uni) => {
    setEditingUni(uni);
    setFormData({
      name: uni.name || '',
      code: uni.code || '',
      email: uni.email || '',
      domain: uni.domain || '',
      phone: uni.phone || '',
      address: uni.address || '',
      website: uni.website || '',
      contactPerson: uni.contactPerson || '',
      plan: uni.plan || 'STARTER',
      status: uni.status || 'ACTIVE',
    });
    setShowFormModal(true);
  };

  const handleViewDetails = async (uniId) => {
    try {
      const res = await superAdminService.getUniversityById(uniId);
      setDetailUni(res.data?.university || null);
    } catch (err) {
      setError(err.message || 'Failed to load university details');
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      if (editingUni) {
        await superAdminService.updateUniversity(editingUni._id, formData);
        setSuccessMsg(`University "${formData.name}" updated successfully.`);
      } else {
        await superAdminService.createUniversity(formData);
        setSuccessMsg(`University "${formData.name}" provisioned successfully.`);
      }
      setShowFormModal(false);
      await fetchUniversities();
    } catch (err) {
      setError(err.message || 'Failed to save university');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (uni) => {
    const nextStatus = uni.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const actionLabel = nextStatus === 'SUSPENDED' ? 'suspend' : 'activate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} "${uni.name}" (${uni.code})?`)) {
      return;
    }
    setError('');
    setSuccessMsg('');
    try {
      await superAdminService.updateUniversityStatus(uni._id, nextStatus);
      setSuccessMsg(`University "${uni.name}" status changed to ${nextStatus}.`);
      await fetchUniversities();
    } catch (err) {
      setError(err.message || 'Failed to update university status');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Building2 className="h-6 w-6 text-primary" />
            <span>Onboarded Universities & Tenants</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Global multi-tenant oversight, institutional provisioning, domain isolation, and license tiers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchUniversities} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button size="sm" className="gap-2" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            <span>Provision New Tenant</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search tenants by name, code or domain..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="TRIAL">TRIAL</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">University Tenant</th>
                <th className="px-5 py-3 font-semibold">Tenant Code</th>
                <th className="px-5 py-3 font-semibold">Domain / Email</th>
                <th className="px-5 py-3 font-semibold">Plan</th>
                <th className="px-5 py-3 font-semibold">Users (T / S)</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">
                    Loading university tenants from database...
                  </td>
                </tr>
              ) : universities.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">
                    No universities found matching your criteria.
                  </td>
                </tr>
              ) : (
                universities.map((u) => (
                  <tr key={u._id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">{u.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        Updated {new Date(u.updatedAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono font-bold text-primary">{u.code}</td>
                    <td className="px-5 py-3.5 font-mono text-muted-foreground">
                      <div>{u.domain || '—'}</div>
                      <div className="text-[11px]">{u.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-semibold">
                        {u.plan}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono">
                      {u.counts?.users || 0} ({u.counts?.teachers || 0}T / {u.counts?.students || 0}S)
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                          STATUS_BADGE[u.status] || STATUS_BADGE.ACTIVE
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => handleViewDetails(u._id)} title="View Details">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(u)} title="Edit University">
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleStatus(u)}
                        title={u.status === 'ACTIVE' ? 'Suspend University' : 'Activate University'}
                      >
                        {u.status === 'ACTIVE' ? (
                          <Ban className="h-3.5 w-3.5 text-rose-500" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        )}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-border text-xs text-muted-foreground">
            <span>
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {editingUni ? `Edit University (${editingUni.code})` : 'Provision New University Tenant'}
              </h2>
              <button onClick={() => setShowFormModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">University Name *</label>
                  <input
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Tenant Code *</label>
                  <input
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. MERIDIAN"
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Official Email *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Domain</label>
                  <input
                    value={formData.domain}
                    onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                    placeholder="meridian.edu"
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Contact Person</label>
                  <input
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Phone</label>
                  <input
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Website</label>
                  <input
                    value={formData.website}
                    onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                    placeholder="https://meridian.edu"
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Plan</label>
                  <select
                    value={formData.plan}
                    onChange={(e) => setFormData({ ...formData, plan: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                  >
                    <option value="STARTER">STARTER</option>
                    <option value="PROFESSIONAL">PROFESSIONAL</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Address</label>
                <input
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowFormModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Saving...' : editingUni ? 'Save Changes' : 'Create University'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Details Modal */}
      {detailUni && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">{detailUni.name}</h2>
              <button onClick={() => setDetailUni(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-muted-foreground">Code:</span> <span className="font-mono font-bold">{detailUni.code}</span></div>
              <div><span className="text-muted-foreground">Status:</span> <span className="font-mono font-bold">{detailUni.status}</span></div>
              <div><span className="text-muted-foreground">Email:</span> {detailUni.email}</div>
              <div><span className="text-muted-foreground">Domain:</span> {detailUni.domain || '—'}</div>
              <div><span className="text-muted-foreground">Contact:</span> {detailUni.contactPerson || '—'}</div>
              <div><span className="text-muted-foreground">Phone:</span> {detailUni.phone || '—'}</div>
              <div><span className="text-muted-foreground">Plan:</span> {detailUni.plan}</div>
              <div><span className="text-muted-foreground">Website:</span> {detailUni.website || '—'}</div>
              <div className="col-span-2"><span className="text-muted-foreground">Address:</span> {detailUni.address || '—'}</div>
              <div><span className="text-muted-foreground">Users:</span> {detailUni.counts?.users || 0}</div>
              <div><span className="text-muted-foreground">Teachers / Students:</span> {detailUni.counts?.teachers || 0} / {detailUni.counts?.students || 0}</div>
              <div><span className="text-muted-foreground">Departments:</span> {detailUni.counts?.departments || 0}</div>
              <div><span className="text-muted-foreground">Courses:</span> {detailUni.counts?.courses || 0}</div>
              <div><span className="text-muted-foreground">Created:</span> {new Date(detailUni.createdAt).toLocaleString()}</div>
              <div><span className="text-muted-foreground">Updated:</span> {new Date(detailUni.updatedAt).toLocaleString()}</div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
