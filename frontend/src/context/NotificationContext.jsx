import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { notificationApi } from '../services/index.js'
import { useAuth } from './AuthContext.jsx'

const NotificationContext = createContext(null)
export const useNotifications = () => useContext(NotificationContext)
const POLL_MS = 60000

export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const [state, setState] = useState({ items: [], loading: false, error: null })
  const unavailable = useRef(false)
  const owner = useRef(null)

  const load = useCallback(async () => {
    const who = owner.current
    if (!who || unavailable.current) return
    try {
      const data = await notificationApi.list()
      if (who !== owner.current) return
      const items = (data || []).map((n) => ({ ...n, id: n.id || n._id, read: Boolean(n.read || n.readAt) }))
      setState({ items, loading: false, error: null })
    } catch (error) {
      if (error.code === 'ENDPOINT_UNAVAILABLE') unavailable.current = true // stop polling
      if (who === owner.current) setState((s) => ({ ...s, loading: false, error }))
    }
  }, [])

  useEffect(() => {
    owner.current = user?.id || null
    unavailable.current = false
    setState({ items: [], loading: Boolean(user), error: null })
    if (!user) return undefined
    load()
    const timer = setInterval(load, POLL_MS)
    // Demo mode announces changes, so new notifications appear immediately.
    window.addEventListener('cf:data-changed', load)
    return () => {
      clearInterval(timer)
      window.removeEventListener('cf:data-changed', load)
    }
  }, [user?.id, load]) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (fn) => setState((s) => ({ ...s, items: s.items.map(fn) }))
  const markRead = async (id) => {
    await notificationApi.markRead(id)
    patch((n) => (n.id === id ? { ...n, read: true } : n))
  }
  const markAllRead = async () => {
    await notificationApi.markAllRead()
    patch((n) => ({ ...n, read: true }))
  }

  return (
    <NotificationContext.Provider value={{
      ...state, unread: state.items.filter((n) => !n.read).length, markRead, markAllRead, reload: load,
    }}>
      {children}
    </NotificationContext.Provider>
  )
}
