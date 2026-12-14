import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { ROLES } from './auth/roles';
import { getDefaultDashboardRoute } from './auth/authUtils';

// Layouts & Primary Landing Page (kept eager for instant first paint on '/')
import PublicLayout from './layouts/PublicLayout';
import Home from './pages/public/Home';
import { ServerError, Unauthorized, NotFound } from './pages/errors/NotFound';

const AuthenticatedLayout = lazy(() => import('./layouts/AuthenticatedLayout'));

// Helper for named exports with React.lazy
const lazyNamed = (importer, exportName) =>
  lazy(() => importer().then((m) => ({ default: m[exportName] })));

// Public Pages
const About = lazy(() => import('./pages/public/About'));
const Contact = lazy(() => import('./pages/public/Contact'));
const Features = lazy(() => import('./pages/public/Features'));
const Pricing = lazy(() => import('./pages/public/Pricing'));
const Docs = lazy(() => import('./pages/public/Docs'));
const FAQ = lazy(() => import('./pages/public/FAQ'));

// Auth Pages
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));

// Role Dashboards
const SuperAdminDashboard = lazy(() => import('./pages/dashboard/SuperAdminDashboard'));
const UniversityAdminDashboard = lazy(() => import('./pages/dashboard/UniversityAdminDashboard'));
const TeacherDashboard = lazy(() => import('./pages/dashboard/TeacherDashboard'));
const StudentDashboard = lazy(() => import('./pages/dashboard/StudentDashboard'));

// LMS Pages
const DepartmentManagement = lazy(() => import('./pages/lms/admin/DepartmentManagement'));
const CourseManagement = lazy(() => import('./pages/lms/admin/CourseManagement'));
const CourseDetailsAdmin = lazy(() => import('./pages/lms/admin/CourseDetailsAdmin'));
const TeacherCourseList = lazy(() => import('./pages/lms/teacher/TeacherCourseList'));
const CourseBuilder = lazy(() => import('./pages/lms/teacher/CourseBuilder'));
const StudentCourseList = lazy(() => import('./pages/lms/student/StudentCourseList'));
const StudentCourseDetail = lazy(() => import('./pages/lms/student/StudentCourseDetail'));
const StudentLearningExperience = lazy(() => import('./pages/lms/student/StudentLearningExperience'));

// Assignment & Submission Pages
const TeacherAssignmentList = lazy(() => import('./pages/assignment/teacher/TeacherAssignmentList'));
const TeacherAssignmentEditor = lazy(() => import('./pages/assignment/teacher/TeacherAssignmentEditor'));
const TeacherSubmissionsList = lazy(() => import('./pages/assignment/teacher/TeacherSubmissionsList'));
const TeacherSubmissionReview = lazy(() => import('./pages/assignment/teacher/TeacherSubmissionReview'));
const StudentAssignmentList = lazy(() => import('./pages/assignment/student/StudentAssignmentList'));
const StudentAssignmentWorkspace = lazy(() => import('./pages/assignment/student/StudentAssignmentWorkspace'));
const StudentSubmissionDetail = lazy(() => import('./pages/assignment/student/StudentSubmissionDetail'));
const CloudWorkspacePage = lazyNamed(() => import('./pages/workspace/CloudWorkspacePage'), 'CloudWorkspacePage');

// Examination Pages
const ExamListPage = lazyNamed(() => import('./pages/exams/ExamListPage'), 'ExamListPage');
const ExamBuilderPage = lazyNamed(() => import('./pages/exams/ExamBuilderPage'), 'ExamBuilderPage');
const ExamMonitoringPage = lazyNamed(() => import('./pages/exams/ExamMonitoringPage'), 'ExamMonitoringPage');
const ExamSessionPage = lazyNamed(() => import('./pages/exams/ExamSessionPage'), 'ExamSessionPage');

// Computer Lab Management Pages
const LabManagementPage = lazy(() => import('./pages/admin/LabManagementPage'));
const LabAuditPage = lazy(() => import('./pages/admin/LabAuditPage'));

// Student LMS & Certification Pages
const StudentGradesPage = lazy(() => import('./pages/student/StudentGradesPage'));
const StudentCertificatesPage = lazy(() => import('./pages/student/StudentCertificatesPage'));

// Shared User Profile
const UserProfilePage = lazy(() => import('./pages/profile/UserProfilePage'));

// Teacher Management Pages
const TeacherStudentsPage = lazy(() => import('./pages/teacher/TeacherStudentsPage'));
const TeacherReportsPage = lazy(() => import('./pages/teacher/TeacherReportsPage'));
const TeacherSettingsPage = lazy(() => import('./pages/teacher/TeacherSettingsPage'));

// University Admin Management Pages
const UniversityTeachersPage = lazy(() => import('./pages/admin/UniversityTeachersPage'));
const UniversityStudentsPage = lazy(() => import('./pages/admin/UniversityStudentsPage'));
const UniversityBatchesPage = lazy(() => import('./pages/admin/UniversityBatchesPage'));
const UniversityReportsPage = lazy(() => import('./pages/admin/UniversityReportsPage'));
const UniversitySettingsPage = lazy(() => import('./pages/admin/UniversitySettingsPage'));

