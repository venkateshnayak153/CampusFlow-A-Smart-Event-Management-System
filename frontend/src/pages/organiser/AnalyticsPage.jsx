import { Alert, Box } from '@mui/material'
import EventSelector from './EventSelector.jsx'
import { AnalyticsCard, PageHeader } from '../../components/common/Basics.jsx'
import { ErrorState, LoadingSpinner } from '../../components/common/Feedback.jsx'
import { BarCard, DonutCard, LineCard } from '../../components/charts/Charts.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { registrationApi } from '../../services/index.js'
import { isActiveRegistration, toRegistration } from '../../utils/models.js'
import { dateKey } from '../../utils/format.js'

const settle = (p) => p.then((data) => ({ data }), (error) => ({ error }))
const percent = (a, b) => (b > 0 && a !== null ? `${Math.round((a / b) * 100)}%` : null)
const countBy = (list, fn) => Object.entries(list.reduce((acc, x) => {
  const k = fn(x)
  if (k) acc[k] = (acc[k] || 0) + 1
  return acc
}, {})).sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => ({ name, value }))

function Analytics({ event }) {
  const state = useAsync(async () => {
    const [roster, attendance] = await Promise.all([
      settle(registrationApi.roster(event.id)), settle(registrationApi.attendance(event.id)),
    ])
    return { roster, attendance }
  }, [event.id])
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!state.data) return <LoadingSpinner />

  const { roster, attendance } = state.data
  const list = roster.data?.map(toRegistration)
  const counts = attendance.data
  const confirmed = counts?.registered ?? (list ? list.filter((r) => r.status === 'confirmed').length : event.registrationCount)
  const waitlisted = counts?.waitlisted ?? (list ? list.filter((r) => r.status === 'waitlisted').length : null)
  const checkedIn = counts?.checkedIn ?? (list ? list.filter((r) => r.checkedInAt).length : null)
  const available = event.seatsLeft ?? (confirmed !== null && event.seatLimit ? Math.max(event.seatLimit - confirmed, 0) : null)
  const problem = roster.error || attendance.error

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      {problem && <Alert severity="info">Some figures are unavailable and shown as a dash or from seat counts only. {problem.message}</Alert>}
      <Box className="cf-stats">
        <AnalyticsCard label="Total registrations" value={confirmed} hint="Confirmed seats" />
        <AnalyticsCard label="Available seats" value={available} />
        <AnalyticsCard label="Occupancy" value={percent(confirmed, event.seatLimit)} />
        <AnalyticsCard label="Waitlist" value={waitlisted} />
        <AnalyticsCard label="Attendance" value={percent(checkedIn, confirmed)} hint="Checked in ÷ confirmed" />
      </Box>
      <Box className="cf-two">
        <DonutCard title="Seat occupancy" valueLabel="Seats" data={confirmed !== null && available !== null ? [
          { name: 'Filled', value: confirmed }, { name: 'Available', value: available },
        ] : []} />
        <BarCard title="Active registrations by department" valueLabel="Students"
          data={countBy((list || []).filter(isActiveRegistration), (r) => r.student?.department)} />
      </Box>
      <LineCard title="Registration trend (new sign-ups per day)" valueLabel="Sign-ups" data={countBy(list || [], (r) => dateKey(r.createdAt))} />
    </Box>
  )
}

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Event Analytics" />
      <EventSelector>{(event) => <Analytics event={event} />}</EventSelector>
    </>
  )
}
