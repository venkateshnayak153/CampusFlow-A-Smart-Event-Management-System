import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import Snackbar from '@mui/material/Snackbar'
import Alert from '@mui/material/Alert'

const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }) {
  const [queue, setQueue] = useState([])
  const push = useCallback((severity, message) => {
    setQueue((q) => [...q, { key: `${Date.now()}-${Math.random()}`, severity, message }])
  }, [])
  const toast = useMemo(() => ({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
    info: (m) => push('info', m),
    warning: (m) => push('warning', m),
  }), [push])
  const current = queue[0]
  const close = (_, reason) => { if (reason !== 'clickaway') setQueue((q) => q.slice(1)) }

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {current && (
        <Snackbar key={current.key} open autoHideDuration={5000} onClose={close}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
          <Alert severity={current.severity} variant="filled" onClose={close}>{current.message}</Alert>
        </Snackbar>
      )}
    </ToastContext.Provider>
  )
}
