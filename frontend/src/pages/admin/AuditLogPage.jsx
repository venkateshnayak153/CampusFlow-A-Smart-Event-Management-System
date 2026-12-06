import { useState } from 'react'
import { Box, TextField } from '@mui/material'
import { FilterBar, FilterDropdown, PageHeader, Pager } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { adminApi } from '../../services/index.js'
import { formatDateTime, titleCase, toIso } from '../../utils/format.js'

const ENTITIES = ['user', 'club', 'event', 'venue', 'registration', 'approval', 'checkin']
const ACTIONS = ['USER_REGISTERED', 'USER_LOGIN', 'USER_LOGIN_FAILED', 'USER_ROLE_CHANGED', 'CLUB_SUBMITTED', 'CLUB_APPROVED', 'CLUB_REJECTED', 'CLUB_SUSPENDED', 'VENUE_CREATED', 'VENUE_UPDATED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_SUBMITTED', 'EVENT_PUBLISHED', 'EVENT_CANCELLED', 'APPROVAL_DECIDED', 'ADMIN_OVERRIDE', 'REGISTRATION_CONFIRMED', 'CHECKIN_OK', 'CHECKIN_REJECTED', 'EMAIL_FAILED']

const details = (log) => {
  if (log.meta?.reason) return log.meta.reason
  const after = log.after || {}
  const parts = ['status', 'role', 'isActive', 'name', 'title'].filter((k) => after[k] !== undefined).map((k) => `${k}: ${after[k]}`)
  return parts.join(', ') || '—'
}

export default function AuditLogPage() {
  const [query, setQuery] = useState({ page: 1, action: '', entityType: '', from: '', to: '' })
  const state = useAsync(() => adminApi.audit({
    page: query.page, limit: 20,
    action: query.action || undefined, entityType: query.entityType || undefined,
    from: toIso(query.from, query.from && '00:00') || undefined,
    to: toIso(query.to, query.to && '23:59') || undefined,
  }), [query])
  const set = (k) => (v) => setQuery((q) => ({ ...q, [k]: v, page: 1 }))
  const date = (k, label) => <TextField type="date" label={label} value={query[k]} onChange={(e) => set(k)(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />

  return (
    <>
      <PageHeader title="Audit Logs" subtitle="Read-only record of system activity." />
      <FilterBar>
        <FilterDropdown label="Action" value={query.action} onChange={set('action')} options={ACTIONS} />
        <FilterDropdown label="Record type" value={query.entityType} onChange={set('entityType')} options={ENTITIES} />
        {date('from', 'From')}{date('to', 'To')}
      </FilterBar>
      <AsyncView state={state}>
        {({ data, meta }) => (
          <Box sx={{ opacity: state.loading ? 0.6 : 1 }}>
            <DataTable rows={data} emptyTitle="No activity found" columns={[
              { key: 'action', label: 'Action', render: (l) => titleCase(l.action) },
              { key: 'actorLabel', label: 'User' },
              { key: 'time', label: 'Timestamp', render: (l) => formatDateTime(l.createdAt) },
              { key: 'entity', label: 'Related record', render: (l) => (l.entityType === 'event' ? `Event: ${l.after?.title || l.before?.title || l.entityId}` : `${titleCase(l.entityType)} ${l.entityId || ''}`) },
              { key: 'details', label: 'Details', render: details },
            ]} />
            <Pager page={query.page} pages={Math.max(Math.ceil((meta?.total || 0) / (meta?.limit || 20)), 1)} onChange={(page) => setQuery((q) => ({ ...q, page }))} />
          </Box>
        )}
      </AsyncView>
    </>
  )
}
