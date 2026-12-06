import { Link } from 'react-router-dom'
import { Box, Button, Typography } from '@mui/material'
import { CalendarCheck, CalendarDays, Hourglass, Users } from 'lucide-react'
import { AnalyticsCard, PageHeader, Section, StatusBadge } from '../../components/common/Basics.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import EventCard from '../../components/events/EventCard.jsx'
import { BarCard, DonutCard } from '../../components/charts/Charts.jsx'
import { useOrganiserEvents } from '../../hooks/useOrganiserEvents.js'

export default function OrganiserDashboard() {
  const state = useOrganiserEvents()
  return (
    <>
      <PageHeader title="Organiser Dashboard" actions={<Button component={Link} to="/organiser/create" variant="contained">Create Event</Button>} />
      <AsyncView state={state}>
        {(events) => {
          const count = (...s) => events.filter((e) => s.includes(e.status)).length
          const upcoming = events.filter((e) => e.status === 'published' && new Date(e.start) > Date.now()).sort((a, b) => new Date(a.start) - new Date(b.start))
          const withSeats = events.filter((e) => ['published', 'completed'].includes(e.status))
          const total = withSeats.reduce((n, e) => n + (e.registrationCount || 0), 0)
          return (
            <Box sx={{ display: 'grid', gap: 3 }}>
              <Box className="cf-stats">
                <AnalyticsCard label="Total events created" value={events.length} icon={CalendarDays} />
                <AnalyticsCard label="Published" value={count('published')} icon={CalendarCheck} />
                <AnalyticsCard label="Pending approval" value={count('faculty_review', 'admin_review')} icon={Hourglass} />
                <AnalyticsCard label="Total registrations" value={total} icon={Users} hint="Confirmed seats, excluding waitlist" />
              </Box>
              <Box className="cf-two">
                <BarCard title="Registrations by event" valueLabel="Registrations"
                  data={[...withSeats].sort((a, b) => (b.registrationCount || 0) - (a.registrationCount || 0)).slice(0, 6)
                    .map((e) => ({ name: e.title, value: e.registrationCount || 0 }))} />
                <DonutCard title="Events by stage" valueLabel="Events" data={[
                  { name: 'Published or completed', value: count('published', 'completed') },
                  { name: 'Pending', value: count('faculty_review', 'admin_review') },
                  { name: 'Draft', value: count('draft') },
                  { name: 'Rejected or cancelled', value: count('rejected', 'cancelled') },
                ]} />
              </Box>
              <Section title="Upcoming events">
                {upcoming.length ? <Box className="cf-grid">{upcoming.slice(0, 3).map((e) => <EventCard key={e.id} event={e} showCount badge={<StatusBadge status={e.status} />} to={`/organiser/events/${e.id}`} />)}</Box>
                  : <Typography color="text.secondary">No upcoming published events.</Typography>}
              </Section>
            </Box>
          )
        }}
      </AsyncView>
    </>
  )
}
