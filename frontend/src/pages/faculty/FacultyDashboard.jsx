import { Link } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import { CheckCircle2, Hourglass, XCircle } from 'lucide-react'
import { AnalyticsCard, PageHeader, Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ErrorState, LoadingSpinner } from '../../components/common/Feedback.jsx'
import EventCard from '../../components/events/EventCard.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { approvalApi, eventApi } from '../../services/index.js'
import { toApproval } from '../../utils/approvals.js'
import { toEvent } from '../../utils/models.js'
import { formatDate } from '../../utils/format.js'

const settle = (p) => p.then((data) => ({ data }), (error) => ({ error }))

export default function FacultyDashboard() {
  const state = useAsync(async () => {
    const [approvals, events] = await Promise.all([
      settle(approvalApi.faculty('all')), settle(eventApi.published({ from: new Date().toISOString() })),
    ])
    return { approvals, events }
  }, [])
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!state.data) return <LoadingSpinner />
  const { approvals, events } = state.data
  const list = approvals.data?.map(toApproval)
  const count = (s) => (list ? list.filter((a) => a.status === s).length : null)
  const reviewed = (list || []).filter((a) => a.decidedAt).sort((a, b) => new Date(b.decidedAt) - new Date(a.decidedAt)).slice(0, 5)
  const upcoming = (events.data || []).slice(0, 3).map(toEvent)

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <PageHeader title="Faculty Dashboard" actions={<Button component={Link} to="/faculty/pending" variant="contained">Pending approvals</Button>} />
      {approvals.error && <Alert severity="info">Approval data is unavailable. {approvals.error.message}</Alert>}
      <Box className="cf-stats">
        <AnalyticsCard label="Pending approvals" value={count('pending')} icon={Hourglass} />
        <AnalyticsCard label="Approved events" value={count('approved')} icon={CheckCircle2} />
        <AnalyticsCard label="Rejected events" value={count('rejected')} icon={XCircle} />
      </Box>
      <Section title="Recently reviewed proposals">
        {reviewed.length ? reviewed.map((a) => (
          <Box key={a.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, flexWrap: 'wrap' }}>
            <Link to={`/faculty/proposals/${a.eventKey}`}>{a.event?.title || 'Event'}</Link>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}><Typography variant="body2">{formatDate(a.decidedAt)}</Typography><StatusBadge status={a.status} /></Box>
          </Box>
        )) : <Typography color="text.secondary">Nothing to show.</Typography>}
      </Section>
      <Section title="Upcoming events">
        {upcoming.length ? <Box className="cf-grid">{upcoming.map((e) => <EventCard key={e.id} event={e} to={`/faculty/proposals/${e.id}`} />)}</Box>
          : <Typography color="text.secondary">{events.error?.message || 'No upcoming events.'}</Typography>}
      </Section>
    </Box>
  )
}
