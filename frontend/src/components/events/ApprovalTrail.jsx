import { Box, Typography } from '@mui/material'
import { AsyncView } from '../common/Feedback.jsx'
import { StatusBadge } from '../common/Basics.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { eventApi } from '../../services/index.js'
import { formatDateTime, titleCase } from '../../utils/format.js'

export default function ApprovalTrail({ eventId }) {
  const state = useAsync(() => eventApi.approvals(eventId), [eventId])
  return (
    <AsyncView state={state}>
      {(data) => {
        const list = Array.isArray(data) ? data : data?.approvals || []
        if (!list.length) return <Typography color="text.secondary">No approval records.</Typography>
        return list.map((a, i) => (
          <Box key={a._id || i} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
              <Typography>{titleCase(a.stage)} · {a.approverEmail || 'Administrator'}</Typography>
              <StatusBadge status={a.status} />
            </Box>
            <Typography variant="body2" color="text.secondary">
              {a.decidedAt ? `Decided ${formatDateTime(a.decidedAt)}` : `Requested ${formatDateTime(a.createdAt)}`}
              {a.reminderCount ? ` · ${a.reminderCount} reminder(s)` : ''}
            </Typography>
            {a.comment && <Typography variant="body2">“{a.comment}”</Typography>}
          </Box>
        ))
      }}
    </AsyncView>
  )
}
