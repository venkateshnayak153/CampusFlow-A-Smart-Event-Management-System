import { useState } from 'react'
import { Alert, Box, Button, Typography } from '@mui/material'
import FormInput from '../../components/common/FormInput.jsx'
import { useForm } from '../../hooks/useForm.js'
import { clubApi } from '../../services/index.js'
import { collect, isEmail } from '../../utils/validators.js'
import { DEPARTMENTS } from '../../utils/constants.js'

export default function ClubForm({ club, onSaved, onCancel }) {
  const [first, second] = club.facultyCoordinators || []
  const { values, errors, setErrors, set } = useForm({
    name: club.name || '', description: club.description || '', department: club.department || '',
    name1: first?.name || '', email1: first?.email || '', name2: second?.name || '', email2: second?.email || '',
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const wantsSecond = values.name2.trim() || values.email2.trim()
    const found = collect({
      name: values.name.trim().length < 2 && 'Enter the club name.',
      name1: !values.name1.trim() && 'Enter the coordinator name.',
      email1: !isEmail(values.email1) && 'Enter a valid email.',
      name2: wantsSecond && !values.name2.trim() && 'Enter the coordinator name.',
      email2: wantsSecond && ((!isEmail(values.email2) && 'Enter a valid email.')
        || (values.email2.toLowerCase() === values.email1.toLowerCase() && 'Use a different email.')),
    })
    setErrors(found)
    if (Object.keys(found).length) return
    const body = {
      name: values.name.trim(),
      description: values.description.trim(),
      ...(values.department ? { department: values.department } : {}),
      facultyCoordinators: [
        { name: values.name1.trim(), email: values.email1.trim() },
        ...(wantsSecond ? [{ name: values.name2.trim(), email: values.email2.trim() }] : []),
      ],
    }
    setBusy(true)
    setFailure('')
    try {
      if (club._id) await clubApi.update(club._id, body)
      else await clubApi.submit(body)
      await onSaved(club._id ? 'Club updated.' : 'Club submitted for verification.')
    } catch (err) {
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
      <Typography sx={{ fontWeight: 650 }}>Faculty coordinator</Typography>
      <Box className="cf-form"><FormInput name="name1" label="Name" {...field} /><FormInput name="email1" label="Email" {...field} /></Box>
      <Typography sx={{ fontWeight: 650 }}>Second coordinator (optional)</Typography>
      <Box className="cf-form"><FormInput name="name2" label="Name" {...field} /><FormInput name="email2" label="Email" {...field} /></Box>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
      </Box>
    </Box>
  )
}
