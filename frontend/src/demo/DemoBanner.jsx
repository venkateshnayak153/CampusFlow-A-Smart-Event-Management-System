import { useState } from 'react'
import { Alert, Button } from '@mui/material'
import { ConfirmationDialog } from '../components/common/Dialogs.jsx'
import { resetDb } from './db.js'
import { tokenStore } from '../utils/storage.js'

export default function DemoBanner() {
  const [dialog, setDialog] = useState(null)
  const reset = () => setDialog({
    title: 'Reset demo data?', confirmLabel: 'Reset', danger: true,
    message: 'Everything you changed in this demo is discarded and dates are refreshed. You will be signed out.',
    onConfirm: async () => { resetDb(); tokenStore.clear(); window.location.assign('/') },
  })
  return (
    <>
      <Alert severity="info" square sx={{ py: 0, borderRadius: 0 }} action={<Button color="inherit" size="small" onClick={reset}>Reset demo</Button>}>
        Demo mode: fictional sample data saved only in this browser.
      </Alert>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}
