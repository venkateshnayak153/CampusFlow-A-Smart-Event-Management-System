import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@mui/material'
import { FilterBar, FilterDropdown, PageHeader, Pager, SearchBar, StatusBadge } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { loadAllEvents } from '../../utils/adminData.js'
import { formatDateTime } from '../../utils/format.js'

const STATUSES = [['draft', 'Draft'], ['faculty_review', 'Pending Faculty'], ['admin_review', 'Pending Admin'], ['published', 'Published'], ['completed', 'Completed'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']]

function Events({ events }) {
  const [f, setF] = useState({ q: '', status: '', club: '' })
  const clubs = [...new Set(events.map((e) => e.clubName))].sort()
  const term = f.q.toLowerCase()
  const shown = events.filter((e) => (!term || `${e.title} ${e.venueName}`.toLowerCase().includes(term))
    && (!f.status || e.status === f.status) && (!f.club || e.clubName === f.club))
    .sort((a, b) => new Date(b.start) - new Date(a.start))
  const { page, pages, setPage, slice } = usePaged(shown, 15)
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setPage(1) }
  return (
    <>
      <FilterBar>
        <SearchBar value={f.q} onChange={set('q')} placeholder="Search title or venue" />
        <FilterDropdown label="Approval status" value={f.status} onChange={set('status')} options={STATUSES} />
        <FilterDropdown label="Club" value={f.club} onChange={set('club')} options={clubs.map((c) => [c, c])} />
      </FilterBar>
      <DataTable rows={slice} emptyTitle="No events match" columns={[
        { key: 'title', label: 'Event' },
        { key: 'clubName', label: 'Organising club' },
        { key: 'date', label: 'Date', render: (e) => formatDateTime(e.start) },
        { key: 'venue', label: 'Venue', render: (e) => e.venueName || '—' },
        { key: 'status', label: 'Approval status', render: (e) => <StatusBadge status={e.status} /> },
        { key: 'count', label: 'Registrations', render: (e) => (['published', 'completed'].includes(e.status) ? e.registrationCount ?? '—' : '—') },
        { key: 'open', label: 'Actions', render: (e) => <Button size="small" variant="outlined" component={Link} to={`/admin/events/${e.id}`}>{['faculty_review', 'admin_review'].includes(e.status) ? 'Review' : 'View'}</Button> },
      ]} />
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

export default function EventManagementPage() {
  const state = useAsync(loadAllEvents, [])
  return (
    <>
      <PageHeader title="Event Management" subtitle="Events from all verified and suspended clubs." />
      <AsyncView state={state}>{(events) => <Events events={events} />}</AsyncView>
    </>
  )
}
