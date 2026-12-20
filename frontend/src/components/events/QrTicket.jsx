import { Box, Card, Typography } from '@mui/material'
import { DetailList, StatusBadge } from '../common/Basics.jsx'
import { formatDate, formatDateTime, formatRange } from '../../utils/format.js'
import { DEMO_MODE } from '../../services/config.js'

/** The QR image comes from the server (qrPngDataUrl). It is never generated in the browser. */
export default function QrTicket({ registration, ticket, studentName }) {
  const event = registration.event || ticket?.event || {}
  return (
    <Card sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, maxWidth: 680, mx: 'auto' }}>
      <Box sx={{ p: 3, flex: 1 }}>
        <Typography variant="overline" color="primary">CampusFlow Ticket</Typography>
        <Typography variant="h6" gutterBottom>{event.title}</Typography>
        <DetailList items={[
          ['Student', studentName],
          ['Date', formatDate(event.start)],
          ['Time', formatRange(event.start, event.end)],
          ['Venue', event.venueName || event.venue?.name],
        ]} />
        <Box sx={{ mt: 2 }}><StatusBadge status={registration.checkedInAt ? 'checked_in' : registration.status} /></Box>
      </Box>
      <Box sx={{ p: 3, display: 'grid', placeItems: 'center', minWidth: 230, textAlign: 'center', borderLeft: { sm: '2px dashed' }, borderTop: { xs: '2px dashed', sm: 0 }, borderColor: { xs: 'divider', sm: 'divider' } }}>
        {ticket?.qrPngDataUrl
          ? <Box component="img" src={ticket.qrPngDataUrl} alt="Entry QR code" sx={{ width: 180, height: 180, bgcolor: '#fff', p: 1, borderRadius: 1 }} />
          : <Typography color="text.secondary" variant="body2">
              {ticket?.releaseAt ? `QR code unlocks on ${formatDateTime(ticket.releaseAt)}.` : ticket?.message || 'QR code not loaded.'}
            </Typography>}
        {DEMO_MODE && ticket?.qrText && <Typography variant="caption" sx={{ maxWidth: 190, overflowWrap: 'anywhere' }}>Demo code: {ticket.qrText}</Typography>}
      </Box>
    </Card>
  )
}
