import { Alert, Box, Button } from '@mui/material'
import FormInput from '../common/FormInput.jsx'

/** Shown after the code is sent. demoCode is only set in demo mode, where no email goes out. */
export default function OtpStep({ email, demoCode, onResend, busy, field }) {
  return (
    <Box sx={{ mt: 2 }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        Enter the 6-digit code sent to {email}.{demoCode && ` Demo mode: use ${demoCode}.`}
      </Alert>
      <FormInput name="otp" label="Verification code" autoComplete="one-time-code" {...field} />
      <Button onClick={onResend} disabled={busy}>Resend code</Button>
    </Box>
  )
}
