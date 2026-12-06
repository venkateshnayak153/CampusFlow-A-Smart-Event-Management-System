import { useParams } from 'react-router-dom'
import { Alert } from '@mui/material'
import EventForm from './EventForm.jsx'
import { PageHeader } from '../../components/common/Basics.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { eventApi, venueApi } from '../../services/index.js'
import { toEvent } from '../../utils/models.js'
import { emptyEventForm, formFromEvent } from '../../utils/eventForm.js'

export default function EventFormPage() {
  const { id } = useParams()
  const { activeClubs } = useAuth()
  const state = useAsync(async () => {
    const [venues, event] = await Promise.all([venueApi.list(), id ? eventApi.get(id).then(toEvent) : null])
    return { venues, event }
  }, [id])

  return (
    <>
      <PageHeader title={id ? 'Edit Event' : 'Create Event'} subtitle="All times are in IST." />
      <AsyncView state={state}>
        {({ venues, event }) => {
          if (event && event.status !== 'draft') return <Alert severity="info">Only draft events can be edited.</Alert>
          return <EventForm key={id || 'new'} venues={venues} clubs={activeClubs} existingId={id}
            initial={event ? formFromEvent(event) : emptyEventForm(activeClubs[0]?._id)} posterUrl={event?.posterUrl} />
        }}
      </AsyncView>
    </>
  )
}
