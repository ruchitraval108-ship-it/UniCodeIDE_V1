import { apiClient, API_BASE_URL, getStoredToken } from './api';

export const lmsService = {
  // --- Departments ---
  async getDepartments(params = {}) {
    const query = new URLSearchParams(params).toString();
    const endpoint = `/departments${query ? `?${query}` : ''}`;
    return apiClient(endpoint);
  },

  async getDepartment(id) {
    return apiClient(`/departments/${id}`);
  },

  async createDepartment(data) {
    return apiClient('/departments', {
      method: 'POST',
      body: data,
    });
  },

  async updateDepartment(id, data) {
    return apiClient(`/departments/${id}`, {
      method: 'PUT',
      body: data,
    });
  },

  async deleteDepartment(id) {
    return apiClient(`/departments/${id}`, {
      method: 'DELETE',
    });
  },

  // --- Courses ---
  async getCourses(params = {}) {
    const query = new URLSearchParams(params).toString();
    const endpoint = `/courses${query ? `?${query}` : ''}`;
    return apiClient(endpoint);
  },

  async getTeacherCourses(params = {}) {
    return this.getCourses({ myCourses: 'true', ...params });
  },

  async getCourse(id) {
    return apiClient(`/courses/${id}`);
  },

  async createCourse(data) {
    return apiClient('/courses', {
      method: 'POST',
      body: data,
    });
  },

  async updateCourse(id, data) {
    return apiClient(`/courses/${id}`, {
      method: 'PUT',
      body: data,
    });
  },

  async updateCourseStatus(id, status) {
    return apiClient(`/courses/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },

  async deleteCourse(id) {
    return apiClient(`/courses/${id}`, {
      method: 'DELETE',
    });
  },

  // --- Curriculum & Modules & Lessons ---
  async getCourseCurriculum(courseId) {
    return apiClient(`/courses/${courseId}/curriculum`);
  },

  async createModule(courseId, data) {
    return apiClient(`/courses/${courseId}/modules`, {
      method: 'POST',
      body: data,
    });
  },

  async updateModule(moduleId, data) {
    return apiClient(`/modules/${moduleId}`, {
      method: 'PUT',
      body: data,
    });
  },

  async deleteModule(moduleId) {
    return apiClient(`/modules/${moduleId}`, {
      method: 'DELETE',
    });
  },

  async createLesson(moduleId, data) {
    return apiClient(`/modules/${moduleId}/lessons`, {
      method: 'POST',
      body: data,
    });
  },

  async getLesson(lessonId) {
    return apiClient(`/lessons/${lessonId}`);
  },

  async updateLesson(lessonId, data) {
    return apiClient(`/lessons/${lessonId}`, {
      method: 'PUT',
      body: data,
    });
  },

  async deleteLesson(lessonId) {
    return apiClient(`/lessons/${lessonId}`, {
      method: 'DELETE',
    });
  },

  uploadLessonResource(lessonId, { file, title, description, status, resourceId, onProgress }) {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      if (title !== undefined) formData.append('title', title);
      if (description !== undefined) formData.append('description', description);
      if (status !== undefined) formData.append('status', status);
      if (resourceId) formData.append('resourceId', resourceId);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/lessons/${lessonId}/resources/upload`);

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

      xhr.onerror = () => reject(new Error('Network error while uploading file'));
      xhr.ontimeout = () => reject(new Error('Upload timed out'));
      xhr.send(formData);
    });
  },

  async presignLessonResourceUpload(lessonId, data) {
    return apiClient(`/lessons/${lessonId}/resources/presign-upload`, {
      method: 'POST',
      body: data,
    });
  },

  async confirmLessonResourceUpload(lessonId, data) {
    return apiClient(`/lessons/${lessonId}/resources/confirm-upload`, {
      method: 'POST',
      body: data,
    });
  },

  async getLessonResourceDownloadUrl(lessonId, resourceId, { inline = false } = {}) {
    const query = inline ? '?inline=true' : '';
    return apiClient(`/lessons/${lessonId}/resources/${resourceId}/download${query}`);
  },

  async getLessonResourceContent(lessonId, resourceId) {
    return apiClient(`/lessons/${lessonId}/resources/${resourceId}/content`);
  },

  async deleteLessonResource(lessonId, resourceId) {
    return apiClient(`/lessons/${lessonId}/resources/${resourceId}`, {
      method: 'DELETE',
    });
  },

  // --- Enrollment & Progress ---
  async enrollInCourse(courseId) {
    return apiClient(`/courses/${courseId}/enroll`, {
      method: 'POST',
    });
  },

  async unenrollFromCourse(courseId) {
    return apiClient(`/courses/${courseId}/unenroll`, {
      method: 'DELETE',
    });
  },

  async getMyEnrolledCourses(status = 'ACTIVE') {
    return apiClient(`/enrollments/my-courses?status=${status}`);
  },

  async getCourseStudents(courseId) {
    return apiClient(`/courses/${courseId}/students`);
  },

  async toggleLessonProgress(lessonId, completed) {
    return apiClient(`/lessons/${lessonId}/progress`, {
      method: 'PATCH',
      body: completed !== undefined ? { completed } : {},
    });
  },

  // --- LMS Role Stats ---
  async getLMSStats() {
    return apiClient('/lms/stats');
  },
};
