import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { superAdminService } from '../../services/superAdminService';
import {
  Users,
  Search,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  Ban,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  INACTIVE: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
  PENDING: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
};

const EMPTY_USER_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'UNIVERSITY_ADMIN',
  universityId: '',
  department: '',
  status: 'ACTIVE',
};

export default function SuperAdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [universities, setUniversities] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [universityFilter, setUniversityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState(EMPTY_USER_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [detailUser, setDetailUser] = useState(null);

  const fetchUniversitiesDropdown = useCallback(async () => {
    try {
      const res = await superAdminService.getUniversities({ limit: 100 });
      setUniversities(res.data?.universities || []);
    } catch {
      // Non-fatal for filter dropdown
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.getUsers({
        search: searchTerm.trim(),
        role: roleFilter,
        universityId: universityFilter,
        status: statusFilter,
        page,
        limit: 15,
      });
      setUsers(res.data?.users || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load platform users');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, roleFilter, universityFilter, statusFilter, page]);

  useEffect(() => {
    fetchUniversitiesDropdown();
  }, [fetchUniversitiesDropdown]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormData({
      ...EMPTY_USER_FORM,
      universityId: universities[0]?._id || '',
    });
    setShowModal(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setFormData({
      name: u.name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'UNIVERSITY_ADMIN',
      universityId: u.universityId?._id || '',
      department: u.department || '',
      status: u.status || 'ACTIVE',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      if (editingUser) {
        const payload = {
          name: formData.name,
          department: formData.department,
        };
        if (editingUser.role !== 'SUPER_ADMIN') {
          payload.role = formData.role;
          payload.universityId = formData.universityId;
        }
        await superAdminService.updateUser(editingUser._id, payload);
        setSuccessMsg(`User "${formData.name}" updated.`);
      } else {
        await superAdminService.createUser(formData);
        setSuccessMsg(`User "${formData.name}" created.`);
      }
      setShowModal(false);
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Failed to save user');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (!window.confirm(`Set "${u.name}" (${u.email}) status to ${nextStatus}?`)) return;
    setError('');
    setSuccessMsg('');
    try {
      await superAdminService.updateUserStatus(u._id, nextStatus);
      setSuccessMsg(`User "${u.name}" is now ${nextStatus}.`);
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Failed to update user status');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Users className="h-6 w-6 text-primary" />
            <span>Global Users & Role Access</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Platform-wide cross-tenant user accounts, RBAC role assignments, and university bindings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchUsers} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button size="sm" onClick={openCreateModal} className="gap-2">
            <Plus className="h-4 w-4" />
            <span>Invite / Create User</span>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by name, email..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
        >
          <option value="">All Roles</option>
          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
          <option value="UNIVERSITY_ADMIN">UNIVERSITY_ADMIN</option>
          <option value="TEACHER">TEACHER</option>
          <option value="STUDENT">STUDENT</option>
        </select>

        <select
          value={universityFilter}
          onChange={(e) => {
            setUniversityFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
        >
          <option value="">All Universities</option>
          {universities.map((uni) => (
            <option key={uni._id} value={uni._id}>
              {uni.name} ({uni.code})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
          <option value="PENDING">PENDING</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-mono uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">User</th>
                <th className="px-5 py-3 font-semibold">Assigned Role</th>
                <th className="px-5 py-3 font-semibold">Tenant Organization</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">
                    Loading platform users from database...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">
                    No users found matching your filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u._id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">{u.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{u.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-semibold">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {u.universityId ? `${u.universityId.name} (${u.universityId.code})` : 'Global Platform'}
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
                      <Button variant="ghost" size="sm" onClick={() => setDetailUser(u)} title="View Details">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(u)} title="Edit User">
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      {u.role !== 'SUPER_ADMIN' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleStatus(u)}
                          title={u.status === 'ACTIVE' ? 'Deactivate User' : 'Activate User'}
                        >
                          {u.status === 'ACTIVE' ? (
                            <Ban className="h-3.5 w-3.5 text-rose-500" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          )}
                        </Button>
                      )}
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
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
            </span>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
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

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {editingUser ? `Edit User (${editingUser.email})` : 'Create / Invite Platform User'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Full Name *</label>
                <input
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                />
              </div>

              {!editingUser && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Initial Password (min 8 chars) *</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                    />
                  </div>
                </>
              )}

              {(!editingUser || editingUser.role !== 'SUPER_ADMIN') && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Role *</label>
                    <select
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                    >
                      <option value="UNIVERSITY_ADMIN">UNIVERSITY_ADMIN</option>
                      <option value="TEACHER">TEACHER</option>
                      <option value="STUDENT">STUDENT</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Assigned University *</label>
                    <select
                      required
                      value={formData.universityId}
                      onChange={(e) => setFormData({ ...formData, universityId: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                    >
                      <option value="">Select University...</option>
                      {universities.map((uni) => (
                        <option key={uni._id} value={uni._id}>
                          {uni.name} ({uni.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block font-medium mb-1">Department</label>
                <input
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-border bg-background text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Saving...' : editingUser ? 'Save Changes' : 'Create User'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">{detailUser.name}</h2>
              <button onClick={() => setDetailUser(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div><span className="text-muted-foreground">Email:</span> {detailUser.email}</div>
            <div><span className="text-muted-foreground">Role:</span> {detailUser.role}</div>
            <div><span className="text-muted-foreground">University:</span> {detailUser.universityId?.name || 'Global Platform'}</div>
            <div><span className="text-muted-foreground">Department:</span> {detailUser.department || '—'}</div>
            <div><span className="text-muted-foreground">Status:</span> {detailUser.status}</div>
            <div><span className="text-muted-foreground">Last Login:</span> {detailUser.lastLoginAt ? new Date(detailUser.lastLoginAt).toLocaleString() : 'Never'}</div>
            <div><span className="text-muted-foreground">Created:</span> {new Date(detailUser.createdAt).toLocaleString()}</div>
          </Card>
        </div>
      )}
    </div>
  );
}
