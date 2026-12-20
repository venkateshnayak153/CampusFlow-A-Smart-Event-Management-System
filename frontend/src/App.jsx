import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import PublicLayout from './layouts/PublicLayout.jsx'
import DashboardLayout from './layouts/DashboardLayout.jsx'
import ProtectedRoute from './routes/ProtectedRoute.jsx'
import { LoadingSpinner } from './components/common/Feedback.jsx'
import { useAuth } from './context/AuthContext.jsx'

import LandingPage from './pages/public/LandingPage.jsx'
import AboutPage from './pages/public/AboutPage.jsx'
import NotFoundPage from './pages/public/NotFoundPage.jsx'
import LoginPage from './pages/auth/LoginPage.jsx'
import RegisterPage from './pages/auth/RegisterPage.jsx'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.jsx'
import ResetPasswordPage from './pages/auth/ResetPasswordPage.jsx'
import ExploreEventsPage from './pages/shared/ExploreEventsPage.jsx'
import EventDetailsPage from './pages/shared/EventDetailsPage.jsx'

// Dashboard pages are split out so public visitors do not download them.
const StudentDashboard = lazy(() => import('./pages/student/StudentDashboard.jsx'))
const MyRegistrationsPage = lazy(() => import('./pages/student/MyRegistrationsPage.jsx'))
const TicketsPage = lazy(() => import('./pages/student/TicketsPage.jsx'))
const ClubsPage = lazy(() => import('./pages/student/ClubsPage.jsx'))
const OrganiserDashboard = lazy(() => import('./pages/organiser/OrganiserDashboard.jsx'))
const EventFormPage = lazy(() => import('./pages/organiser/EventFormPage.jsx'))
const SchedulingPage = lazy(() => import('./pages/organiser/SchedulingPage.jsx'))
const MyEventsPage = lazy(() => import('./pages/organiser/MyEventsPage.jsx'))
const ManageEventPage = lazy(() => import('./pages/organiser/ManageEventPage.jsx'))
const RegistrationsPage = lazy(() => import('./pages/organiser/RegistrationsPage.jsx'))
const AnalyticsPage = lazy(() => import('./pages/organiser/AnalyticsPage.jsx'))
const FacultyDashboard = lazy(() => import('./pages/faculty/FacultyDashboard.jsx'))
const FacultyClubsPage = lazy(() => import('./pages/faculty/ClubsPage.jsx'))
const ApprovalListPage = lazy(() => import('./pages/faculty/ApprovalListPage.jsx'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'))
const ClubVerificationPage = lazy(() => import('./pages/admin/ClubVerificationPage.jsx'))
const UserManagementPage = lazy(() => import('./pages/admin/UserManagementPage.jsx'))
const EventManagementPage = lazy(() => import('./pages/admin/EventManagementPage.jsx'))
const VenuesPage = lazy(() => import('./pages/admin/VenuesPage.jsx'))
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage.jsx'))
const ProposalPage = lazy(() => import('./pages/shared/ProposalPage.jsx'))
const ProfilePage = lazy(() => import('./pages/shared/ProfilePage.jsx'))
const NotificationsPage = lazy(() => import('./pages/shared/NotificationsPage.jsx'))
const ScannerPage = lazy(() => import('./pages/shared/ScannerPage.jsx'))

// Inline so each area declares its routes in one place.
const shared = (area) => [
  <Route key="n" path="notifications" element={<NotificationsPage area={area} />} />,
  <Route key="p" path="profile" element={<ProfilePage area={area} />} />,
]

function ScannerLayout() {
  const { user, isOrganiser } = useAuth()
  const area = user.role === 'admin' ? 'admin' : isOrganiser ? 'organiser' : 'student'
  return <DashboardLayout area={area} />
}

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="events" element={<ExploreEventsPage isPublic />} />
          <Route path="events/:id" element={<EventDetailsPage isPublic />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="login/:role" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="register/:role" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password/:token" element={<ResetPasswordPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<ProtectedRoute roles={['student', 'volunteer']} />}>
          <Route path="student" element={<DashboardLayout area="student" />}>
            <Route index element={<StudentDashboard />} />
            <Route path="events" element={<ExploreEventsPage />} />
            <Route path="events/:id" element={<EventDetailsPage />} />
            <Route path="registrations" element={<MyRegistrationsPage />} />
            <Route path="tickets" element={<TicketsPage />} />
            <Route path="clubs" element={<ClubsPage />} />
            {shared('student')}
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['student']} organiser />}>
          <Route path="organiser" element={<DashboardLayout area="organiser" />}>
            <Route index element={<OrganiserDashboard />} />
            <Route path="create" element={<EventFormPage />} />
            <Route path="events" element={<MyEventsPage />} />
            <Route path="events/:id" element={<ManageEventPage />} />
            <Route path="events/:id/edit" element={<EventFormPage />} />
            <Route path="schedule" element={<SchedulingPage />} />
            <Route path="registrations" element={<RegistrationsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            {shared('organiser')}
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['faculty']} />}>
          <Route path="faculty" element={<DashboardLayout area="faculty" />}>
            <Route index element={<FacultyDashboard />} />
            <Route path="pending" element={<ApprovalListPage mode="pending" />} />
            <Route path="approved" element={<ApprovalListPage mode="approved" />} />
            <Route path="history" element={<ApprovalListPage mode="history" />} />
            <Route path="clubs" element={<FacultyClubsPage />} />
            <Route path="proposals/:id" element={<ProposalPage area="faculty" />} />
            {shared('faculty')}
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="admin" element={<DashboardLayout area="admin" />}>
            <Route index element={<AdminDashboard />} />
            <Route path="clubs" element={<ClubVerificationPage />} />
            <Route path="users" element={<UserManagementPage />} />
            <Route path="events" element={<EventManagementPage />} />
            <Route path="events/:id" element={<ProposalPage area="admin" />} />
            <Route path="venues" element={<VenuesPage />} />
            <Route path="audit" element={<AuditLogPage />} />
            {shared('admin')}
          </Route>
        </Route>

        <Route element={<ProtectedRoute scanner />}>
          <Route path="scanner" element={<ScannerLayout />}>
            <Route index element={<ScannerPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
