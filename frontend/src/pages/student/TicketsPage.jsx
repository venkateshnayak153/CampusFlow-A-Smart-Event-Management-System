import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Box, Button } from '@mui/material'
import { Download } from 'lucide-react'
import QrTicket from '../../components/events/QrTicket.jsx'
import { PageHeader } from '../../components/common/Basics.jsx'
import { Modal } from '../../components/common/Dialogs.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { registrationApi } from '../../services/index.js'
import { registrationBucket, toEvent, toRegistration } from '../../utils/models.js'
import { downloadTicket } from '../../utils/ticketImage.js'

// The server decides whether a QR may be shown (TICKET_NOT_RELEASED carries releaseAt).
async function loadTicket(registration) {
  try {
    return await registrationApi.ticket(registration.id)
  } catch (e) {
    return e.code === 'TICKET_NOT_RELEASED' ? { releaseAt: e.details?.releaseAt, message: e.message } : { message: e.message, failed: true }
  }
}

function TicketItem({ registration }) {
  const { user } = useAuth()
  const toast = useToast()
  const state = useAsync(() => loadTicket(registration), [registration.id])
  const [viewing, setViewing] = useState(false)
  const ticket = state.data
  const event = registration.event || toEvent(ticket?.event) || {}
  const download = () => downloadTicket({ event, studentName: user.name, qrPngDataUrl: ticket.qrPngDataUrl }).catch((e) => toast.error(e.message))
  const view = <QrTicket registration={{ ...registration, event }} ticket={state.loading ? { message: 'Loading QR code…' } : ticket} studentName={user.name} />

  return (
    <Box>
      {view}
      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
        {ticket?.qrPngDataUrl && <>
          <Button variant="contained" startIcon={<Download size={18} />} onClick={download}>Download Ticket</Button>
          <Button variant="outlined" onClick={() => setViewing(true)}>View Ticket</Button>
        </>}
        {(ticket?.failed || ticket?.releaseAt) && <Button onClick={state.reload}>Refresh</Button>}
      </Box>
      <Modal open={viewing} title="Your ticket" maxWidth="md" onClose={() => setViewing(false)} actions={<Button onClick={() => setViewing(false)}>Close</Button>}>
        {view}
      </Modal>
    </Box>
  )
}

export default function TicketsPage() {
  const [params, setParams] = useSearchParams()
  const only = params.get('registration')
  const state = useAsync(async () => ((await registrationApi.mine()) || []).map(toRegistration), [])
  return (
    <>
      <PageHeader title="QR Tickets" subtitle="Show your QR code at the entrance. Do not share it."
        actions={only && <Button onClick={() => setParams({})}>Show all tickets</Button>} />
      <AsyncView state={state}>
        {(list) => {
          const tickets = list.filter((r) => r.status === 'confirmed' && registrationBucket(r) === 'upcoming' && (!only || r.id === only))
          return tickets.length
            ? <Box sx={{ display: 'grid', gap: 3 }}>{tickets.map((r) => <TicketItem key={r.id} registration={r} />)}</Box>
            : <EmptyState title="No tickets yet" message="Tickets appear here once your registration is confirmed." />
        }}
      </AsyncView>
    </>
  )
}
