import { Link } from 'react-router-dom'
import { Box, Button, Card, CardActions, CardContent, Chip, Typography } from '@mui/material'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import EventPoster from './EventPoster.jsx'
import { formatDate, formatTime, titleCase } from '../../utils/format.js'

const Row = ({ icon: Icon, children }) => (
  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', color: 'text.secondary' }}>
    <Icon size={16} aria-hidden /><Typography variant="body2" noWrap>{children}</Typography>
  </Box>
)

export default function EventCard({ event, to, badge, actions, showCount }) {
  return (
    <Card className="cf-card-hover" sx={{ display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ position: 'relative', borderBottom: '3px dashed', borderColor: 'text.primary' }}>
        <EventPoster key={event.posterUrl} event={event} height={180} />
        {event.start && (
          <Box aria-hidden sx={{ position: 'absolute', top: 12, left: 12, px: 1.5, py: 0.5, textAlign: 'center', bgcolor: '#c6ff3d', color: '#17122b', border: '2px solid #17122b', borderRadius: 3, transform: 'rotate(-6deg)', fontWeight: 800, lineHeight: 1.1 }}>
            <Box sx={{ fontSize: 26 }}>{new Date(event.start).getDate()}</Box>
            <Box sx={{ fontSize: 12 }}>{new Date(event.start).toLocaleString('en', { month: 'short' }).toUpperCase()}</Box>
          </Box>
        )}
      </Box>
      <CardContent sx={{ flexGrow: 1 }}>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
          {event.type && <Chip size="small" label={titleCase(event.type)} />}
          {badge}
        </Box>
        <Typography variant="h6" component="h3" gutterBottom>{event.title}</Typography>
        {event.clubName && <Row icon={Users}>{event.clubName}</Row>}
        <Row icon={CalendarDays}>{formatDate(event.start)} · {formatTime(event.start)}</Row>
        <Row icon={MapPin}>{event.venueName || 'Venue to be announced'}</Row>
        {event.registrationOpensAt && new Date(event.registrationOpensAt) > new Date() && (
          <Typography variant="body2" sx={{ mt: 1 }}>Registration opens {formatDate(event.registrationOpensAt)} · {formatTime(event.registrationOpensAt)}</Typography>
        )}
        {showCount && (
          <Typography variant="body2" sx={{ mt: 1 }}>
            Registrations: <strong>{event.registrationCount ?? '—'}</strong>{event.seatLimit ? ` / ${event.seatLimit}` : ''}
          </Typography>
        )}
      </CardContent>
      <CardActions sx={{ px: 2, pb: 2, flexWrap: 'wrap', gap: 1 }}>
        {actions}
        {to && <Button component={Link} to={to} variant="outlined" size="small">View Details</Button>}
      </CardActions>
    </Card>
  )
}
