import { useSearchParams } from 'react-router-dom'
import { Box } from '@mui/material'
import FormInput from '../../components/common/FormInput.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { useOrganiserEvents } from '../../hooks/useOrganiserEvents.js'
import { formatDate } from '../../utils/format.js'

/** Picks one published or completed event (kept in ?event=) and renders it. */
export default function EventSelector({ children }) {
  const [params, setParams] = useSearchParams()
  const state = useOrganiserEvents()
  return (
    <AsyncView state={state}>
      {(all) => {
        const events = all.filter((e) => ['published', 'completed', 'cancelled'].includes(e.status)).sort((a, b) => new Date(b.start) - new Date(a.start))
        if (!events.length) return <EmptyState title="No published events" message="Registrations and analytics appear after an event is published." />
        const event = events.find((e) => e.id === params.get('event')) || events[0]
        return (
          <>
            <Box sx={{ maxWidth: 440, mx: 'auto', mb: 2.5 }}>
              <FormInput name="event" label="Event" options={events.map((e) => [e.id, `${e.title} (${formatDate(e.start)})`])}
                form={{ event: event.id }} onChange={(_, v) => setParams({ event: v })} />
            </Box>
            <Box key={event.id}>{children(event)}</Box>
          </>
        )
      }}
    </AsyncView>
  )
}
