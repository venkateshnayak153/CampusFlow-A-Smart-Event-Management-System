import { useState } from 'react'
import { Alert, Box, Button } from '@mui/material'
import FormInput from '../../components/common/FormInput.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useForm } from '../../hooks/useForm.js'
import { clubApi } from '../../services/index.js'
import { collect, isEmail, serverFieldErrors } from '../../utils/validators.js'
import { DEPARTMENTS } from '../../utils/constants.js'

const COORDINATOR = [
  ['me', 'Myself'],
  ['other', 'Another faculty member'],
  ['both', 'Myself and another faculty member'],
]

const splitEmails = (text) => [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))]

/** Starting values when editing: work out who the coordinators are relative to the signed-in faculty. */
function initialCoordinator(club, myEmail) {
  const emails = (club.facultyCoordinators || []).map((c) => c.email)
  if (!emails.length || (emails.length === 1 && emails[0] === myEmail)) return { mode: 'me', other: '' }
  const others = emails.filter((e) => e !== myEmail)
  return { mode: emails.includes(myEmail) ? 'both' : 'other', other: others[0] || '' }
}

/** Faculty form a club: pick the faculty coordinator (yourself or someone else) and the student organisers. */
export default function ClubForm({ club, onSaved, onCancel }) {
  const { user } = useAuth()
  const myEmail = user.email.toLowerCase()
  const start = initialCoordinator(club, myEmail)
  const { values, errors, setErrors, set } = useForm({
    name: club.name || '', description: club.description || '', department: club.department || '',
    coordinator: start.mode, otherFaculty: start.other,
    organisers: (club.organisers || []).map((o) => o.email).filter(Boolean).join('\n'),
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const organiserEmails = splitEmails(values.organisers)
    const needsOther = values.coordinator !== 'me'
    const other = values.otherFaculty.trim().toLowerCase()
    const found = collect({
      name: values.name.trim().length < 2 && 'Enter the club name.',
      otherFaculty: needsOther && ((!isEmail(other) && 'Enter the faculty member’s email.')
        || (other === myEmail && 'Choose a different faculty member, or select “Myself”.')),
      organisers: (!organiserEmails.length && 'Assign at least one student organiser.')
        || (organiserEmails.length > 10 && 'Assign at most 10 organisers.')
        || (organiserEmails.some((m) => !isEmail(m)) && 'Every organiser needs a valid email address.'),
    })
    setErrors(found)
    if (Object.keys(found).length) return

    const facultyEmails = {
      me: [myEmail],
      other: [other],
      both: [myEmail, other],
    }[values.coordinator]
    const body = {
      name: values.name.trim(),
      description: values.description.trim(),
      ...(values.department ? { department: values.department } : {}),
      facultyEmails,
      organiserEmails,
    }
    setBusy(true)
    setFailure('')
    try {
      if (club._id) await clubApi.update(club._id, body)
      else await clubApi.submit(body)
      await onSaved(club._id ? 'Club updated.' : 'Club created and sent for administrator verification.')
    } catch (err) {
      setErrors(serverFieldErrors(err))
      setFailure(err.message)
      setBusy(false)
    }
  }
  const field = { form: values, errors, onChange: set }

  return (
    <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2, pt: 1 }}>
      {failure && <Alert severity="error">{failure}</Alert>}
      <FormInput name="name" label="Club name" {...field} />
      <FormInput name="description" label="Description" multiline minRows={3} {...field} />
      <FormInput name="department" label="Department (optional)" options={[['', 'None'], ...DEPARTMENTS]} {...field} />
      <FormInput name="coordinator" label="Faculty coordinator" options={COORDINATOR} {...field} />
      {values.coordinator !== 'me' && (
        <FormInput name="otherFaculty" label="Other faculty email" helperText="Must be a registered faculty account." {...field} />
      )}
      <FormInput name="organisers" label="Student organisers (emails)" multiline minRows={3}
        helperText="One email per line. They must be registered student accounts; only they can create events for this club." {...field} />
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : club._id ? 'Save' : 'Create club'}</Button>
      </Box>
    </Box>
  )
}
