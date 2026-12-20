import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Box, Button } from '@mui/material'
import { useAuth } from '../context/AuthContext.jsx'
import { ErrorState, LoadingSpinner } from '../components/common/Feedback.jsx'
import { homeFor } from '../utils/constants.js'

const loginFor = (pathname) => {
  const area = pathname.split('/')[1]
  return area === 'faculty' || area === 'admin' ? `/login/${area}` : '/login/student'
}

/** Client-side guards are for navigation only; the API enforces permissions. */
export default function ProtectedRoute({ roles, organiser, scanner }) {
  const { user, loading, error, retry, logout, isOrganiser, clubsFailed } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingSpinner label="Restoring your session…" />
  if (error) {
    return <Box sx={{ p: 3 }}><ErrorState error={error} onRetry={retry} /><Button onClick={logout}>Sign out</Button></Box>
  }
  if (!user) return <Navigate to={loginFor(location.pathname)} replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />
  if (organiser && !isOrganiser) {
    if (clubsFailed) return <Box sx={{ p: 3 }}><ErrorState error={{ message: 'Your clubs could not be loaded.' }} onRetry={retry} /></Box>
    return <Navigate to="/student/clubs" replace />
  }
  if (scanner && user.role === 'faculty') return <Navigate to="/faculty" replace />
  return <Outlet />
}
