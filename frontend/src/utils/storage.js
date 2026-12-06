// Web storage can throw (privacy mode, blocked cookies), so every access is guarded.
const safe = (fn, fallback = null) => {
  try { return fn() } catch { return fallback }
}

export const storage = {
  get: (key) => safe(() => localStorage.getItem(key)),
  set: (key, value) => safe(() => localStorage.setItem(key, value)),
}

const TOKEN = 'cf.token'
export const tokenStore = {
  get: () => safe(() => localStorage.getItem(TOKEN) || sessionStorage.getItem(TOKEN)),
  set: (token, remember) => {
    tokenStore.clear()
    safe(() => (remember ? localStorage : sessionStorage).setItem(TOKEN, token))
  },
  clear: () => {
    safe(() => localStorage.removeItem(TOKEN))
    safe(() => sessionStorage.removeItem(TOKEN))
  },
}
