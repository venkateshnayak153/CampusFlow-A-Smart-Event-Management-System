import { useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Alert, Box, Button, Checkbox, FormControlLabel, Link as MuiLink, Typography } from '@mui/material'
import AuthLayout from './AuthLayout.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useForm } from '../../hooks/useForm.js'
import { collect, isEmail, serverFieldErrors } from '../../utils/validators.js'
import { homeFor } from '../../utils/constants.js'
import { DEMO_MODE } from '../../services/config.js'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../demo/accounts.js'

export default function LoginPage() {
  const { user, isOrganiser, login } = useAuth()
  const location = useLocation()
  const { values, errors, setErrors, set } = useForm({ email: location.state?.email || '', password: '' })
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  // A one-click demo sign-in goes to that role's dashboard, not to a page remembered from another account.
  const quick = useRef(false)

  const home = user && (isOrganiser ? '/organiser' : homeFor(user))
  if (user) return <Navigate to={(!quick.current && location.state?.from) || home} replace />

  const submit = async (e) => {
    e.preventDefault()
    const found = collect({
      email: !isEmail(values.email) && 'Enter a valid email address.',
      password: !values.password && 'Enter your password.',
    })
    setErrors(found)
    if (Object.keys(found).length) return
    quick.current = false
    setBusy(true)
    setFailure('')
    try {
      await login({ ...values, email: values.email.trim(), remember })
    } catch (err) {
      setErrors(serverFieldErrors(err))
      setFailure(err.message)
      setBusy(false)
    }
  }

  const demoLogin = async (email) => {
    quick.current = true
    setBusy(true)
    setFailure('')
    try {
      await login({ email, password: DEMO_PASSWORD, remember: true })
    } catch (err) {
      setFailure(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to CampusFlow.">
      <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
        {location.state?.registered && <Alert severity="success">Account created. Please sign in.</Alert>}
        {failure && <Alert severity="error">{failure}</Alert>}
        <FormInput name="email" label="Email" type="email" autoComplete="email" form={values} errors={errors} onChange={set} />
        <FormInput name="password" label="Password" type="password" autoComplete="current-password" form={values} errors={errors} onChange={set} />
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <FormControlLabel control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label="Remember me" />
          <MuiLink component={Link} to="/forgot-password">Forgot password?</MuiLink>
        </Box>
        <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</Button>
        <Typography align="center">New here? <MuiLink component={Link} to="/register">Register</MuiLink></Typography>
      </Box>
      {DEMO_MODE && (
        <Box sx={{ mt: 3, pt: 2, borderTop: 1, borderColor: 'divider' }}>
          <Typography sx={{ fontWeight: 650, mb: 1 }}>Try a demo account</Typography>
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr' }}>
            {DEMO_ACCOUNTS.map((a) => <Button key={a.email} variant="outlined" disabled={busy} onClick={() => demoLogin(a.email)}>{a.label}</Button>)}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Password for every demo account: {DEMO_PASSWORD}</Typography>
        </Box>
      )}
    </AuthLayout>
  )
}
