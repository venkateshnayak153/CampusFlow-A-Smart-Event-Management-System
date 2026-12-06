import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Alert, Box, Button, Link as MuiLink, Typography } from '@mui/material'
import AuthLayout from './AuthLayout.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useForm } from '../../hooks/useForm.js'
import { authApi } from '../../services/index.js'
import { collect, isEmail, serverFieldErrors } from '../../utils/validators.js'
import { DEPARTMENTS, YEARS, homeFor } from '../../utils/constants.js'

// Registration policy: self sign-up always creates a student. Faculty, volunteer and admin
// accounts are created by an administrator, so there is deliberately no role selector.
export default function RegisterPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { values, errors, setErrors, set } = useForm({ name: '', email: '', password: '', confirm: '', usn: '', department: '', year: '' })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  if (user) return <Navigate to={homeFor(user)} replace />

  const submit = async (e) => {
    e.preventDefault()
    const found = collect({
      name: values.name.trim().length < 2 && 'Enter your full name.',
      email: !isEmail(values.email) && 'Enter a valid college email address.',
      password: values.password.length < 8 && 'Use at least 8 characters.',
      confirm: values.confirm !== values.password && 'Passwords do not match.',
      usn: !values.usn.trim() && 'Enter your student ID (USN).',
      department: !values.department && 'Choose your department.',
      year: !values.year && 'Choose your year.',
    })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setFailure('')
    try {
      const { confirm, ...body } = values
      await authApi.register({ ...body, name: body.name.trim(), email: body.email.trim(), usn: body.usn.trim(), year: Number(body.year) })
      navigate('/login', { state: { registered: true, email: body.email.trim() } })
    } catch (err) {
      setErrors(serverFieldErrors(err))
      setFailure(err.message)
      setBusy(false)
    }
  }
  const field = { form: values, errors, onChange: set }

  return (
    <AuthLayout title="Create your account" subtitle="Student sign-up. Faculty and staff accounts are issued by an administrator.">
      <Box component="form" noValidate onSubmit={submit}>
        {failure && <Alert severity="error" sx={{ mb: 2 }}>{failure}</Alert>}
        <Box className="cf-form">
          <Box className="cf-full"><FormInput name="name" label="Full name" autoComplete="name" {...field} /></Box>
          <Box className="cf-full"><FormInput name="email" label="College email" type="email" autoComplete="email" {...field} /></Box>
          <FormInput name="password" label="Password" type="password" autoComplete="new-password" helperText="At least 8 characters" {...field} />
          <FormInput name="confirm" label="Confirm password" type="password" autoComplete="new-password" {...field} />
          <Box className="cf-full"><FormInput name="usn" label="Student ID (USN)" {...field} /></Box>
          <FormInput name="department" label="Department" options={DEPARTMENTS} {...field} />
          <FormInput name="year" label="Year" options={YEARS.map((y) => [y, `Year ${y}`])} {...field} />
        </Box>
        <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} sx={{ mt: 3 }}>{busy ? 'Creating account…' : 'Register'}</Button>
        <Typography align="center" sx={{ mt: 2 }}>Already registered? <MuiLink component={Link} to="/login">Login</MuiLink></Typography>
      </Box>
    </AuthLayout>
  )
}
