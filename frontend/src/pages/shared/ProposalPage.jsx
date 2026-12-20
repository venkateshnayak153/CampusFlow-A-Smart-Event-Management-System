import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import EventDetailsCard from '../../components/events/EventDetailsCard.jsx'
import ClashPanel from '../../components/events/ClashPanel.jsx'
import ApprovalTrail from '../../components/events/ApprovalTrail.jsx'
import { Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ConfirmationDialog } from '../../components/common/Dialogs.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { approvalApi, eventApi } from '../../services/index.js'
import { toEvent } from '../../utils/models.js'

const IN_REVIEW = ['faculty_review', 'admin_review']

function Conflicts({ event }) {
  const state = useAsync(() => eventApi.checkClash({
    eventId: event.id, clubId: event.clubKey, venueId: event.venueKey, start: event.start, end: event.end,
    audience: event.audience, expectedTurnout: event.expectedTurnout, seatLimit: event.seatLimit,
  }), [event.id])
  return <AsyncView state={state}>{(result) => <ClashPanel result={result} />}</AsyncView>
}

/** Event proposal. Faculty coordinators and administrators decide here, while signed in. */
export default function ProposalPage({ area }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const state = useAsync(async () => toEvent(await eventApi.get(id)), [id])
  const [dialog, setDialog] = useState(null)

  const decide = (action, label, needsComment, danger) => setDialog({
    title: `${label}?`, confirmLabel: label, danger,
    message: action === 'approve' ? 'The event will move forward in the approval workflow.' : undefined,
    input: needsComment ? { label: 'Feedback for the organiser', required: true } : undefined,
    onConfirm: async (comment) => { await (area === 'faculty' ? approvalApi.facultyDecide : approvalApi.adminDecide)(id, action, comment); toast.success('Decision recorded.'); state.reload() },
  })
  const cancelEvent = () => setDialog({
    title: 'Cancel this event?', confirmLabel: 'Cancel event', danger: true, input: { label: 'Reason', required: true },
    onConfirm: async (reason) => { await eventApi.cancel(id, reason); toast.success('Event cancelled.'); state.reload() },
  })

  return (
    <AsyncView state={state}>
      {(event) => {
        return (
          <Box sx={{ maxWidth: 900, mx: 'auto', display: 'grid', gap: 2 }}>
            <Button onClick={() => navigate(-1)} sx={{ justifySelf: 'start' }}>← Back</Button>
            <EventDetailsCard event={event} badge={<StatusBadge status={event.status} />}>
              <Section title="Required resources"><Typography sx={{ whiteSpace: 'pre-line' }}>{event.requiredResources || 'Not provided.'}</Typography></Section>
              {IN_REVIEW.includes(event.status) && <Section title="Scheduling conflicts"><Conflicts event={event} /></Section>}
              <Section title="Approval status"><ApprovalTrail key={event.status} eventId={id} /></Section>
              {area === 'faculty' && event.status === 'faculty_review' && (
                <Section title="Your decision">
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button variant="contained" color="success" onClick={() => decide('approve', 'Approve')}>Approve</Button>
                    <Button variant="outlined" color="warning" onClick={() => decide('request-changes', 'Request Modifications', true)}>Request Modifications</Button>
                    <Button variant="outlined" color="error" onClick={() => decide('reject', 'Reject', true, true)}>Reject</Button>
                  </Box>
                </Section>
              )}
              {area === 'admin' && event.status === 'faculty_review' && (
                <Alert severity="info">This proposal is with the faculty coordinator. It will appear here for your decision once they approve it.</Alert>
              )}
              {area === 'admin' && event.status === 'admin_review' && (
                <Section title="Administrator decision">
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button variant="contained" color="success" onClick={() => decide('approve', 'Approve')}>Approve</Button>
                    <Button variant="outlined" color="warning" onClick={() => decide('request-changes', 'Request Modifications', true)}>Request Modifications</Button>
                    <Button variant="outlined" color="error" onClick={() => decide('reject', 'Reject', true, true)}>Reject</Button>
                  </Box>
                </Section>
              )}
              {area === 'admin' && [...IN_REVIEW, 'published'].includes(event.status) && (
                <Button color="error" onClick={cancelEvent} sx={{ justifySelf: 'start' }}>Cancel event</Button>
              )}
            </EventDetailsCard>
            <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
          </Box>
        )
      }}
    </AsyncView>
  )
}
