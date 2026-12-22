import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import EventDetailsCard from '../../components/events/EventDetailsCard.jsx'
import ClashPanel from '../../components/events/ClashPanel.jsx'
import ApprovalTrail from '../../components/events/ApprovalTrail.jsx'
import VolunteerPanel from './VolunteerPanel.jsx'
import { Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ConfirmationDialog } from '../../components/common/Dialogs.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { eventApi } from '../../services/index.js'
import { toEvent } from '../../utils/models.js'

export default function ManageEventPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const state = useAsync(async () => toEvent(await eventApi.get(id)), [id])
  const [dialog, setDialog] = useState(null)
  const [clash, setClash] = useState(null)

  const submit = () => setDialog({
    title: 'Submit for approval?', message: 'The event cannot be edited while it is under review.', confirmLabel: 'Submit',
    onConfirm: async () => {
      try {
        await eventApi.submit(id)
        toast.success('Submitted for approval.')
        state.reload()
      } catch (e) {
        if (e.code !== 'CLASH_DETECTED') throw e
        setClash({ clear: false, ...e.details })
      }
    },
  })
  const remove = () => setDialog({
    title: 'Delete draft?', message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true,
    onConfirm: async () => { await eventApi.remove(id); toast.success('Draft deleted.'); navigate('/organiser/events') },
  })
  const cancel = () => setDialog({
    title: 'Cancel this event?', message: 'All registrations will be cancelled. This cannot be undone.', confirmLabel: 'Cancel event', danger: true,
    input: { label: 'Reason', required: true },
    onConfirm: async (reason) => { await eventApi.cancel(id, reason); toast.success('Event cancelled.'); state.reload() },
  })

  const changePoster = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same file can be picked again
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      toast.warning('Choose a PNG, JPEG or WebP image up to 2 MB.')
      return
    }
    try {
      await eventApi.uploadPoster(id, file)
      toast.success('Poster updated.')
      state.reload()
    } catch (err) {
      toast.warning(err.message)
    }
  }

  return (
    <AsyncView state={state}>
      {(event) => (
        <Box sx={{ maxWidth: 900, mx: 'auto', display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {event.status === 'draft' && <>
              <Button variant="contained" onClick={submit}>Submit for Approval</Button>
              <Button component={Link} to={`/organiser/events/${id}/edit`} variant="outlined">Edit</Button>
              <Button component={Link} to={`/organiser/schedule?event=${id}`}>Schedule</Button>
              <Button color="error" onClick={remove}>Delete draft</Button>
            </>}
            {['faculty_review', 'admin_review', 'published'].includes(event.status) && <Button color="error" variant="outlined" onClick={cancel}>Cancel event</Button>}
            {['faculty_review', 'admin_review', 'published'].includes(event.status) && <Button component="label" variant="outlined">
              Change poster<input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={changePoster} />
            </Button>}
            {['published', 'completed'].includes(event.status) && <>
              <Button component={Link} to={`/organiser/registrations?event=${id}`} variant="outlined">Registrations</Button>
              <Button component={Link} to={`/organiser/analytics?event=${id}`} variant="outlined">Analytics</Button>
            </>}
          </Box>
          {event.lastFeedback?.comment && <Alert severity="warning">Reviewer feedback: {event.lastFeedback.comment}</Alert>}
          {clash && <ClashPanel result={clash} />}
          <EventDetailsCard event={event} badge={<StatusBadge status={event.status} />}>
            <Section title="Required resources"><Typography sx={{ whiteSpace: 'pre-line' }}>{event.requiredResources || 'Not provided.'}</Typography></Section>
            {event.status !== 'draft' && <Section title="Approval progress"><ApprovalTrail eventId={id} /></Section>}
            {event.status === 'published' && <Section title="Scanning volunteers"><VolunteerPanel event={event} onSaved={state.reload} /></Section>}
          </EventDetailsCard>
          <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
        </Box>
      )}
    </AsyncView>
  )
}
