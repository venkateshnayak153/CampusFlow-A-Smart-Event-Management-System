import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Box, Button, Link as MuiLink } from '@mui/material'
import AuthLayout from './AuthLayout.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { useForm } from '../../hooks/useForm.js'
import { authApi } from '../../services/index.js'
import { isEmail } from '../../utils/validators.js'

export default function ForgotPasswordPage() {
  const { values, errors, setErrors, set } = useForm({ email: '' })
  const [status, setStatus] = useState({ busy: false, done: false, error: '' })

  const submit = async (e) => {
    e.preventDefault()
    if (!isEmail(values.email)) { setErrors({ email: 'Enter a valid email address.' }); return }
    setStatus({ busy: true, done: false, error: '' })
    try {
      await authApi.forgotPassword(values.email.trim())
      setStatus({ busy: false, done: true, error: '' })
    } catch (err) {
      setStatus({
        busy: false, done: false,
        error: err.code === 'ENDPOINT_UNAVAILABLE' ? 'Password reset is not available yet. Please contact your administrator.' : err.message,
      })
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Enter the email address on your account.">
      <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
        {status.done ? <Alert severity="success">If an account exists for that address, reset instructions have been sent.</Alert> : (
          <>
            {status.error && <Alert severity="error">{status.error}</Alert>}
            <FormInput name="email" label="Email" type="email" form={values} errors={errors} onChange={set} />
            <Button type="submit" variant="contained" disabled={status.busy}>{status.busy ? 'Submitting…' : 'Submit'}</Button>
          </>
        )}
        <MuiLink component={Link} to="/login" align="center">Back to login</MuiLink>
      </Box>
    </AuthLayout>
  )
}
