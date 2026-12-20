import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, Button, Tab, Tabs } from '@mui/material'
import { PageHeader, Pager, SearchBar, StatusBadge } from '../../components/common/Basics.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import EventCard from '../../components/events/EventCard.jsx'
import { useOrganiserEvents } from '../../hooks/useOrganiserEvents.js'
import { usePaged } from '../../hooks/usePaged.js'

const TABS = [
  ['draft', 'Draft', ['draft']], ['pending', 'Pending Approval', ['faculty_review', 'admin_review']],
  ['published', 'Published', ['published']], ['rejected', 'Rejected', ['rejected']],
  ['completed', 'Completed', ['completed']], ['cancelled', 'Cancelled', ['cancelled']],
]

function List({ events }) {
  const [tab, setTab] = useState('draft')
  const [q, setQ] = useState('')
  const statuses = TABS.find((t) => t[0] === tab)[2]
  const shown = events.filter((e) => statuses.includes(e.status) && e.title.toLowerCase().includes(q.toLowerCase()))
  const { page, pages, setPage, slice } = usePaged(shown, 9)
  return (
    <>
      <Tabs value={tab} onChange={(_, v) => { setTab(v); setPage(1) }} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        {TABS.map(([key, label, s]) => <Tab key={key} value={key} label={`${label} (${events.filter((e) => s.includes(e.status)).length})`} />)}
      </Tabs>
      <Box sx={{ maxWidth: 360, mx: 'auto', mb: 2 }}><SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search my events" /></Box>
      {slice.length ? (
        <Box className="cf-grid">
          {slice.map((e) => (
            <EventCard key={e.id} event={e} showCount badge={<StatusBadge status={e.status} />} to={`/organiser/events/${e.id}`}
              actions={e.status === 'draft'
                ? <Button component={Link} to={`/organiser/events/${e.id}/edit`} variant="contained" size="small">Edit</Button>
                : <Button size="small" disabled title="Only drafts can be edited">Edit</Button>} />
          ))}
        </Box>
      ) : <EmptyState title="No events here" />}
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

export default function MyEventsPage() {
  const state = useOrganiserEvents()
  return (
    <>
      <PageHeader title="My Events" actions={<Button component={Link} to="/organiser/create" variant="contained">Create Event</Button>} />
      <AsyncView state={state}>{(events) => <List events={events} />}</AsyncView>
    </>
  )
}
