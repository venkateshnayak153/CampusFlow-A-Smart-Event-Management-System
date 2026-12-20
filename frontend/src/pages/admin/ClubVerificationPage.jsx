import { useState } from 'react'
import { Box, Button, Tab, Tabs, Typography } from '@mui/material'
import { DetailList, PageHeader, Pager, SearchBar, Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ConfirmationDialog, Modal } from '../../components/common/Dialogs.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { adminApi } from '../../services/index.js'
import { formatDate } from '../../utils/format.js'

const TABS = [['pending', 'Pending', ['submitted', 'admin_review']], ['active', 'Verified', ['active']], ['rejected', 'Rejected', ['rejected']], ['suspended', 'Suspended', ['suspended']]]
const coordinators = (c) => c.facultyCoordinators?.map((f) => `${f.name} (${f.email})`).join(', ')
const representative = (c) => (c.organisers?.[0] ? `${c.organisers[0].name} (${c.organisers[0].email})` : '—')
const facts = (c) => [
  ['Faculty coordinator', coordinators(c)], ['Club representative', representative(c)],
  ['Registered on', formatDate(c.createdAt || c.submittedAt)], ['Department', c.department],
]

function Clubs({ clubs, onAct, onView }) {
  const [q, setQ] = useState('')
  const shown = clubs.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
  const { page, pages, setPage, slice } = usePaged(shown, 8)
  return (
    <>
      <Box sx={{ maxWidth: 360, mx: 'auto', mb: 2 }}><SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search clubs" /></Box>
      {!slice.length && <EmptyState title="No clubs in this list" />}
      <Box className="cf-two">
        {slice.map((c) => (
          <Section key={c._id} title={c.name} action={<StatusBadge status={c.status} />}>
            <Typography color="text.secondary" sx={{ mb: 2 }}>{c.description || 'No description.'}</Typography>
            <DetailList items={facts(c)} />
            <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
              <Button size="small" onClick={() => onView(c)}>View Details</Button>
              {['submitted', 'admin_review'].includes(c.status) && <>
                <Button size="small" variant="contained" color="success" onClick={() => onAct(c, 'approve')}>Approve</Button>
                <Button size="small" variant="outlined" color="warning" onClick={() => onAct(c, 'changes')}>Request Modifications</Button>
                <Button size="small" variant="outlined" color="error" onClick={() => onAct(c, 'reject')}>Reject</Button>
              </>}
              {c.status === 'active' && <Button size="small" color="error" variant="outlined" onClick={() => onAct(c, 'suspend')}>Suspend</Button>}
              {c.status === 'suspended' && <Button size="small" variant="contained" onClick={() => onAct(c, 'reinstate')}>Reinstate</Button>}
            </Box>
          </Section>
        ))}
      </Box>
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

const ACTIONS = {
  approve: { label: 'Approve', message: 'The club becomes active and its faculty coordinators are marked verified.' },
  reject: { label: 'Reject', danger: true, reason: true, message: 'The organisers will see this reason.' },
  changes: {
    label: 'Request Modifications', reason: true,
    message: 'The server has no separate state for this. The club is marked Rejected with your note, and the organisers can edit and resubmit it.',
  },
  suspend: { label: 'Suspend', danger: true, reason: true, message: 'The club will not be able to create or submit events.' },
  reinstate: { label: 'Reinstate', message: 'The club becomes active again.' },
}

export default function ClubVerificationPage() {
  const toast = useToast()
  const [tab, setTab] = useState('pending')
  const [dialog, setDialog] = useState(null)
  const [viewing, setViewing] = useState(null)
  const state = useAsync(async () => {
    const statuses = TABS.find((t) => t[0] === tab)[2]
    return { tab, clubs: (await Promise.all(statuses.map((s) => adminApi.clubs(s)))).flat() }
  }, [tab])

  const act = (club, key) => {
    const a = ACTIONS[key]
    setDialog({
      title: `${a.label}: ${club.name}`, message: a.message, danger: a.danger, confirmLabel: a.label,
      input: a.reason ? { label: 'Reason', required: true, minLength: 5 } : undefined,
      onConfirm: async (text) => {
        // The server requires submitted -> admin_review before a decision.
        if (['approve', 'reject', 'changes'].includes(key) && club.status === 'submitted') {
          await adminApi.clubAction(club._id, 'open')
          club.status = 'admin_review'
        }
        const action = key === 'changes' ? 'reject' : key
        await adminApi.clubAction(club._id, action, key === 'changes' ? `Modifications requested: ${text}` : text || undefined)
        toast.success('Club updated.')
        state.reload()
      },
    })
  }

  return (
    <>
      <PageHeader title="Club Verification" />
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ mb: 2 }}>
        {TABS.map(([k, label]) => <Tab key={k} value={k} label={label} />)}
      </Tabs>
      <AsyncView state={state.data && state.data.tab !== tab ? { ...state, data: undefined } : state}>
        {({ clubs }) => <Clubs key={tab} clubs={clubs} onAct={act} onView={setViewing} />}
      </AsyncView>
      <Modal open={Boolean(viewing)} title={viewing?.name} onClose={() => setViewing(null)} actions={<Button onClick={() => setViewing(null)}>Close</Button>}>
        {viewing && <>
          <Typography sx={{ mb: 2 }}>{viewing.description || 'No description.'}</Typography>
          <DetailList items={[...facts(viewing),
            ['All organisers', viewing.organisers?.map((o) => o.name).join(', ')],
            ['Resubmissions', viewing.resubmitCount || 0],
            ['Last decision note', viewing.suspendReason || viewing.decision?.reason]]} />
        </>}
      </Modal>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}
