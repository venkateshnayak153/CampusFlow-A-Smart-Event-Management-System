import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Alert, Box, Button, Container, TextField } from '@mui/material'
import EventDetailsCard from '../../components/events/EventDetailsCard.jsx'
import { Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ConfirmationDialog } from '../../components/common/Dialogs.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { approvalApi } from '../../services/index.js'
import { toEvent } from '../../utils/models.js'
import { formatDateTime } from '../../utils/format.js'
import { DEMO_MODE } from '../../services/config.js'
import { DEMO_OTP } from '../../demo/accounts.js'

const ACTIONS = {
  approve: { label: 'Approve', color: 'success', done: 'approved' },
  request_changes: { label: 'Request Modifications', color: 'warning', done: 'changes_requested', feedback: true },
  reject: { label: 'Reject', color: 'error', done: 'rejected', feedback: true },
}

function explain(error) {
  if (error.code === 'OTP_INVALID') {
    const left = error.details?.attemptsLeft
    return `That code is not correct.${left !== undefined ? ` Attempts left: ${left}.` : ''}`
  }
  if (error.code === 'ALREADY_DECIDED') {
    const d = error.details || {}
    const who = d.decidedBy || d.approverEmail
    return `This proposal has already been decided${who ? ` by ${who}` : ''}${d.decidedAt ? ` on ${formatDateTime(d.decidedAt)}` : ''}.`
  }
  return error.message
}

/** Public page behind APP_BASE_URL/approve/<token>. Opening it changes nothing on the server. */
export default function ApprovalLinkPage() {
  const { token } = useParams()
  const summary = useAsync(() => approvalApi.link(token), [token])
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [message, setMessage] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [outcome, setOutcome] = useState(null)

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const sendCode = async () => {
    try {
      await approvalApi.sendOtp(token)
      setSent(true)
      setCooldown(60)
      setMessage({ severity: 'info', text: 'A 6-digit code has been emailed to the coordinator address.' })
    } catch (e) {
      setMessage({ severity: 'error', text: explain(e) })
    }
  }

  const start = (key) => {
    const a = ACTIONS[key]
    if (!/^\d{6}$/.test(otp)) { setMessage({ severity: 'error', text: 'Enter the 6-digit code first.' }); return }
    setMessage(null)
    setDialog({
      title: `${a.label}?`,
      message: 'This records your decision and cannot be undone from this page.',
      confirmLabel: a.label,
      danger: key === 'reject',
      input: { label: a.feedback ? 'Feedback for the organiser' : 'Comment (optional)', required: Boolean(a.feedback) },
      onConfirm: async (comment) => {
        try {
          await approvalApi.decide(token, { otp, decision: key, ...(comment ? { comment } : {}) })
          setOutcome(a.done)
        } catch (e) {
          throw new Error(explain(e))
        }
      },
    })
  }

  return (
    <Container maxWidth="md" sx={{ py: 5 }}>
      <AsyncView state={summary}>
        {(data) => (
          <EventDetailsCard event={toEvent(data.event || data)} badge={<StatusBadge status={outcome || 'pending'} />}>
            <Section title="Your decision">
              {outcome ? <Alert severity="success">Your decision has been recorded. You can close this page.</Alert> : (
                <Box sx={{ display: 'grid', gap: 2 }}>
                  <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Button variant="outlined" onClick={sendCode} disabled={cooldown > 0}>
                      {cooldown > 0 ? `Resend in ${cooldown}s` : sent ? 'Resend code' : 'Email me a code'}
                    </Button>
                    <TextField label="6-digit code" value={otp} sx={{ maxWidth: 200 }}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code' } }} />
                  </Box>
                  {DEMO_MODE && <Alert severity="info">Demo mode sends no email. Use the code {DEMO_OTP}.</Alert>}
                  {message && <Alert severity={message.severity}>{message.text}</Alert>}
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {Object.entries(ACTIONS).map(([key, a]) => (
                      <Button key={key} variant={key === 'approve' ? 'contained' : 'outlined'} color={a.color} onClick={() => start(key)}>{a.label}</Button>
                    ))}
                  </Box>
                </Box>
              )}
            </Section>
          </EventDetailsCard>
        )}
      </AsyncView>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </Container>
  )
}
