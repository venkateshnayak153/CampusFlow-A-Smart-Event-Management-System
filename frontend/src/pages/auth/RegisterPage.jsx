import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Button, Link as MuiLink, Typography } from '@mui/material'
import AuthLayout from './AuthLayout.jsx'
import RoleTabs from '../../components/auth/RoleTabs.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useForm } from '../../hooks/useForm.js'
import { authApi } from '../../services/index.js'
import { collect, isEmail, serverFieldErrors } from '../../utils/validators.js'
import { AUTH_ROLES, DEPARTMENTS, YEARS, homeFor } from '../../utils/constants.js'

// Registration policy: anyone can sign up as a student. Faculty and admin sign-ups are open to
// anyone who holds the secret key issued for that role, so each of those tabs asks for it.
export default function RegisterPage() {
  const { role = 'student' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  if (!AUTH_ROLES[role]) return <Navigate to="/register" replace />
  if (user) return <Navigate to={homeFor(user)} replace />

  return (
    <AuthLayout title="Create your account" subtitle={role === 'student' ? 'Student sign-up takes a minute.' : `Enter your ${AUTH_ROLES[role].label.toLowerCase()} secret key to register.`}>
      <RoleTabs value={role} onChange={(next) => navigate(`/register/${next}`)} />
      <RegisterForm key={role} role={role} />
    </AuthLayout>
  )
}

function RegisterForm({ role }) {
  const navigate = useNavigate()
  const isStudent = role === 'student'
  const { values, errors, setErrors, set } = useForm({ name: '', email: '', password: '', confirm: '', usn: '', department: '', year: '', secretKey: '' })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const found = collect({
      name: values.name.trim().length < 2 && 'Enter your full name.',
      email: !isEmail(values.email) && 'Enter a valid college email address.',
      password: values.password.length < 8 && 'Use at least 8 characters.',
      confirm: values.confirm !== values.password && 'Passwords do not match.',
      usn: isStudent && !values.usn.trim() && 'Enter your student ID (USN).',
      department: (isStudent || role === 'faculty') && !values.department && 'Choose your department.',
      year: isStudent && !values.year && 'Choose your year.',
      secretKey: !isStudent && !values.secretKey.trim() && `Enter the ${role} secret key.`,
    })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setFailure('')
    try {
      const body = { name: values.name.trim(), email: values.email.trim(), password: values.password, role }
      if (isStudent) Object.assign(body, { usn: values.usn.trim(), department: values.department, year: Number(values.year) })
      else {
        body.secretKey = values.secretKey.trim()
        if (values.department) body.department = values.department
      }
      await authApi.register(body)
      navigate(`/login/${role}`, { state: { registered: true, email: body.email } })
    } catch (err) {
      setErrors(serverFieldErrors(err))
      setFailure(err.message)
      setBusy(false)
    }
  }
  const field = { form: values, errors, onChange: set }

  return (
    <Box component="form" noValidate onSubmit={submit}>
        {failure && <Alert severity="error" sx={{ mb: 2 }}>{failure}</Alert>}
        <Box className="cf-form">
          <Box className="cf-full"><FormInput name="name" label="Full name" autoComplete="name" {...field} /></Box>
          <Box className="cf-full"><FormInput name="email" label="College email" type="email" autoComplete="email" {...field} /></Box>
          <FormInput name="password" label="Password" type="password" autoComplete="new-password" helperText="At least 8 characters" {...field} />
          <FormInput name="confirm" label="Confirm password" type="password" autoComplete="new-password" {...field} />
          {isStudent && <Box className="cf-full"><FormInput name="usn" label="Student ID (USN)" {...field} /></Box>}
          {(isStudent || role === 'faculty') && <FormInput name="department" label="Department" options={DEPARTMENTS} {...field} />}
          {isStudent && <FormInput name="year" label="Year" options={YEARS.map((y) => [y, `Year ${y}`])} {...field} />}
          {!isStudent && (
            <Box className="cf-full">
              <FormInput name="secretKey" label={`${AUTH_ROLES[role].label} secret key`} type="password" autoComplete="off" helperText="Given to you by the college. Required to create this type of account." {...field} />
            </Box>
          )}
        </Box>
        <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} sx={{ mt: 3 }}>{busy ? 'Creating account…' : 'Register'}</Button>
        <Typography align="center" sx={{ mt: 2 }}>Already registered? <MuiLink component={Link} to={`/login/${role}`}>Login</MuiLink></Typography>
    </Box>
  )
}
