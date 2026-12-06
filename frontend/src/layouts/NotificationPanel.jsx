import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Box, Button, IconButton, Popover, Typography } from '@mui/material'
import { Bell } from 'lucide-react'
import { useNotifications } from '../context/NotificationContext.jsx'
import NotificationCard from '../components/common/NotificationCard.jsx'
import { ErrorState } from '../components/common/Feedback.jsx'
import { useToast } from '../context/ToastContext.jsx'

export default function NotificationPanel({ area }) {
  const { items, unread, error, markAllRead, reload } = useNotifications()
  const toast = useToast()
  const [anchor, setAnchor] = useState(null)
  const close = () => setAnchor(null)
  return (
    <>
      <IconButton color="inherit" onClick={(e) => setAnchor(e.currentTarget)} aria-label={`Notifications, ${unread} unread`}>
        <Badge badgeContent={unread} color="error"><Bell size={20} /></Badge>
      </IconButton>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Box sx={{ width: 'min(380px, 92vw)', p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6">Notifications</Typography>
            <Button size="small" disabled={!unread} onClick={() => markAllRead().catch((e) => toast.error(e.message))}>Mark All as Read</Button>
          </Box>
          {error ? <ErrorState error={error} onRetry={error.code === 'ENDPOINT_UNAVAILABLE' ? undefined : reload} />
            : items.slice(0, 5).map((n) => <NotificationCard key={n.id} item={n} area={area} onNavigate={close} />)}
          {!error && !items.length && <Typography color="text.secondary">You have no notifications.</Typography>}
          <Button component={Link} to={`/${area}/notifications`} onClick={close}>View all notifications</Button>
        </Box>
      </Popover>
    </>
  )
}
