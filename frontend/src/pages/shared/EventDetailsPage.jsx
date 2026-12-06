import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Alert, Box, Button, Container, Typography } from '@mui/material'
import EventDetailsCard from '../../components/events/EventDetailsCard.jsx'
import { Section } from '../../components/common/Basics.jsx'
import { ConfirmationDialog } from '../../components/common/Dialogs.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { loadRegistrations } from '../../hooks/useStudentData.js'
import { eventApi, registrationApi } from '../../services/index.js'
import { isActiveRegistration, registrationState, toEvent } from '../../utils/models.js'

export default function EventDetailsPage({ isPublic }) {
  const { id } = useParams()
  const { pathname } = useLocation()
  const { user } = useAuth()
  const toast = useToast()
  const [dialog, setDialog] = useState(null)
  const isMember = Boolean(user) && !isPublic
  const state = useAsync(async () => {
    const [event, regs] = await Promise.all([
      eventApi.get(id), isMember ? loadRegistrations() : Promise.resolve({ list: [], error: null }),
    ])
    return { event: toEvent(event), registration: regs.list.find((r) => r.eventKey === id && isActiveRegistration(r)) }
  }, [id, isMember])

  const askRegister = (event, status) => setDialog({
    title: status.key === 'waitlist' ? 'Join the waitlist?' : 'Confirm registration',
    message: status.key === 'waitlist'
      ? `${event.title} has no free seats. You will be added to the waitlist.`
      : `Register for ${event.title}?`,
    confirmLabel: status.label,
    onConfirm: async () => {
      const result = await registrationApi.register(event.id)
      if (result?.outcome === 'waitlisted') toast.info(`You are on the waitlist${result.waitlistPosition ? ` at position ${result.waitlistPosition}` : ''}.`)
      else toast.success('Registration confirmed.')
      state.reload()
    },
  })

  const action = (event, registration) => {
    if (isPublic) {
      return user
        ? <Button component={Link} to={`/student/events/${event.id}`} variant="contained" size="large" disabled={user.role === 'admin' || user.role === 'faculty'}>Open in dashboard</Button>
        : <Button component={Link} to="/login" state={{ from: `/student/events/${event.id}` }} variant="contained" size="large">Login to register</Button>
    }
    const status = registrationState(event, registration, user)
    return (
      <Button variant="contained" size="large" disabled={status.disabled} onClick={() => askRegister(event, status)}>{status.label}</Button>
    )
  }

  const body = (
    <AsyncView state={state}>
      {({ event, registration }) => (
        <Box sx={{ maxWidth: 880, mx: 'auto', display: 'grid', gap: 2 }}>
          <Button component={Link} to={pathname.replace(/\/[^/]+$/, '')} sx={{ justifySelf: 'start' }}>← Back to events</Button>
          <EventDetailsCard event={event}>
            <Section title="Registration">
              {typeof event.seatsLeft === 'number' && <Typography sx={{ mb: 1.5 }}>{Math.max(event.seatsLeft, 0)} of {event.seatLimit} seats left</Typography>}
              {registration && <Alert severity="success" sx={{ mb: 2 }}>
                {registration.status === 'waitlisted' ? 'You are on the waitlist for this event.' : 'You are registered for this event.'}
              </Alert>}
              {action(event, registration)}
            </Section>
          </EventDetailsCard>
          <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
        </Box>
      )}
    </AsyncView>
  )
  return isPublic ? <Container maxWidth="lg" sx={{ py: 5 }}>{body}</Container> : body
}
