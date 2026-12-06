import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, Button, Tab, Tabs } from '@mui/material'
import { PageHeader, Pager, StatusBadge } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { ConfirmationDialog } from '../../components/common/Dialogs.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { registrationApi } from '../../services/index.js'
import { registrationBucket, toRegistration } from '../../utils/models.js'
import { formatDateTime, titleCase } from '../../utils/format.js'

function RegistrationList({ list, reload }) {
  const [tab, setTab] = useState('upcoming')
  const [dialog, setDialog] = useState(null)
  const toast = useToast()
  const rows = list.filter((r) => registrationBucket(r) === tab)
  const { page, pages, setPage, slice } = usePaged(rows)

  const cancel = (r) => setDialog({
    title: 'Cancel registration?', danger: true, confirmLabel: 'Cancel registration',
    message: `Your place for ${r.event?.title} will be released.`,
    onConfirm: async () => { await registrationApi.cancel(r.id); toast.success('Registration cancelled.'); reload() },
  })

  return (
    <>
      <Tabs value={tab} onChange={(_, v) => { setTab(v); setPage(1) }} sx={{ mb: 2 }}>
        {['upcoming', 'completed', 'cancelled'].map((t) => <Tab key={t} value={t} label={titleCase(t)} />)}
      </Tabs>
      <DataTable rows={slice} emptyTitle={`No ${tab} registrations`} columns={[
        { key: 'name', label: 'Event', render: (r) => r.event?.title },
        { key: 'date', label: 'Date', render: (r) => formatDateTime(r.event?.start) },
        { key: 'venue', label: 'Venue', render: (r) => r.event?.venueName || '—' },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        {
          key: 'ticket', label: 'Ticket',
          render: (r) => (tab === 'upcoming' && r.status === 'confirmed'
            ? <Button size="small" component={Link} to={`/student/tickets?registration=${r.id}`}>Open ticket</Button> : 'Not available'),
        },
        {
          key: 'actions', label: 'Actions',
          render: (r) => (
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <Button size="small" variant="outlined" component={Link} to={`/student/events/${r.eventKey}`}>View Details</Button>
              {tab === 'upcoming' && <Button size="small" color="error" onClick={() => cancel(r)}>Cancel</Button>}
            </Box>
          ),
        },
      ]} />
      <Pager page={page} pages={pages} onChange={setPage} />
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}

export default function MyRegistrationsPage() {
  const state = useAsync(async () => ((await registrationApi.mine()) || []).map(toRegistration), [])
  return (
    <>
      <PageHeader title="My Registrations" />
      <AsyncView state={state}>{(list) => <RegistrationList list={list} reload={state.reload} />}</AsyncView>
    </>
  )
}
