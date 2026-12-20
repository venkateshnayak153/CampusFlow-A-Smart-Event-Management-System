import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authApi, clubApi } from '../services/index.js'
import { setSessionExpiredHandler } from '../services/client.js'
import { tokenStore } from '../utils/storage.js'
import { tabForRole } from '../utils/constants.js'
import { useToast } from './ToastContext.jsx'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

const normaliseUser = (u) => (u ? { ...u, id: u.id || u._id } : null)
// "Organiser" is not a server role: it means belonging to an active club.
const loadClubs = (user) => (user.role === 'student' ? clubApi.mine().catch(() => null) : Promise.resolve([]))

export function AuthProvider({ children }) {
  const toast = useToast()
  const [session, setSession] = useState({ user: null, clubs: [], clubsFailed: false, loading: Boolean(tokenStore.get()), error: null })

  const apply = useCallback((user, clubs) => {
    setSession({ user, clubs: clubs || [], clubsFailed: clubs === null, loading: false, error: null })
  }, [])

  const logout = useCallback(() => {
    tokenStore.clear()
    apply(null, [])
  }, [apply])

  const restore = useCallback(async () => {
    if (!tokenStore.get()) return
    setSession((s) => ({ ...s, loading: true, error: null }))
    try {
      const user = normaliseUser(await authApi.me())
      apply(user, await loadClubs(user))
    } catch (error) {
      if (error.code === 'UNAUTHENTICATED') logout()
      else setSession((s) => ({ ...s, loading: false, error }))
    }
  }, [apply, logout])

  useEffect(() => {
    setSessionExpiredHandler(() => {
      logout()
      toast.warning('Your session has ended. Please sign in again.')
    })
    restore()
  }, [restore, logout, toast])

  const login = async ({ email, password, remember, roles }) => {
    const result = await authApi.login({ email, password })
    tokenStore.set(result.token, remember)
    // /auth/me includes the USN, which the login response omits.
    const user = normaliseUser(await authApi.me().catch(() => result.user))
    // The tab the person chose must match the account, so a student cannot land in the faculty area by mistake.
    if (roles && !roles.includes(user.role)) {
      tokenStore.clear()
      const tab = tabForRole(user.role)
      throw Object.assign(new Error(`This is a ${tab || user.role} account. Use the ${tab || user.role} tab to sign in.`), { code: 'WRONG_ROLE', tab })
    }
    apply(user, await loadClubs(user))
    return user
  }

  const refresh = async () => {
    const user = normaliseUser(await authApi.me())
    apply(user, await loadClubs(user))
  }

  const activeClubs = session.clubs.filter((c) => c.status === 'active')
  const value = {
    ...session, activeClubs, isOrganiser: activeClubs.length > 0,
    login, logout, refresh, retry: restore,
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
