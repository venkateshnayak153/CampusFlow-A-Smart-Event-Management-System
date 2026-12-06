import { useState } from 'react'
import { Alert, Box, Button } from '@mui/material'
import FormInput from '../../components/common/FormInput.jsx'
import { useForm } from '../../hooks/useForm.js'
import { adminApi } from '../../services/index.js'
import { collect, isEmail } from '../../utils/validators.js'
import { DEPARTMENTS, ROLES } from '../../utils/constants.js'
import { titleCase } from '../../utils/format.js'

export default function UserForm({ onSaved, onCancel }) {
  const { values, errors, setErrors, set } = useForm({ name: '', email: '', password: '', role: 'faculty', department: '' })
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    const found = collect({
      name: values.name.trim().length < 2 && 'Enter a name.',
      email: !isEmail(values.email) && 'Enter a valid email.',
      password: values.password.length < 8 && 'Use at least 8 characters.',
    })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const { department, ...body } = values
      await adminApi.createUser({ ...body, ...(department ? { department } : {}) })
      onSaved()
    } catch (err) { setFailure(err.message); setBusy(false) }
  }
  const field = { form: values, errors, onChange: set }
  return (
    <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2, pt: 1 }}>
      {failure && <Alert severity="error">{failure}</Alert>}
      <FormInput name="name" label="Full name" {...field} />
      <FormInput name="email" label="Email" type="email" {...field} />
      <FormInput name="password" label="Temporary password" type="password" autoComplete="new-password" {...field} />
      <FormInput name="role" label="Role" options={ROLES.map((r) => [r, titleCase(r)])} {...field} />
      <FormInput name="department" label="Department (optional)" options={[['', 'None'], ...DEPARTMENTS]} {...field} />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button onClick={onCancel}>Cancel</Button><Button type="submit" variant="contained" disabled={busy}>Create</Button>
      </Box>
    </Box>
  )
}
