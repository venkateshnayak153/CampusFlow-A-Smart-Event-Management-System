import { Box, Card, CardContent, Chip, Typography } from '@mui/material'
import EventPoster from './EventPoster.jsx'
import { DetailList, Section } from '../common/Basics.jsx'
import { formatDate, formatDateTime, formatRange, titleCase } from '../../utils/format.js'
import { audienceSummary } from '../../utils/models.js'

const Prose = ({ title, text }) => (
  <Section title={title}>
    <Typography sx={{ whiteSpace: 'pre-line' }} color={text ? 'text.primary' : 'text.secondary'}>{text || 'Not provided.'}</Typography>
  </Section>
)

export default function EventDetailsCard({ event, badge, children }) {
  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <EventPoster key={event.posterUrl} event={event} height={260} />
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>{event.type && <Chip size="small" label={titleCase(event.type)} />}{badge}</Box>
          <Typography variant="h4" component="h1" gutterBottom>{event.title}</Typography>
          <DetailList items={[
            ['Organising club', event.clubName],
            ['Date', formatDate(event.start)],
            ['Time', formatRange(event.start, event.end)],
            ['Venue', [event.venueName, event.venue?.building].filter(Boolean).join(', ')],
            ['Capacity (seats)', event.seatLimit],
            ['Registration opens', event.registrationOpensAt ? formatDateTime(event.registrationOpensAt) : 'Open once published'],
            ['Registration deadline', formatDateTime(event.registrationClosesAt || event.start)],
          ]} />
        </CardContent>
      </Card>
      <Prose title="About this event" text={event.description} />
      <Prose title="Eligibility" text={[audienceSummary(event.audience), event.eligibility].filter(Boolean).join('\n')} />
      <Prose title="Event rules" text={event.rules} />
      {children}
    </Box>
  )
}
