import { apiClient } from './api';

export const academicService = {
  // Academic Sessions
  getSessions: async (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiClient.get(`/academic/sessions${qs ? `?${qs}` : ''}`);
  },
  createSession: async (payload) => apiClient.post('/academic/sessions', payload),
  updateSession: async (id, payload) => apiClient.patch(`/academic/sessions/${id}`, payload),

  // Semesters
  getSemesters: async (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiClient.get(`/academic/semesters${qs ? `?${qs}` : ''}`);
  },
  createSemester: async (payload) => apiClient.post('/academic/semesters', payload),
  updateSemester: async (id, payload) => apiClient.patch(`/academic/semesters/${id}`, payload),

  // Subjects
  getSubjects: async (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiClient.get(`/academic/subjects${qs ? `?${qs}` : ''}`);
  },
  createSubject: async (payload) => apiClient.post('/academic/subjects', payload),
  updateSubject: async (id, payload) => apiClient.patch(`/academic/subjects/${id}`, payload),

  // Batches
  getBatches: async (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
    });
    const query = qs.toString();
    return apiClient.get(`/academic/batches${query ? `?${query}` : ''}`);
  },
  createBatch: async (payload) => apiClient.post('/academic/batches', payload),
  updateBatch: async (id, payload) => apiClient.patch(`/academic/batches/${id}`, payload),
  getBatchStudents: async (id) => apiClient.get(`/academic/batches/${id}/students`),
};
