import { Box, Button } from '@mui/material'
import { PageHeader, Pager } from '../../components/common/Basics.jsx'
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/Feedback.jsx'
import NotificationCard from '../../components/common/NotificationCard.jsx'
import { useNotifications } from '../../context/NotificationContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { usePaged } from '../../hooks/usePaged.js'

export default function NotificationsPage({ area }) {
  const { items, unread, loading, error, markAllRead, reload } = useNotifications()
  const toast = useToast()
  const { page, pages, setPage, slice } = usePaged(items, 10)
  let body
  if (loading) body = <LoadingSpinner />
  else if (error) body = <ErrorState error={error} onRetry={error.code === 'ENDPOINT_UNAVAILABLE' ? undefined : reload} />
  else if (!items.length) body = <EmptyState title="No notifications" message="Updates about your events will appear here." />
  else body = <Box sx={{ display: 'grid', gap: 1.5 }}>{slice.map((n) => <NotificationCard key={n.id} item={n} area={area} />)}</Box>

  return (
    <Box sx={{ maxWidth: 780, mx: 'auto' }}>
      <PageHeader title="Notifications" subtitle={`${unread} unread`}
        actions={<Button variant="outlined" disabled={!unread} onClick={() => markAllRead().catch((e) => toast.error(e.message))}>Mark All as Read</Button>} />
      {body}
      <Pager page={page} pages={pages} onChange={setPage} />
    </Box>
  )
}
