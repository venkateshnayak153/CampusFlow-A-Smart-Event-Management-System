import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import { DetailList, PageHeader, Section } from '../../components/common/Basics.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import DatePicker from '../../components/common/DatePicker.jsx'
import ClashPanel from '../../components/events/ClashPanel.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { useOrganiserEvents } from '../../hooks/useOrganiserEvents.js'
import { eventApi, venueApi } from '../../services/index.js'
import { dateKey, formatDate, formatRange, timeKey, toIso } from '../../utils/format.js'

function BusySlots({ venueId, date }) {
  const state = useAsync(() => venueApi.availability(venueId, date), [venueId, date])
  return (
    <AsyncView state={state}>
      {({ busySlots }) => (busySlots.length
        ? <Box component="ul" sx={{ pl: 2.5, m: 0 }}>{busySlots.map((s) => <li key={s.id}>{formatRange(s.start, s.end)}: {s.title}</li>)}</Box>
        : <Typography color="text.secondary">No bookings for this venue on this date.</Typography>)}
    </AsyncView>
  )
}

function Scheduler({ draft, venues, onSaved }) {
  const toast = useToast()
  const initial = { date: dateKey(draft.start), startTime: timeKey(draft.start), endTime: timeKey(draft.end), venueId: draft.venueKey }
  const [slot, setSlot] = useState(initial)
  const [result, setResult] = useState(null)
  const [picked, setPicked] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name, value) => { setSlot((s) => ({ ...s, [name]: value })); setResult(null); setError('') }
  const start = toIso(slot.date, slot.startTime)
  const end = toIso(slot.date, slot.endTime)
  const usable = start && end && end > start && slot.venueId
  const venueName = venues.find((v) => v._id === slot.venueId)?.name
  const changed = JSON.stringify(slot) !== JSON.stringify(initial)

  const guard = async (fn) => {
    setBusy(true)
    setError('')
    try { await fn() } catch (e) { setError(e.message) }
    setBusy(false)
  }
  const check = () => guard(async () => setResult(await eventApi.checkClash({
    eventId: draft.id, clubId: draft.clubKey, venueId: slot.venueId, start, end,
    audience: draft.audience, expectedTurnout: draft.expectedTurnout, seatLimit: draft.seatLimit,
  })))
  const apply = () => guard(async () => {
    await eventApi.update(draft.id, { venueId: slot.venueId, start, end })
    toast.success('Schedule saved to the draft.')
    onSaved()
  })

  return (
    <Box className="cf-split">
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Section title="Choose a slot">
          <DatePicker value={slot.date} onChange={(d) => set('date', d)} />
          <Box className="cf-form" sx={{ mt: 2 }}>
            <FormInput name="startTime" label="Start time" type="time" form={slot} onChange={set} />
            <FormInput name="endTime" label="End time" type="time" form={slot} onChange={set} />
            <Box className="cf-full"><FormInput name="venueId" label="Venue" options={venues.map((v) => [v._id, v.name])} form={slot} onChange={set} /></Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
            <Button variant="contained" onClick={check} disabled={!usable || busy}>Check conflicts</Button>
            <Button variant="outlined" onClick={apply} disabled={!usable || busy || !changed || !result?.clear}>Save to draft</Button>
            <Button component={Link} to={`/organiser/events/${draft.id}/edit`}>Edit full event</Button>
          </Box>
        </Section>
        {error && <Alert severity="error">{error}</Alert>}
        <ClashPanel result={result} selected={picked} onPick={(s, key) => {
          setPicked(key)
          setSlot({ venueId: s.venueId, date: dateKey(s.start), startTime: timeKey(s.start), endTime: timeKey(s.end) })
          setResult(null)
        }} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Section title="Selection">
          <DetailList items={[
            ['Selected date', start ? formatDate(start) : '—'],
            ['Selected time', start && end ? formatRange(start, end) : '—'],
            ['Venue', venueName],
            ['Scheduling status', !result ? 'Not checked' : result.clear ? 'Clear' : 'Conflict'],
          ]} />
        </Section>
        {slot.venueId && slot.date && <Section title="Venue bookings"><BusySlots venueId={slot.venueId} date={slot.date} /></Section>}
      </Box>
    </Box>
  )
}

export default function SchedulingPage() {
  const [params, setParams] = useSearchParams()
  const events = useOrganiserEvents()
  const venues = useAsync(() => venueApi.list(), [])
  return (
    <>
      <PageHeader title="Event Scheduling" subtitle="Check a draft against the server's clash rules." />
      <AsyncView state={events}>
        {(list) => {
          const drafts = list.filter((e) => e.status === 'draft')
          if (!drafts.length) return <EmptyState title="No drafts to schedule" action={<Button component={Link} to="/organiser/create" variant="contained">Create an event</Button>} />
          const draft = drafts.find((d) => d.id === params.get('event')) || drafts[0]
          return (
            <>
              <Box sx={{ maxWidth: 420, mx: 'auto', mb: 2 }}>
                <FormInput name="event" label="Draft event" options={drafts.map((d) => [d.id, d.title])} form={{ event: draft.id }} onChange={(_, v) => setParams({ event: v })} />
              </Box>
              <AsyncView state={venues}>{(v) => <Scheduler key={`${draft.id}-${draft.updatedAt}`} draft={draft} venues={v} onSaved={events.reload} />}</AsyncView>
            </>
          )
        }}
      </AsyncView>
    </>
  )
}
