import { apiClient, API_BASE_URL, getStoredToken } from './api';

export const assignmentService = {
  async getAssignments(params = {}) {
    const query = new URLSearchParams(params).toString();
    const endpoint = `/assignments${query ? `?${query}` : ''}`;
    return apiClient(endpoint);
  },

  async getAssignment(id) {
    return apiClient(`/assignments/${id}`);
  },

  async createAssignment(data) {
    return apiClient('/assignments', {
      method: 'POST',
      body: data,
    });
  },

  async updateAssignment(id, data) {
    return apiClient(`/assignments/${id}`, {
      method: 'PUT',
      body: data,
    });
  },

  async updateAssignmentStatus(id, status) {
    return apiClient(`/assignments/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },

  async deleteAssignment(id) {
    return apiClient(`/assignments/${id}`, {
      method: 'DELETE',
    });
  },

  async getLabProgress(id) {
    return apiClient(`/assignments/${id}/lab-progress`);
  },

  uploadAssignmentResource(assignmentId, { file, title, description, status, resourceId, onProgress }) {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      if (title !== undefined) formData.append('title', title);
      if (description !== undefined) formData.append('description', description);
      if (status !== undefined) formData.append('status', status);
      if (resourceId) formData.append('resourceId', resourceId);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/assignments/${assignmentId}/resources/upload`);

      const token = getStoredToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      if (xhr.upload && typeof onProgress === 'function') {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
      }

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            const err = new Error(data.message || `Upload failed with status ${xhr.status}`);
            err.status = xhr.status;
            reject(err);
          }
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading attachment'));
      xhr.ontimeout = () => reject(new Error('Attachment upload timed out'));
      xhr.send(formData);
    });
  },

  async presignAssignmentResourceUpload(assignmentId, data) {
    return apiClient(`/assignments/${assignmentId}/resources/presign-upload`, {
      method: 'POST',
      body: data,
    });
  },

  async confirmAssignmentResourceUpload(assignmentId, data) {
    return apiClient(`/assignments/${assignmentId}/resources/confirm-upload`, {
      method: 'POST',
      body: data,
    });
  },

  async updateAssignmentResource(assignmentId, resourceId, data) {
    return apiClient(`/assignments/${assignmentId}/resources/${resourceId}`, {
      method: 'PATCH',
      body: data,
    });
  },

  async getAssignmentResourceDownloadUrl(assignmentId, resourceId, { inline = false } = {}) {
    const query = inline ? '?inline=true' : '';
    return apiClient(`/assignments/${assignmentId}/resources/${resourceId}/download${query}`);
  },

  async getAssignmentResourceContent(assignmentId, resourceId) {
    return apiClient(`/assignments/${assignmentId}/resources/${resourceId}/content`);
  },

  async deleteAssignmentResource(assignmentId, resourceId) {
    return apiClient(`/assignments/${assignmentId}/resources/${resourceId}`, {
      method: 'DELETE',
    });
  },
};
