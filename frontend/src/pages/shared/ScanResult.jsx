import { Alert, AlertTitle, Typography } from '@mui/material'
import { CheckCircle2, Clock, Repeat, ShieldAlert, XCircle } from 'lucide-react'
import { LoadingSpinner } from '../../components/common/Feedback.jsx'
import { formatTime } from '../../utils/format.js'

const INVALID = ['error', XCircle, 'Invalid Ticket']
const RESULTS = {
  OK: ['success', CheckCircle2, 'Attendance Verified', ''],
  ALREADY_USED: ['warning', Repeat, 'Already Checked In', 'This ticket has already been used.'],
  EXPIRED: ['info', Clock, 'Ticket Expired', ''],
  OUTSIDE_WINDOW: ['info', Clock, 'Ticket Expired or Not Yet Valid', 'The scan is outside the check-in window for this event.'],
  INVALID_SIGNATURE: [...INVALID, 'The ticket signature does not match.'],
  MALFORMED: [...INVALID, 'This is not a CampusFlow ticket.'],
  NOT_FOUND: [...INVALID, 'No matching ticket was found.'],
  WRONG_EVENT: [...INVALID, 'This ticket belongs to a different event.'],
  CANCELLED: [...INVALID, 'This registration was cancelled.'],
  NOT_AUTHORISED_SCANNER: ['error', ShieldAlert, 'Not Authorised', 'You may not scan tickets for this event.'],
}

export default function ScanResult({ outcome }) {
  if (!outcome) return <Typography color="text.secondary">Results appear here after a scan.</Typography>
  if (outcome.pending) return <LoadingSpinner label="Verifying with the server…" />
  if (outcome.error) {
    return <Alert severity="error" role="alert"><AlertTitle>Could not verify. Do not treat this as admitted.</AlertTitle>{outcome.error.message}</Alert>
  }
  // Anything the client does not recognise is never shown as success.
  const [severity, Icon, title, message] = RESULTS[outcome.result] || ['error', XCircle, 'Not Verified', `Unrecognised result: ${outcome.result}`]
  const s = outcome.student
  return (
    <Alert severity={severity} icon={<Icon size={40} />} role="status">
      <AlertTitle sx={{ fontSize: '1.25rem' }}>{title}</AlertTitle>
      {message}
      {s && <Typography sx={{ mt: 1, fontWeight: 650 }}>{[s.name, s.department, s.year && `Year ${s.year}`].filter(Boolean).join(' · ')}</Typography>}
      <Typography variant="caption" component="p">Checked at {formatTime(outcome.at)}</Typography>
    </Alert>
  )
}
