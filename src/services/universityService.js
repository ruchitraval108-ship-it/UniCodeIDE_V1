import { apiClient } from './api';

export const universityService = {
  getTeachers: async (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
    });
    const query = qs.toString();
    return apiClient.get(`/university/teachers${query ? `?${query}` : ''}`);
  },
  createTeacher: async (payload) => apiClient.post('/university/teachers', payload),
  updateTeacher: async (id, payload) => apiClient.patch(`/university/teachers/${id}`, payload),

  getStudents: async (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
    });
    const query = qs.toString();
    return apiClient.get(`/university/students${query ? `?${query}` : ''}`);
  },
  createStudent: async (payload) => apiClient.post('/university/students', payload),
  updateStudent: async (id, payload) => apiClient.patch(`/university/students/${id}`, payload),
  importStudentsCsv: async (rows, dryRun = true) =>
    apiClient.post('/university/students/import', { rows, dryRun }),

  getReports: async () => apiClient.get('/university/reports'),
  getSettings: async () => apiClient.get('/university/settings'),
  updateSettings: async (payload) => apiClient.patch('/university/settings', payload),
};
