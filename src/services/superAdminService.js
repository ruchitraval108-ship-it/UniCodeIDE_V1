import { apiClient } from './api';

export const superAdminService = {
  getUniversities: async (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.append('search', params.search);
    if (params.status) qs.append('status', params.status);
    if (params.plan) qs.append('plan', params.plan);
    if (params.page) qs.append('page', String(params.page));
    if (params.limit) qs.append('limit', String(params.limit));
    const query = qs.toString();
    return apiClient.get(`/super-admin/universities${query ? `?${query}` : ''}`);
  },

  createUniversity: async (payload) => {
    return apiClient.post('/super-admin/universities', payload);
  },

  getUniversityById: async (id) => {
    return apiClient.get(`/super-admin/universities/${id}`);
  },

  updateUniversity: async (id, payload) => {
    return apiClient.patch(`/super-admin/universities/${id}`, payload);
  },

  updateUniversityStatus: async (id, status) => {
    return apiClient.patch(`/super-admin/universities/${id}/status`, { status });
  },

  getUsers: async (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.append('search', params.search);
    if (params.role) qs.append('role', params.role);
    if (params.universityId) qs.append('universityId', params.universityId);
    if (params.status) qs.append('status', params.status);
    if (params.page) qs.append('page', String(params.page));
    if (params.limit) qs.append('limit', String(params.limit));
    const query = qs.toString();
    return apiClient.get(`/super-admin/users${query ? `?${query}` : ''}`);
  },

  createUser: async (payload) => {
    return apiClient.post('/super-admin/users', payload);
  },

  getUserById: async (id) => {
    return apiClient.get(`/super-admin/users/${id}`);
  },

  updateUser: async (id, payload) => {
    return apiClient.patch(`/super-admin/users/${id}`, payload);
  },

  updateUserStatus: async (id, status) => {
    return apiClient.patch(`/super-admin/users/${id}/status`, { status });
  },

  getAnalytics: async () => apiClient.get('/super-admin/analytics'),
  getHealth: async () => apiClient.get('/super-admin/health'),
  getSettings: async () => apiClient.get('/super-admin/settings'),
};