// Super Admin Management Pages
const SuperAdminUniversitiesPage = lazy(() => import('./pages/admin/SuperAdminUniversitiesPage'));
const SuperAdminUsersPage = lazy(() => import('./pages/admin/SuperAdminUsersPage'));
const SuperAdminAnalyticsPage = lazy(() => import('./pages/admin/SuperAdminAnalyticsPage'));
const SuperAdminHealthPage = lazy(() => import('./pages/admin/SuperAdminHealthPage'));
const SuperAdminSettingsPage = lazy(() => import('./pages/admin/SuperAdminSettingsPage'));

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
      <div className="flex items-center gap-2.5">
        <span className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Loading UniCodeIDE...</span>
      </div>
    </div>
  );
}

// Redirect /app root to the user's role-specific dashboard
function AppIndexRedirect() {
  const { role } = useAuth();
  return <Navigate to={getDefaultDashboardRoute(role)} replace />;
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <Suspense fallback={<PageLoader />}>
            <Routes>
            {/* Public Website Routes */}
            <Route
              path="/"
              element={
                <PublicLayout>
                  <Home />
                </PublicLayout>
              }
            />
            <Route
              path="/about"
              element={
                <PublicLayout>
                  <About />
                </PublicLayout>
              }
            />
            <Route
              path="/contact"
              element={
                <PublicLayout>
                  <Contact />
                </PublicLayout>
              }
            />
            <Route
              path="/features"
              element={
                <PublicLayout>
                  <Features />
                </PublicLayout>
              }
            />
            <Route
              path="/pricing"
              element={
                <PublicLayout>
                  <Pricing />
                </PublicLayout>
              }
            />
            <Route
              path="/docs"
              element={
                <PublicLayout>
                  <Docs />
                </PublicLayout>
              }
            />
            <Route
              path="/faq"
              element={
                <PublicLayout>
                  <FAQ />
                </PublicLayout>
              }
            />

            {/* Authentication Flow Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Authenticated Protected SaaS Application Routes */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AuthenticatedLayout />
                </ProtectedRoute>
              }
            >
              {/* Index redirect to user role dashboard */}
              <Route index element={<AppIndexRedirect />} />

              {/* Shared Authenticated User Profile */}
              <Route path="profile" element={<UserProfilePage />} />

              {/* Super Admin Protected Routes */}
              <Route
                path="super-admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SuperAdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="super-admin/universities"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SuperAdminUniversitiesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="super-admin/users"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SuperAdminUsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="super-admin/analytics"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SuperAdminAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="super-admin/health"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SuperAdminHealthPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="super-admin/settings"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SuperAdminSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="super-admin/profile"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <UserProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* University Admin Protected Routes */}
              <Route path="univ-admin/*" element={<Navigate to="/app/university-admin/dashboard" replace />} />
              <Route
                path="university-admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN]}>
                    <UniversityAdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/departments"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <DepartmentManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/teachers"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UniversityTeachersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/students"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UniversityStudentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/batches"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UniversityBatchesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/courses"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <CourseManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/courses/:courseId"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <CourseDetailsAdmin />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/labs"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <LabManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/lab-audit"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <LabAuditPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/reports"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UniversityReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/settings"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UniversitySettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="university-admin/profile"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UserProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Teacher Protected Routes */}
              <Route
                path="teacher/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER]}>
                    <TeacherDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/courses"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER]}>
                    <TeacherCourseList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/courses/:courseId/builder"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <CourseBuilder />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/assignments"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherAssignmentList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/assignments/new"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherAssignmentEditor />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/assignments/:assignmentId/edit"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherAssignmentEditor />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/assignments/:assignmentId/submissions"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherSubmissionsList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/submissions"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherSubmissionsList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/submissions/:submissionId"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherSubmissionReview />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/exams"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <ExamListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/exams/new"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <ExamBuilderPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/exams/:examId/edit"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <ExamBuilderPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/exams/:examId/monitoring"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <ExamMonitoringPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/students"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherStudentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/reports"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/settings"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <TeacherSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="teacher/profile"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.TEACHER, ROLES.UNIVERSITY_ADMIN, ROLES.SUPER_ADMIN]}>
                    <UserProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Student Protected Routes */}
              <Route
                path="student/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/courses"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentCourseList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/courses/:courseId"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentCourseDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/courses/:courseId/learn"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentLearningExperience />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/assignments"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentAssignmentList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/assignments/:assignmentId"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentAssignmentWorkspace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/assignments/:assignmentId/workspace"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <CloudWorkspacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/workspace"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <CloudWorkspacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/workspace/:workspaceId"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <CloudWorkspacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/submissions/:submissionId"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentSubmissionDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/exams"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <ExamListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/grades"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentGradesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/certificates"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <StudentCertificatesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="student/profile"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                    <UserProfilePage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Standalone Fullscreen Exam Session Environment */}
            <Route
              path="/app/exam-session/:sessionId"
              element={
                <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                  <ExamSessionPage />
                </ProtectedRoute>
              }
            />

            {/* Dedicated error routes */}
            <Route path="/500" element={<ServerError />} />
            <Route path="/403" element={<Unauthorized />} />

            {/* Catch-all route to display 404 error page */}
            <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </Router>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
