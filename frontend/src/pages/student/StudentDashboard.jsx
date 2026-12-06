import { Link } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import { CalendarClock, ClipboardList, Sparkles } from 'lucide-react'
import { AnalyticsCard, PageHeader, Section } from '../../components/common/Basics.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import NotificationCard from '../../components/common/NotificationCard.jsx'
import EventCard from '../../components/events/EventCard.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useNotifications } from '../../context/NotificationContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { loadRegistrations } from '../../hooks/useStudentData.js'
import { eventApi } from '../../services/index.js'
import { isActiveRegistration, registrationBucket, registrationState, toEvent } from '../../utils/models.js'

const SOON_MS = 7 * 24 * 60 * 60 * 1000

export default function StudentDashboard() {
  const { user } = useAuth()
  const notes = useNotifications()
  const state = useAsync(async () => {
    const [events, regs] = await Promise.all([eventApi.published({ from: new Date().toISOString() }), loadRegistrations()])
    return { events: events.map(toEvent), regs }
  }, [])

  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(' ')[0]}`} subtitle="Here is what is happening on campus." />
      <AsyncView state={state}>
        {({ events, regs }) => {
          const known = !regs.error
          const mine = regs.list.filter((r) => isActiveRegistration(r) && registrationBucket(r) === 'upcoming' && r.event)
          const soon = mine.filter((r) => new Date(r.event.start) - Date.now() <= SOON_MS)
          const registered = new Set(regs.list.filter(isActiveRegistration).map((r) => r.eventKey))
          // Simple suggestion rule: upcoming events open to the student that they have not joined.
          const recommended = events.filter((e) => !registered.has(e.id) && ['open', 'waitlist'].includes(registrationState(e, null, user).key)).slice(0, 3)
          return (
            <Box sx={{ display: 'grid', gap: 3 }}>
              <Box className="cf-stats">
                <AnalyticsCard label="Total registered events" value={known ? regs.list.filter(isActiveRegistration).length : null} icon={ClipboardList} />
                <AnalyticsCard label="Upcoming registered" value={known ? mine.length : null} icon={CalendarClock} />
                <AnalyticsCard label="Happening within 7 days" value={known ? soon.length : null} icon={Sparkles} />
              </Box>
              {regs.error && <Alert severity="info">Registration details could not be loaded. {regs.error.message}</Alert>}
              {known && (
                <Section title="Your upcoming events" action={<Button component={Link} to="/student/registrations">View all</Button>}>
                  {mine.length ? <Box className="cf-grid">{mine.slice(0, 3).map((r) => <EventCard key={r.id} event={r.event} to={`/student/events/${r.eventKey}`} />)}</Box>
                    : <EmptyState title="No upcoming registrations" action={<Button component={Link} to="/student/events" variant="contained">Explore events</Button>} />}
                </Section>
              )}
              <Section title="Recommended for you">
                {recommended.length ? <Box className="cf-grid">{recommended.map((e) => <EventCard key={e.id} event={e} to={`/student/events/${e.id}`} />)}</Box>
                  : <Typography color="text.secondary">No open events match your department and year right now.</Typography>}
              </Section>
              <Section title="Recent notifications" action={<Button component={Link} to="/student/notifications">View all</Button>}>
                {notes.error ? <Typography color="text.secondary">{notes.error.message}</Typography>
                  : notes.items.length ? <Box sx={{ display: 'grid', gap: 1 }}>{notes.items.slice(0, 3).map((n) => <NotificationCard key={n.id} item={n} area="student" />)}</Box>
                    : <Typography color="text.secondary">You are all caught up.</Typography>}
              </Section>
            </Box>
          )
        }}
      </AsyncView>
    </>
  )
}
