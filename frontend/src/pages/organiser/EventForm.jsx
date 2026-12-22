import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Box, Button, Checkbox, FormControlLabel, Typography } from '@mui/material'
import { Section, StatusBadge } from '../../components/common/Basics.jsx'
import { Modal } from '../../components/common/Dialogs.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import AudiencePicker from '../../components/events/AudiencePicker.jsx'
import EventDetailsCard from '../../components/events/EventDetailsCard.jsx'
import ClashPanel from '../../components/events/ClashPanel.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useForm } from '../../hooks/useForm.js'
import { eventApi } from '../../services/index.js'
import { droppedFields, payloadFromForm, scheduleErrors, validateEventForm, validateScheduleCheck } from '../../utils/eventForm.js'
import { serverFieldErrors } from '../../utils/validators.js'
import { BUDGET_ADMIN_THRESHOLD, EVENT_TYPES } from '../../utils/constants.js'
import { dateKey, timeKey, titleCase } from '../../utils/format.js'

const MAX_POSTER = 2 * 1024 * 1024

export default function EventForm({ venues, clubs, existingId, initial, posterUrl }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { values, setValues, errors, setErrors, set } = useForm(initial)
  // Remembered after the first save so a retry updates the draft instead of creating a duplicate.
  const savedId = useRef(existingId || null)
  // The same fact as state, because a ref must not be read while rendering.
  const [isSaved, setIsSaved] = useState(Boolean(existingId))
  const [poster, setPoster] = useState({ file: null, preview: '' })
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState('')
  const [notices, setNotices] = useState([])
  const [failure, setFailure] = useState('')
  const [clash, setClash] = useState(null)
  const [checkError, setCheckError] = useState('')
  const [picked, setPicked] = useState('')

  useEffect(() => () => { if (poster.preview) URL.revokeObjectURL(poster.preview) }, [poster.preview])

  const venue = venues.find((v) => v._id === values.venueId)
  const field = {
    form: values, errors,
    onChange: (n, v) => {
      set(n, v)
      setClash(null)
      setCheckError('')
      if (['date', 'startTime', 'endTime'].includes(n)) {
        // Check the schedule as it is typed, not only on save
        const next = { ...values, [n]: v }
        setErrors((e) => ({ ...e, ...scheduleErrors(next) }))
      }
    },
  }

  const choosePoster = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > MAX_POSTER) {
      setErrors((x) => ({ ...x, poster: 'Choose a PNG, JPEG or WebP image up to 2 MB.' }))
      return
    }
    setErrors((x) => ({ ...x, poster: undefined }))
    setPoster({ file, preview: URL.createObjectURL(file) })
  }

  const check = (forSubmit) => {
    const found = validateEventForm(values, venue, forSubmit)
    setErrors(found)
    if (Object.keys(found).length) { setFailure('Please correct the highlighted fields.'); return false }
    setFailure('')
    return true
  }

  const save = async () => {
    const body = payloadFromForm(values)
    const saved = savedId.current ? await eventApi.update(savedId.current, body) : await eventApi.create(body)
    savedId.current = saved._id || saved.id
    setIsSaved(true)
    const warnings = []
    const dropped = droppedFields(body, saved)
    if (dropped.length) warnings.push(`The server did not store these fields: ${dropped.join(', ')}.`)
    if (poster.file) {
      try {
        await eventApi.uploadPoster(savedId.current, poster.file)
        setPoster((p) => ({ ...p, file: null }))
      } catch (e) {
        warnings.push(`The poster was not uploaded. ${e.message}`)
      }
    }
    setNotices(warnings)
    return savedId.current
  }

  const run = async (kind) => {
    setCheckError('')
    if (kind === 'check') {
      const found = validateScheduleCheck(values, venue)
      setErrors(found)
      setFailure('')
      if (Object.keys(found).length) { setCheckError(Object.values(found).join(' ')); return }
    } else if (!check(kind === 'submit')) return
    setBusy(kind)
    setClash(null)
    try {
      if (kind === 'check') {
        setClash(await eventApi.checkClash({ ...payloadFromForm(values), ...(savedId.current ? { eventId: savedId.current } : {}) }))
      } else {
        const id = await save()
        if (kind === 'draft') toast.success('Draft saved.')
        else {
          await eventApi.submit(id)
          toast.success('Submitted for approval.')
          navigate(`/organiser/events/${id}`)
          return
        }
      }
    } catch (e) {
      if (kind === 'check') setCheckError(e.message)
      if (e.code === 'CLASH_DETECTED') setClash({ clear: false, ...e.details })
      else {
        setErrors(serverFieldErrors(e))
        setFailure(kind === 'submit' && savedId.current ? `Your draft is saved, but it was not submitted. ${e.message}` : e.message)
      }
    }
    setBusy('')
  }

  const pick = (s, key) => {
    setPicked(key)
    setValues((v) => ({ ...v, venueId: s.venueId, date: dateKey(s.start), startTime: timeKey(s.start), endTime: timeKey(s.end) }))
    toast.info('Slot applied to the form. Check it again before submitting.')
  }

  const previewEvent = () => {
    const body = payloadFromForm(values)
    return {
      ...body, venueName: venue?.name, venue,
      clubName: clubs.find((c) => c._id === values.clubId)?.name,
      posterUrl: poster.preview || posterUrl,
    }
  }
  const needsAdmin = Number(values.budget) > BUDGET_ADMIN_THRESHOLD || values.externalGuests

  return (
    <Box component="form" noValidate onSubmit={(e) => e.preventDefault()} sx={{ display: 'grid', gap: 2.5, maxWidth: 900, mx: 'auto' }}>
      <Section title="1. Basics">
        <Box className="cf-form">
          <FormInput name="clubId" label="Organising club" options={clubs.map((c) => [c._id, c.name])} {...field} disabled={isSaved || clubs.length === 1} helperText="Only clubs you were assigned to organise are listed." />
          <FormInput name="type" label="Event category" options={EVENT_TYPES.map((t) => [t, titleCase(t)])} {...field} />
          <Box className="cf-full"><FormInput name="title" label="Event title" {...field} /></Box>
          <Box className="cf-full"><FormInput name="description" label="Event description" multiline minRows={4} {...field} /></Box>
          <Box className="cf-full">
            <Typography component="label" htmlFor="poster" sx={{ display: 'block', mb: 1 }}>Event poster (PNG, JPEG or WebP, up to 2 MB)</Typography>
            <input id="poster" type="file" accept="image/png,image/jpeg,image/webp" onChange={choosePoster} />
            {errors.poster && <Typography color="error" variant="body2">{errors.poster}</Typography>}
            {(poster.preview || posterUrl) && <Box component="img" src={poster.preview || posterUrl} alt="Poster preview" sx={{ display: 'block', mt: 1.5, maxHeight: 180, borderRadius: 2 }} />}
          </Box>
        </Box>
      </Section>

      <Section title="2. Schedule and venue">
        <Box className="cf-form">
          <FormInput name="date" label="Event date" type="date" {...field} slotProps={{ htmlInput: { min: dateKey(new Date()) } }} />
          <FormInput name="venueId" label="Venue" options={venues.map((v) => [v._id, `${v.name} (capacity ${v.capacity})`])} {...field}
            helperText={venues.length ? undefined : 'No venues yet. Ask an administrator to add one.'} />
          <FormInput name="startTime" label="Start time" type="time" {...field} />
          <FormInput name="endTime" label="End time" type="time" {...field} slotProps={{ htmlInput: { min: values.startTime || undefined } }} />
          <FormInput name="seatLimit" label="Maximum capacity (seats)" type="number" {...field} />
          <FormInput name="expectedTurnout" label="Expected turnout" type="number" {...field} />
          <FormInput name="opensDate" label="Registration start date" type="date" helperText="Leave empty to open once approved" {...field} />
          <FormInput name="opensTime" label="Registration start time" type="time" {...field} />
          <FormInput name="closesDate" label="Registration deadline date" type="date" helperText="Defaults to the event start" {...field} />
          <FormInput name="closesTime" label="Registration deadline time" type="time" {...field} />
        </Box>
        <Button sx={{ mt: 2 }} variant="outlined" disabled={Boolean(busy)} onClick={() => run('check')}>
          {busy === 'check' ? 'Checking…' : 'Check for conflicts'}
        </Button>
        {checkError && <Alert severity="error" sx={{ mt: 2 }}>{checkError}</Alert>}
        {!values.audience.length && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Select an audience in section 3 to include audience clashes.</Typography>}
      </Section>

      {clash && <ClashPanel result={clash} onPick={pick} selected={picked} />}

      <Section title="3. Participation">
        <Box sx={{ display: 'grid', gap: 2 }}>
          <AudiencePicker value={values.audience} onChange={(v) => field.onChange('audience', v)} error={errors.audience} />
          <FormInput name="eligibility" label="Eligibility criteria" multiline minRows={2} {...field} />
          <FormInput name="rules" label="Event rules" multiline minRows={3} {...field} />
        </Box>
      </Section>

      <Section title="4. Resources and approval">
        <Box sx={{ display: 'grid', gap: 2 }}>
          <FormInput name="requiredResources" label="Required resources" multiline minRows={2} {...field} />
          <FormInput name="budget" label="Budget (INR)" type="number" {...field} />
          <FormControlLabel label="External guests are attending"
            control={<Checkbox checked={values.externalGuests} onChange={(e) => field.onChange('externalGuests', e.target.checked)} />} />
          {values.externalGuests && <FormInput name="guestDetails" label="Guest details" multiline minRows={2} {...field} />}
          {needsAdmin && <Alert severity="info">This event will also need administrator approval.</Alert>}
        </Box>
      </Section>

      {failure && <Alert severity="error">{failure}</Alert>}
      {notices.map((n) => <Alert key={n} severity="warning">{n}</Alert>)}
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <Button variant="outlined" disabled={Boolean(busy)} onClick={() => run('draft')}>{busy === 'draft' ? 'Saving…' : 'Save Draft'}</Button>
        <Button disabled={Boolean(busy)} onClick={() => { if (check(false)) setPreview(true) }}>Preview Event</Button>
        <Button variant="contained" disabled={Boolean(busy)} onClick={() => run('submit')}>{busy === 'submit' ? 'Submitting…' : 'Submit for Approval'}</Button>
        <Button component={Link} to="/organiser/events">Back to My Events</Button>
      </Box>

      <Modal open={preview} title="Event preview" maxWidth="md" onClose={() => setPreview(false)} actions={<Button onClick={() => setPreview(false)}>Close</Button>}>
        {preview && <EventDetailsCard event={previewEvent()} badge={<StatusBadge status="draft" />} />}
      </Modal>
    </Box>
  )
}