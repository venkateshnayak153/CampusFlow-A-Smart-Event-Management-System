import { Alert, Box, Typography } from '@mui/material'
import { Building2, CalendarDays, ClipboardList, Clock, GraduationCap, ScanLine, ShieldAlert, ShieldCheck, TimerReset, UserCog, Users, UsersRound, Zap } from 'lucide-react'
import { AnalyticsCard, PageHeader } from '../../components/common/Basics.jsx'
import { ErrorState, LoadingSpinner } from '../../components/common/Feedback.jsx'
import { BarCard, DonutCard } from '../../components/charts/Charts.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { adminApi } from '../../services/index.js'
import { loadAllEvents } from '../../utils/adminData.js'
import { titleCase } from '../../utils/format.js'

const settle = (p) => p.then((data) => data, () => null)
const hours = (row) => (row?.avgHours == null ? null : `${row.avgHours} h`)
const userTotal = (role) => settle(adminApi.users({ ...(role ? { role } : {}), limit: 1 }).then((r) => r.meta?.total ?? null))

// Figures are derived from existing list endpoints, so this works without /admin/stats.
async function loadDashboard() {
  const [total, students, faculty, clubLists, events, stats] = await Promise.all([
    userTotal(), userTotal('student'), userTotal('faculty'),
    settle(Promise.all(['submitted', 'admin_review', 'active', 'rejected', 'suspended'].map((s) => adminApi.clubs(s)))),
    settle(loadAllEvents()),
    settle(adminApi.stats()),
  ])
  const clubs = clubLists?.flat()
  const organisers = clubLists && new Set([...clubLists[2]].flatMap((c) => (c.organisers || []).map((o) => o?._id || o))).size
  return {
    total, students, faculty, organisers, stats,
    clubs: clubs?.length ?? null,
    pendingClubs: clubLists ? clubLists[0].length + clubLists[1].length : null,
    events,
    registrations: events ? events.filter((e) => ['published', 'completed'].includes(e.status)).reduce((n, e) => n + (e.registrationCount || 0), 0) : null,
  }
}

function Insights({ stats }) {
  const turnaround = stats.approvalTurnaround || {}
  const scans = stats.scanResults || {}
  const rejectedScans = Object.entries(scans).filter(([k]) => k !== 'OK').reduce((n, [, v]) => n + v, 0)
  return (
    <>
      <Typography variant="h6" component="h2" align="center">Process insights</Typography>
      <Box className="cf-stats">
        <AnalyticsCard label="Clashes blocked" value={stats.clashesBlocked} icon={ShieldCheck} hint="Double bookings prevented" />
        <AnalyticsCard label="Faculty decision time" value={hours(turnaround.faculty_event)} icon={Clock} hint={`${turnaround.faculty_event?.decided ?? 0} decided`} />
        <AnalyticsCard label="Admin decision time" value={hours(turnaround.admin_event)} icon={Clock} hint={`${turnaround.admin_event?.decided ?? 0} decided`} />
        <AnalyticsCard label="Reminders sent" value={stats.escalations?.reminders} icon={TimerReset} hint="For slow approvals" />
        <AnalyticsCard label="Expired requests" value={stats.escalations?.expired} icon={Zap} hint="Not decided in time" />
        <AnalyticsCard label="Admin overrides" value={stats.escalations?.adminOverrides} icon={ShieldAlert} />
        <AnalyticsCard label="Check-ins verified" value={scans.OK ?? 0} icon={ScanLine} />
        <AnalyticsCard label="Scans rejected" value={rejectedScans} icon={ScanLine} hint="Invalid, repeated or late" />
      </Box>
    </>
  )
}

export default function AdminDashboard() {
  const state = useAsync(loadDashboard, [])
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!state.data) return <LoadingSpinner />
  const d = state.data
  const statuses = ['draft', 'faculty_review', 'admin_review', 'published', 'completed', 'rejected', 'cancelled']
  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <PageHeader title="Administrator Dashboard" />
      {[d.total, d.clubs, d.events].includes(null) && <Alert severity="warning">Some figures could not be loaded and are shown as a dash.</Alert>}
      <Box className="cf-stats">
        <AnalyticsCard label="Total users" value={d.total} icon={Users} />
        <AnalyticsCard label="Students" value={d.students} icon={GraduationCap} />
        <AnalyticsCard label="Organisers" value={d.organisers} icon={UsersRound} hint="Members of active clubs" />
        <AnalyticsCard label="Faculty" value={d.faculty} icon={UserCog} />
        <AnalyticsCard label="Clubs" value={d.clubs} icon={Building2} />
        <AnalyticsCard label="Events" value={d.events?.length ?? null} icon={CalendarDays} />
        <AnalyticsCard label="Pending club verifications" value={d.pendingClubs} icon={ShieldAlert} />
        <AnalyticsCard label="Total registrations" value={d.registrations} icon={ClipboardList} hint="Confirmed seats" />
      </Box>
      {d.stats && <Insights stats={d.stats} />}
      <Box className="cf-two">
        <BarCard title="Events by status" valueLabel="Events"
          data={d.events ? statuses.map((s) => ({ name: titleCase(s), value: d.events.filter((e) => e.status === s).length })) : []} />
        <DonutCard title="Users by role" valueLabel="Users" data={[d.total, d.students, d.faculty].includes(null) ? [] : [
          { name: 'Students', value: d.students }, { name: 'Faculty', value: d.faculty },
          { name: 'Admins and volunteers', value: Math.max(d.total - d.students - d.faculty, 0) },
        ]} />
      </Box>
    </Box>
  )
}
