import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Box, Button } from '@mui/material'
import { ConfirmationDialog } from '../components/common/Dialogs.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { useToast } from '../context/ToastContext.jsx'
import { approvalApi } from '../services/index.js'
import { toApproval } from '../utils/approvals.js'
import { DEMO_OTP } from './accounts.js'

const ACTIONS = [
  ['approve', 'Approve', 'success', 'contained'],
  ['request_changes', 'Request Modifications', 'warning', 'outlined'],
  ['reject', 'Reject', 'error', 'outlined'],
]

/**
 * Demo-only shortcut. It calls the same link-and-code decision API as the emailed page,
 * filling in the demo token and code. The real backend gives the console no decision route.
 */
export default function FacultyDecision({ eventId, onDone }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(null)
  const state = useAsync(async () => (await approvalApi.faculty('pending')).map(toApproval).find((a) => a.eventKey === eventId) || null, [eventId])
  const token = state.data?.demoToken
  if (!token) return null

  const decide = ([decision, label]) => setDialog({
    title: `${label}?`, confirmLabel: label, danger: decision === 'reject',
    input: { label: decision === 'approve' ? 'Comment (optional)' : 'Feedback for the organiser', required: decision !== 'approve' },
    onConfirm: async (comment) => {
      await approvalApi.decide(token, { otp: DEMO_OTP, decision, ...(comment ? { comment } : {}) })
      toast.success('Decision recorded.')
      state.reload()
      onDone()
    },
  })

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Alert severity="info">Demo shortcut. On the live system, faculty decide through an emailed link and a one-time code.</Alert>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {ACTIONS.map((a) => <Button key={a[0]} color={a[2]} variant={a[3]} onClick={() => decide(a)}>{a[1]}</Button>)}
        <Button component={Link} to={`/approve/${token}`}>Preview the emailed approval page</Button>
      </Box>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </Box>
  )
}
