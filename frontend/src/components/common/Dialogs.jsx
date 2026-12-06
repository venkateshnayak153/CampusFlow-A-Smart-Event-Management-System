import { useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material'

export function Modal({ open, title, onClose, children, actions, maxWidth = 'sm' }) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      {actions && <DialogActions sx={{ px: 3, pb: 2 }}>{actions}</DialogActions>}
    </Dialog>
  )
}

function DialogBody({ config, onClose }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { title, message, confirmLabel = 'Confirm', danger, input } = config
  const min = input?.minLength ?? 1

  const submit = async () => {
    if (input?.required && text.trim().length < min) {
      setError(min > 1 ? `Please enter at least ${min} characters.` : 'This field is required.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await config.onConfirm(text.trim())
      onClose()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <Modal open title={title} onClose={busy ? undefined : onClose}
      actions={<>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" color={danger ? 'error' : 'primary'} onClick={submit} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </>}>
      {message && <Typography sx={{ mb: input ? 2 : 0 }}>{message}</Typography>}
      {input && (
        <TextField autoFocus multiline minRows={3} label={input.label} value={text} required={input.required}
          onChange={(e) => setText(e.target.value)} sx={{ mt: 1 }} />
      )}
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
    </Modal>
  )
}

/**
 * Confirmation dialog, optionally with a feedback text area.
 * config: null | { title, message, confirmLabel, danger, input: { label, required, minLength }, onConfirm(text) }
 */
export function ConfirmationDialog({ config, onClose }) {
  return config ? <DialogBody config={config} onClose={onClose} /> : null
}
