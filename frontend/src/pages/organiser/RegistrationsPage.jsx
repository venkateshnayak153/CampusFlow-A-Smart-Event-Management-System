import { useState } from 'react'
import EventSelector from './EventSelector.jsx'
import { FilterBar, FilterDropdown, PageHeader, Pager, SearchBar, StatusBadge } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { registrationApi } from '../../services/index.js'
import { toRegistration } from '../../utils/models.js'
import { DEPARTMENTS } from '../../utils/constants.js'
import { formatDateTime } from '../../utils/format.js'

function Roster({ eventId }) {
  const state = useAsync(async () => (await registrationApi.roster(eventId)).map(toRegistration), [eventId])
  const [f, setF] = useState({ q: '', department: '', seat: '', attendance: '' })
  return <AsyncView state={state}>{(rows) => <Table rows={rows} f={f} setF={setF} />}</AsyncView>
}

function Table({ rows, f, setF }) {
  const term = f.q.toLowerCase()
  const attended = (r) => (r.checkedInAt ? 'checked_in' : 'not_checked_in')
  const shown = rows.filter((r) => (!term || `${r.student?.name} ${r.student?.usn}`.toLowerCase().includes(term))
    && (!f.department || r.student?.department === f.department)
    && (!f.seat || r.status === f.seat)
    && (!f.attendance || attended(r) === f.attendance))
  const { page, pages, setPage, slice } = usePaged(shown, 15)
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setPage(1) }
  return (
    <>
      <FilterBar>
        <SearchBar value={f.q} onChange={set('q')} placeholder="Search name or student ID" />
        <FilterDropdown label="Department" value={f.department} onChange={set('department')} options={DEPARTMENTS.map((d) => [d, d])} />
        <FilterDropdown label="Seat status" value={f.seat} onChange={set('seat')} options={['confirmed', 'waitlisted', 'cancelled']} />
        <FilterDropdown label="Attendance" value={f.attendance} onChange={set('attendance')} options={[['checked_in', 'Checked in'], ['not_checked_in', 'Not checked in']]} />
      </FilterBar>
      <DataTable rows={slice} emptyTitle="No registrations match" columns={[
        { key: 'name', label: 'Student name', render: (r) => r.student?.name || '—' },
        { key: 'usn', label: 'Student ID', render: (r) => r.student?.usn || '—' },
        { key: 'dept', label: 'Department', render: (r) => r.student?.department || '—' },
        { key: 'date', label: 'Registered on', render: (r) => formatDateTime(r.createdAt) },
        { key: 'seat', label: 'Seat status', render: (r) => <StatusBadge status={r.status} /> },
        { key: 'att', label: 'Attendance', render: (r) => <StatusBadge status={attended(r)} /> },
      ]} />
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

export default function RegistrationsPage() {
  return (
    <>
      <PageHeader title="Event Registrations" />
      <EventSelector>{(event) => <Roster eventId={event.id} />}</EventSelector>
    </>
  )
}
