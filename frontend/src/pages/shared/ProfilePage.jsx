import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Avatar, Box, Button, Typography } from '@mui/material'
import { DetailList, PageHeader, Section } from '../../components/common/Basics.jsx'
import { Modal } from '../../components/common/Dialogs.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { useForm } from '../../hooks/useForm.js'
import { loadRegistrations } from '../../hooks/useStudentData.js'
import { authApi } from '../../services/index.js'
import { isActiveRegistration } from '../../utils/models.js'
import { formatDate, initials, titleCase } from '../../utils/format.js'

function RegisteredEvents() {
  const state = useAsync(loadRegistrations, [])
  if (state.loading) return <Typography>Loading…</Typography>
  const { list = [], error } = state.data || {}
  if (error) return <Typography color="text.secondary">{error.message}</Typography>
  const active = list.filter(isActiveRegistration)
  if (!active.length) return <Typography color="text.secondary">No registered events.</Typography>
  return active.map((r) => (
    <Box key={r.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1 }}>
      <Link to={`/student/events/${r.eventKey}`}>{r.event?.title || 'Event'}</Link>
      <Typography variant="body2" color="text.secondary">{formatDate(r.event?.start)}</Typography>
    </Box>
  ))
}

function EditProfile({ user, onClose, onSaved }) {
  const { values, errors, setErrors, set } = useForm({ name: user.name })
  const [failure, setFailure] = useState('')
  const save = async (e) => {
    e.preventDefault()
    if (values.name.trim().length < 2) { setErrors({ name: 'Enter your full name.' }); return }
    try { await authApi.updateProfile({ name: values.name.trim() }); await onSaved() } catch (err) { setFailure(err.message) }
  }
  return (
    <Box component="form" noValidate onSubmit={save} sx={{ display: 'grid', gap: 2, pt: 1 }}>
      {failure && <Alert severity="error">{failure}</Alert>}
      <FormInput name="name" label="Full name" form={values} errors={errors} onChange={set} />
      <Typography variant="body2" color="text.secondary">Email, department and student ID are managed by an administrator.</Typography>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button onClick={onClose}>Cancel</Button><Button type="submit" variant="contained">Save</Button>
      </Box>
    </Box>
  )
}

function ChangePassword() {
  const toast = useToast()
  const empty = { currentPassword: '', newPassword: '', confirm: '' }
  const { values, setValues, errors, setErrors, set } = useForm(empty)
  const submit = async (e) => {
    e.preventDefault()
    if (!values.currentPassword) { setErrors({ currentPassword: 'Enter your current password.' }); return }
    if (values.newPassword.length < 8) { setErrors({ newPassword: 'Use at least 8 characters.' }); return }
    if (values.newPassword !== values.confirm) { setErrors({ confirm: 'Passwords do not match.' }); return }
    try {
      await authApi.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword })
      setValues(empty)
      toast.success('Password changed.')
    } catch (err) { toast.error(err.message) }
  }
  const field = { type: 'password', form: values, errors, onChange: set }
  return (
    <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2, maxWidth: 420, mx: 'auto' }}>
      <FormInput name="currentPassword" label="Current password" {...field} />
      <FormInput name="newPassword" label="New password" {...field} />
      <FormInput name="confirm" label="Confirm new password" {...field} />
      <Button type="submit" variant="outlined" sx={{ justifySelf: 'start' }}>Change password</Button>
    </Box>
  )
}

export default function ProfilePage({ area }) {
  const { user, refresh } = useAuth()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  return (
    <Box sx={{ display: 'grid', gap: 2.5, maxWidth: 820, mx: 'auto' }}>
      <PageHeader title="Profile" actions={<Button variant="contained" onClick={() => setEditing(true)}>Edit Profile</Button>} />
      <Section>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 3 }}>
          <Avatar src={user.avatarUrl} alt="" sx={{ width: 72, height: 72, bgcolor: 'primary.main', color: 'primary.contrastText', fontSize: 26 }}>{initials(user.name)}</Avatar>
          <Typography variant="h6">{user.name}</Typography>
        </Box>
        <DetailList items={[
          ['Email', user.email], ['Role', titleCase(user.role)], ['Department', user.department],
          ...(user.role === 'student' ? [['Student ID', user.usn], ['Year', user.year]] : []),
        ]} />
      </Section>
      {area === 'student' && <Section title="Registered events"><RegisteredEvents /></Section>}
      <Section title="Security"><ChangePassword /></Section>
      <Modal open={editing} title="Edit Profile" onClose={() => setEditing(false)}>
        <EditProfile user={user} onClose={() => setEditing(false)} onSaved={async () => { await refresh(); setEditing(false); toast.success('Profile updated.') }} />
      </Modal>
    </Box>
  )
}
