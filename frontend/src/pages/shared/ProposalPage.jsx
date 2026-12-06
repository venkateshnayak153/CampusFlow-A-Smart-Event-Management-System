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
import { DEMO_MODE } from '../../services/config.js'
import FacultyDecision from '../../demo/FacultyDecision.jsx'

const IN_REVIEW = ['faculty_review', 'admin_review']

function Conflicts({ event }) {
  const state = useAsync(() => eventApi.checkClash({
    eventId: event.id, clubId: event.clubKey, venueId: event.venueKey, start: event.start, end: event.end,
    audience: event.audience, expectedTurnout: event.expectedTurnout, seatLimit: event.seatLimit,
  }), [event.id])
  return <AsyncView state={state}>{(result) => <ClashPanel result={result} />}</AsyncView>
}

/** Event proposal for faculty (read-only) and administrators (can decide). */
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
    onConfirm: async (comment) => { await approvalApi.adminDecide(id, action, comment); toast.success('Decision recorded.'); state.reload() },
  })
  const cancelEvent = () => setDialog({
    title: 'Cancel this event?', confirmLabel: 'Cancel event', danger: true, input: { label: 'Reason', required: true },
    onConfirm: async (reason) => { await eventApi.cancel(id, reason); toast.success('Event cancelled.'); state.reload() },
  })

  return (
    <AsyncView state={state}>
      {(event) => {
        // admin_review is the normal admin stage; faculty_review is only for overriding an expired request.
        const override = event.status === 'faculty_review'
        return (
          <Box sx={{ maxWidth: 900, display: 'grid', gap: 2 }}>
            <Button onClick={() => navigate(-1)} sx={{ justifySelf: 'start' }}>← Back</Button>
            <EventDetailsCard event={event} badge={<StatusBadge status={event.status} />}>
              <Section title="Required resources"><Typography sx={{ whiteSpace: 'pre-line' }}>{event.requiredResources || 'Not provided.'}</Typography></Section>
              {IN_REVIEW.includes(event.status) && <Section title="Scheduling conflicts"><Conflicts event={event} /></Section>}
              <Section title="Approval status"><ApprovalTrail key={event.status} eventId={id} /></Section>
              {area === 'faculty' && event.status === 'faculty_review' && DEMO_MODE && (
                <Section title="Your decision"><FacultyDecision eventId={id} onDone={state.reload} /></Section>
              )}
              {area === 'faculty' && event.status === 'faculty_review' && !DEMO_MODE && (
                <Alert severity="info">
                  To approve, reject or request modifications, open the secure link emailed to you and confirm with the one-time code.
                  This console is read-only.
                </Alert>
              )}
              {area === 'admin' && IN_REVIEW.includes(event.status) && (
                <Section title="Administrator decision">
                  {override && <Alert severity="warning" sx={{ mb: 2 }}>This proposal is with faculty. The server only allows an admin override once the faculty request has expired.</Alert>}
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
