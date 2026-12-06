import { Alert, AlertTitle, Box, Card, CardActionArea, CardContent, Typography } from '@mui/material'
import { formatDate, formatRange, titleCase } from '../../utils/format.js'

/** Displays the server's clash result. No scheduling logic lives in the front end. */
export default function ClashPanel({ result, onPick, selected }) {
  if (!result) return null
  if (result.clear) return <Alert severity="success">No scheduling conflicts were found for this slot.</Alert>
  const { clashes = [], suggestions = [] } = result
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Alert severity="warning">
        <AlertTitle>Scheduling conflict</AlertTitle>
        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
          {clashes.map((c, i) => (
            <li key={`${c.type}-${c.eventId || i}`}>
              <strong>{titleCase(c.type)}:</strong> {c.title ? `${c.title}${c.clubName ? ` (${c.clubName})` : ''}, ` : ''}
              {c.start ? `${formatDate(c.start)} ${formatRange(c.start, c.end)}` : c.detail}
              {c.start && c.type === 'audience' ? `. ${c.detail}` : ''}
            </li>
          ))}
        </Box>
      </Alert>
      {onPick && (
        <Box>
          <Typography variant="h6" gutterBottom>Suggested alternative slots</Typography>
          {suggestions.length === 0 && <Typography color="text.secondary">The server did not return any alternative slots. Try another time, date or venue.</Typography>}
          <Box className="cf-grid">
            {suggestions.map((s) => {
              const key = `${s.venueId}-${s.start}`
              return (
                <Card key={key} sx={{ borderColor: selected === key ? 'primary.main' : 'divider', borderWidth: selected === key ? 2 : 1 }}>
                  <CardActionArea onClick={() => onPick(s, key)} aria-pressed={selected === key}>
                    <CardContent>
                      <Typography sx={{ fontWeight: 650 }}>{s.venueName}</Typography>
                      <Typography variant="body2">{formatDate(s.start)} · {formatRange(s.start, s.end)}</Typography>
                      <Typography variant="body2" color="text.secondary">{s.reasonNote}</Typography>
                    </CardContent>
                  </CardActionArea>
                </Card>
              )
            })}
          </Box>
        </Box>
      )}
    </Box>
  )
}
