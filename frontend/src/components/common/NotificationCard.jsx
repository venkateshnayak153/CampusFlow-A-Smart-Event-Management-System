import { Link } from 'react-router-dom'
import { Box, Button, Card, Typography } from '@mui/material'
import { AlarmClock, ArrowUpCircle, Ban, Bell, CheckCircle2, PencilLine, Ticket, TicketCheck, XCircle } from 'lucide-react'
import { useNotifications } from '../../context/NotificationContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { formatDateTime, titleCase } from '../../utils/format.js'
import { idOf } from '../../utils/models.js'

const TYPES = {
  event_approved: CheckCircle2, event_rejected: XCircle, event_changes_requested: PencilLine,
  registration_confirmed: TicketCheck, waitlist_promoted: ArrowUpCircle, event_reminder: AlarmClock,
  ticket_ready: Ticket, event_cancelled: Ban, registration_cancelled: XCircle,
}

const eventPath = (area, id) => ({
  student: `/student/events/${id}`, organiser: `/organiser/events/${id}`,
  faculty: `/faculty/proposals/${id}`, admin: `/admin/events/${id}`,
}[area])

export default function NotificationCard({ item, area, onNavigate }) {
  const { markRead } = useNotifications()
  const toast = useToast()
  const Icon = TYPES[item.type] || Bell
  const eventId = idOf(item.eventId)
  const read = () => markRead(item.id).catch((e) => toast.error(e.message))
  return (
    <Card sx={{ p: 1.5, display: 'flex', gap: 1.5, borderLeft: item.read ? undefined : '3px solid', borderLeftColor: item.read ? undefined : 'primary.main' }}>
      <Box sx={{ color: 'primary.main', pt: 0.25 }}><Icon size={20} aria-hidden /></Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: item.read ? 500 : 700 }}>{item.title || titleCase(item.type)}</Typography>
        {item.message && <Typography variant="body2" color="text.secondary">{item.message}</Typography>}
        <Typography variant="caption" color="text.secondary" component="time" dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</Typography>
        <Box>
          {!item.read && <Button size="small" onClick={read}>Mark as Read</Button>}
          {eventId && <Button size="small" component={Link} to={eventPath(area, eventId)} onClick={onNavigate}>View Related Event</Button>}
        </Box>
      </Box>
    </Card>
  )
}
