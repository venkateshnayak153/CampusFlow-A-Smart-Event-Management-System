import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Box, Button } from '@mui/material'
import { PageHeader, Pager, SearchBar, StatusBadge } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { approvalApi } from '../../services/index.js'
import { toApproval } from '../../utils/approvals.js'
import { formatDate, formatDateTime } from '../../utils/format.js'
import { DEMO_MODE } from '../../services/config.js'

const view = (a) => <Button size="small" variant="outlined" component={Link} to={`/faculty/proposals/${a.eventKey}`}>View Proposal</Button>
const title = { key: 'title', label: 'Event', render: (a) => a.event?.title || '—' }
const club = { key: 'club', label: 'Organising club', render: (a) => a.event?.clubName || '—' }
const status = { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> }
const actions = { key: 'actions', label: 'Actions', render: view }

const MODES = {
  pending: {
    title: 'Pending Approvals', request: 'pending', keep: (a) => a.status === 'pending',
    columns: [title, club,
      { key: 'date', label: 'Proposed date', render: (a) => formatDateTime(a.event?.start) },
      { key: 'venue', label: 'Venue', render: (a) => a.event?.venueName || '—' },
      { key: 'cap', label: 'Capacity', render: (a) => a.event?.seatLimit ?? '—' },
      { key: 'sub', label: 'Submitted', render: (a) => formatDate(a.createdAt) }, status, actions],
  },
  approved: {
    title: 'Approved Events', request: 'approved', keep: (a) => a.status === 'approved',
    columns: [title, club,
      { key: 'date', label: 'Event date', render: (a) => formatDateTime(a.event?.start) },
      { key: 'venue', label: 'Venue', render: (a) => a.event?.venueName || '—' }, status, actions],
  },
  history: {
    title: 'Approval History', request: 'all', keep: (a) => a.status !== 'pending',
    columns: [title,
      { key: 'org', label: 'Organiser', render: (a) => a.event?.createdBy?.name || a.event?.clubName || '—' },
      { key: 'reviewed', label: 'Review date', render: (a) => formatDate(a.decidedAt) }, status,
      { key: 'comment', label: 'Faculty feedback', render: (a) => a.comment || '—' }, actions],
  },
}

function Table({ rows, columns }) {
  const [q, setQ] = useState('')
  const shown = rows.filter((a) => `${a.event?.title} ${a.event?.clubName}`.toLowerCase().includes(q.toLowerCase()))
  const { page, pages, setPage, slice } = usePaged(shown)
  return (
    <>
      <Box sx={{ maxWidth: 360, mb: 2 }}><SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search proposals" /></Box>
      <DataTable rows={slice} columns={columns} emptyTitle="No proposals" />
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

export default function ApprovalListPage({ mode }) {
  const config = MODES[mode]
  const state = useAsync(async () => ((await approvalApi.faculty(config.request)) || []).map(toApproval).filter(config.keep), [mode])
  return (
    <>
      <PageHeader title={config.title} />
      {mode === 'pending' && !DEMO_MODE && <Alert severity="info" sx={{ mb: 2 }}>To decide on a proposal, open the secure link that was emailed to you.</Alert>}
      <AsyncView state={state}>{(rows) => <Table key={mode} rows={rows} columns={config.columns} />}</AsyncView>
    </>
  )
}
