import { Link } from 'react-router-dom'
import { Box, Button, Card, CardContent, Container, Typography } from '@mui/material'
import { BarChart3, CalendarClock, ClipboardCheck, ListOrdered, QrCode, UserPlus } from 'lucide-react'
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

const TICKER = 'HACKATHONS ✦ CULTURAL NIGHTS ✦ WORKSHOPS ✦ SPORTS ✦ TECH TALKS ✦ '
const TILES = ['#c6ff3d', '#ffb4a2', '#bfe3ff', '#ffe07a', '#d9ccff', '#aef0cf']

const Heading = ({ title, sub }) => (
  <Box sx={{ mb: 4 }}>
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
        <Box sx={{ display: 'grid', gap: 6, alignItems: 'center', gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr' } }}>
          <Box>
            <Typography variant="h1">Your Campus.<br />Your Events.<br /><Box component="span" sx={{ bgcolor: '#c6ff3d', color: '#17122b', px: 1.5, borderRadius: 3, display: 'inline-block', transform: 'rotate(-2deg)' }}>One Platform.</Box></Typography>
            <Typography color="text.secondary" sx={{ mt: 3, fontSize: '1.2rem', maxWidth: 520 }}>
              CampusFlow helps students find and join events, clubs plan them without clashes, and faculty approve them, all in one place.
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, mt: 4, flexWrap: 'wrap' }}>
              <Button component={Link} to="/events" variant="contained" size="large">Explore Events</Button>
              <Button component={Link} to="/register" variant="outlined" size="large">Get Started</Button>
            </Box>
          </Box>
          <Box aria-hidden className="cf-pass" sx={{ justifySelf: 'center', width: 'min(300px, 100%)', bgcolor: '#4f27d9', color: '#fff', borderRadius: 6, border: '3px solid #17122b', boxShadow: '16px 18px 0 #ff6b4a', overflow: 'hidden' }}>
            <Box sx={{ p: 3 }}>
              <Typography sx={{ fontWeight: 700 }}>ADMIT ONE</Typography>
              <Typography variant="h2" component="p">ALL ACCESS CAMPUS</Typography>
            </Box>
            <Box sx={{ borderTop: '4px dashed #fff', p: 3, display: 'grid', placeItems: 'center', color: '#c6ff3d' }}><QrCode size={130} strokeWidth={1.3} /></Box>
          </Box>
        </Box>
      </Container>
      <div className="cf-marquee" aria-hidden><div><span>{TICKER}{TICKER}</span><span>{TICKER}{TICKER}</span></div></div>

      <Container maxWidth="lg" sx={{ py: 5, mt: 4 }}>
        <Heading title="Everything an event needs" sub="From proposal to attendance." />
        <Box className="cf-grid">
          {FEATURES.map(([Icon, title, text], i) => (
            <Card key={title} className="cf-card-hover" sx={{ bgcolor: TILES[i], color: '#17122b' }}>
              <CardContent sx={{ p: 3 }}>
                <Box><Icon size={40} aria-hidden /></Box>
                <Typography variant="h6" component="h3" sx={{ mt: 1.5 }}>{title}</Typography>
                <Typography>{text}</Typography>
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
