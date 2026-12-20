import { Box, Button, CircularProgress, Typography } from '@mui/material'
import { AlertTriangle, Inbox, PlugZap, WifiOff } from 'lucide-react'

export function LoadingSpinner({ label = 'Loading…' }) {
  return (
    <Box role="status" sx={{ display: 'grid', placeItems: 'center', gap: 1.5, py: 8 }}>
      <CircularProgress />
      <Typography color="text.secondary">{label}</Typography>
    </Box>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  return (
    <Box sx={{ textAlign: 'center', py: 6, px: 2, border: 1, borderStyle: 'dashed', borderColor: 'divider', borderRadius: 3 }}>
      <Icon size={36} aria-hidden />
      <Typography variant="h6" sx={{ mt: 1 }}>{title}</Typography>
      {message && <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 480, mx: 'auto' }}>{message}</Typography>}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Box>
  )
}

export function ErrorState({ error, onRetry }) {
  if (error?.code === 'ENDPOINT_UNAVAILABLE') {
    return (
      <EmptyState icon={PlugZap} title="Not available yet"
        message="The CampusFlow server does not provide this feature yet. It will appear here once the backend supports it."
        action={onRetry && <Button variant="outlined" onClick={onRetry}>Check again</Button>} />
    )
  }
  if (error?.code === 'NETWORK_ERROR') {
    return (
      <Box role="alert">
        <EmptyState icon={WifiOff} title="Can’t connect to the server"
          message="We couldn’t reach CampusFlow. Check that the server is running and your connection works, then try again."
          action={onRetry && <Button variant="contained" onClick={onRetry}>Try again</Button>} />
      </Box>
    )
  }
  return (
    <Box role="alert">
      <EmptyState icon={AlertTriangle} title="Something went wrong" message={error?.message}
        action={onRetry && <Button variant="contained" onClick={onRetry}>Try again</Button>} />
    </Box>
  )
}

/** Renders loading and error states, then the children with the loaded data. */
export function AsyncView({ state, children }) {
  if (state.loading && state.data === undefined) return <LoadingSpinner />
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />
  if (state.data === undefined) return <LoadingSpinner />
  return children(state.data)
}
