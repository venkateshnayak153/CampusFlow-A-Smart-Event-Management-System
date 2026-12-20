import { useState } from 'react'
import { Alert, Box, Button, Chip, Container, TextField } from '@mui/material'
import { FilterBar, FilterDropdown, PageHeader, Pager, SearchBar, StatusBadge } from '../../components/common/Basics.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { CalendarX } from 'lucide-react'
import EventCard from '../../components/events/EventCard.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { loadRegistrations } from '../../hooks/useStudentData.js'
import { eventApi } from '../../services/index.js'
import { isActiveRegistration, registrationState, toEvent } from '../../utils/models.js'
import { dateKey } from '../../utils/format.js'
import { EVENT_TYPES } from '../../utils/constants.js'

const SORTS = {
  soonest: ['Date: soonest first', (a, b) => new Date(a.start) - new Date(b.start)],
  latest: ['Date: latest first', (a, b) => new Date(b.start) - new Date(a.start)],
  title: ['Title: A to Z', (a, b) => a.title.localeCompare(b.title)],
  seats: ['Most seats left', (a, b) => (b.seatsLeft ?? -1) - (a.seatsLeft ?? -1)],
}

function Results({ events, regs, user, base }) {
  const [filters, setFilters] = useState({ q: '', type: '', date: '', sort: 'soonest' })
  const registrations = new Map(regs.list.filter(isActiveRegistration).map((r) => [r.eventKey, r]))
  const term = filters.q.trim().toLowerCase()
  const shown = events
    .filter((e) => (!term || `${e.title} ${e.clubName} ${e.venueName}`.toLowerCase().includes(term))
      && (!filters.type || e.type === filters.type)
      && (!filters.date || dateKey(e.start) === filters.date))
    .sort(SORTS[filters.sort][1])
  const { page, pages, setPage, slice } = usePaged(shown, 9)
  const set = (key) => (value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1) }

  const badge = (event) => {
    const reg = registrations.get(event.id)
    if (reg) return <StatusBadge status={reg.status} />
    const s = registrationState(event, null, user)
    const label = { open: 'Registration open', waitlist: 'Waitlist open', full: 'Event full', closed: s.label, ineligible: 'Not eligible' }[s.key]
    return <Chip size="small" variant="outlined" label={label} color={s.key === 'open' ? 'success' : s.key === 'waitlist' ? 'warning' : 'default'} />
  }

  return (
    <>
      <FilterBar>
        <SearchBar value={filters.q} onChange={set('q')} placeholder="Search events, clubs or venues" />
        <FilterDropdown label="Category" value={filters.type} onChange={set('type')} options={EVENT_TYPES} allLabel="All categories" />
        <TextField type="date" label="Date" value={filters.date} onChange={(e) => set('date')(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <FilterDropdown label="Sort by" value={filters.sort} onChange={set('sort')} allLabel={null} options={Object.entries(SORTS).map(([k, [l]]) => [k, l])} />
      </FilterBar>
      {events.truncated && <Alert severity="info" sx={{ mb: 2 }}>Only the first batch of events is shown.</Alert>}
      {slice.length ? (
        <Box className="cf-grid">{slice.map((e) => <EventCard key={e.id} event={e} to={`${base}/${e.id}`} badge={badge(e)} />)}</Box>
      ) : (
        <EmptyState title="No events found" message="Try changing your search or filters."
          action={<Button onClick={() => { setFilters({ q: '', type: '', date: '', sort: 'soonest' }); setPage(1) }}>Clear filters</Button>} />
      )}
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

export default function ExploreEventsPage({ isPublic }) {
  const { user } = useAuth()
  const isMember = Boolean(user) && !isPublic
  const state = useAsync(async () => {
    const [raw, regs] = await Promise.all([
      eventApi.published({ from: new Date().toISOString() }),
      isMember ? loadRegistrations() : Promise.resolve({ list: [], error: null }),
    ])
    return { events: Object.assign(raw.map(toEvent), { truncated: raw.truncated }), regs }
  }, [isMember])

  const content = (
    <>
      <PageHeader title="Explore Events" subtitle="Find upcoming events across campus." />
      <AsyncView state={state}>
        {({ events, regs }) => (events.length
          // Nothing published at all: say so plainly instead of showing filters that cannot match anything
          ? <Results events={events} regs={regs} user={isPublic ? null : user} base={isPublic ? '/events' : '/student/events'} />
          : <EmptyState icon={CalendarX} title="No upcoming events" message="New events will appear here as soon as they are published. Please check back soon." />)}
      </AsyncView>
    </>
  )
  return isPublic ? <Container maxWidth="lg" sx={{ py: 5 }}>{content}</Container> : content
}
