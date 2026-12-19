import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Box, Button, Link as MuiLink } from '@mui/material'
import AuthLayout from './AuthLayout.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { useForm } from '../../hooks/useForm.js'
import { authApi } from '../../services/index.js'
import { collect, serverFieldErrors } from '../../utils/validators.js'

export default function ResetPasswordPage() {
  const { token } = useParams()
  const { values, errors, setErrors, set } = useForm({ password: '', confirm: '' })
  const [status, setStatus] = useState({ busy: false, done: false, error: '' })

  const submit = async (e) => {
    e.preventDefault()
    const found = collect({
      password: values.password.length < 8 && 'Use at least 8 characters.',
      confirm: values.confirm !== values.password && 'The passwords do not match.',
    })
    setErrors(found)
    if (Object.keys(found).length) return
    setStatus({ busy: true, done: false, error: '' })
    try {
      await authApi.resetPassword(token, values.password)
      setStatus({ busy: false, done: true, error: '' })
    } catch (err) {
      setErrors(serverFieldErrors(err))
      setStatus({ busy: false, done: false, error: err.message })
    }
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="Use at least 8 characters.">
      <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
        {status.done ? (
          <>
            <Alert severity="success">Your password has been updated.</Alert>
            <Button component={Link} to="/login" variant="contained">Go to login</Button>
          </>
        ) : (
          <>
            {status.error && <Alert severity="error">{status.error}</Alert>}
            <FormInput name="password" label="New password" type="password" form={values} errors={errors} onChange={set} />
            <FormInput name="confirm" label="Confirm password" type="password" form={values} errors={errors} onChange={set} />
            <Button type="submit" variant="contained" disabled={status.busy}>{status.busy ? 'Saving…' : 'Update password'}</Button>
          </>
        )}
        <MuiLink component={Link} to="/login" align="center">Back to login</MuiLink>
      </Box>
    </AuthLayout>
  )
}
