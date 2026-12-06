import { Link } from 'react-router-dom'
import { Box, Button, Card, CardContent, Container, Typography } from '@mui/material'
import { BarChart3, CalendarClock, ClipboardCheck, ListOrdered, QrCode, UserPlus } from 'lucide-react'
import HeroIllustration from './HeroIllustration.jsx'
import EventCard from '../../components/events/EventCard.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { eventApi } from '../../services/index.js'
import { toEvent } from '../../utils/models.js'

const FEATURES = [
  [CalendarClock, 'Smart Event Scheduling', 'Spot venue, club, audience and capacity clashes before a proposal goes out.'],
  [ClipboardCheck, 'Event Approval Workflow', 'Move proposals through faculty and admin review with clear status and feedback.'],
  [UserPlus, 'Student Registration', 'Find events and reserve a seat in a few taps.'],
  [ListOrdered, 'Waitlist Management', 'When a seat opens up, the next student in line moves up.'],
  [QrCode, 'QR-Based Attendance', 'Personal tickets are verified at the door with a quick scan.'],
  [BarChart3, 'Event Analytics', 'Follow registrations, occupancy and attendance for each event.'],
]
const STEPS = [
  ['Discover', 'Discover college events.'], ['Register', 'Register for events.'],
  ['Get your ticket', 'Receive event tickets.'], ['Attend', 'Attend events using QR verification.'],
]

const Heading = ({ title, sub }) => (
  <Box sx={{ textAlign: 'center', mb: 4 }}>
    <Typography variant="h2">{title}</Typography>
    {sub && <Typography color="text.secondary" sx={{ mt: 1 }}>{sub}</Typography>}
  </Box>
)

export default function LandingPage() {
  const upcoming = useAsync(async () => {
    const list = await eventApi.published({ from: new Date().toISOString() })
    return list.slice(0, 3).map(toEvent)
  }, [])

  return (
    <>
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 10 } }}>
        <Box sx={{ display: 'grid', gap: 5, alignItems: 'center', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' } }}>
          <Box>
            <Typography variant="h1">Your Campus. Your Events. One Platform.</Typography>
            <Typography color="text.secondary" sx={{ mt: 2.5, fontSize: '1.1rem', maxWidth: 520 }}>
              CampusFlow helps students find and join events, clubs plan them without clashes, and faculty approve them, all in one place.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.5, mt: 4, flexWrap: 'wrap' }}>
              <Button component={Link} to="/events" variant="contained" size="large">Explore Events</Button>
              <Button component={Link} to="/register" variant="outlined" size="large">Get Started</Button>
            </Box>
          </Box>
          <HeroIllustration />
        </Box>
      </Container>

      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Heading title="Everything an event needs" sub="From proposal to attendance." />
        <Box className="cf-grid">
          {FEATURES.map(([Icon, title, text]) => (
            <Card key={title} className="cf-card-hover">
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ color: 'primary.main' }}><Icon size={28} aria-hidden /></Box>
                <Typography variant="h6" component="h3" sx={{ mt: 1.5 }}>{title}</Typography>
                <Typography color="text.secondary">{text}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>
      </Container>

      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Heading title="Upcoming events" />
        <AsyncView state={upcoming}>
          {(events) => (events.length
            ? <Box className="cf-grid">{events.map((e) => <EventCard key={e.id} event={e} to={`/events/${e.id}`} />)}</Box>
            : <EmptyState title="No upcoming events yet" message="Published events will appear here." />)}
        </AsyncView>
      </Container>

      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Heading title="How it works" />
        <Box component="ol" className="cf-stats" sx={{ listStyle: 'none', p: 0 }}>
          {STEPS.map(([title, text], i) => (
            <Card component="li" key={title} sx={{ p: 3 }}>
              <Typography variant="h4" component="span" color="primary">{i + 1}</Typography>
              <Typography variant="h6" component="h3">{title}</Typography>
              <Typography color="text.secondary">{text}</Typography>
            </Card>
          ))}
        </Box>
      </Container>
    </>
  )
}
