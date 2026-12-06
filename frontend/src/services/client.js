import axios from 'axios'
import { tokenStore } from '../utils/storage.js'
import { API_BASE_URL, DEMO_MODE } from './config.js'

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
})

// Demo mode swaps only the transport; everything above it is identical in both modes.
if (DEMO_MODE) {
  http.defaults.adapter = async (config) => (await import('../demo/adapter.js')).demoAdapter(config)
}

export class ApiError extends Error {
  constructor({ code, message, details, status }) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
    this.status = status
  }
}

let onSessionExpired = () => {}
export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn }

http.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token && !config.anonymous) config.headers.Authorization = `Bearer ${token}`
  return config
})

// The backend answers 401 UNAUTHENTICATED for a wrong password too, so these must not sign anyone out.
const CREDENTIAL_ROUTES = ['/auth/login', '/auth/change-password']

export function toApiError(error) {
  const status = error.response?.status
  const body = error.response?.data?.error
  if (body?.code) {
    // The backend's catch-all 404 means the route has not been built yet.
    const missingRoute = status === 404 && String(body.message).startsWith('Route not found')
    return new ApiError({
      code: missingRoute ? 'ENDPOINT_UNAVAILABLE' : body.code,
      message: missingRoute ? 'This feature is not available on the server yet.' : body.message,
      details: body.details,
      status,
    })
  }
  if (!error.response) {
    return new ApiError({ code: 'NETWORK_ERROR', message: 'Cannot reach the CampusFlow server. Check your connection and try again.' })
  }
  return new ApiError({ code: 'UNKNOWN', message: `The server returned an unexpected response (${status}).`, status })
}

http.interceptors.response.use(
  (response) => response,
  (error) => {
    const apiError = toApiError(error)
    const url = error.config?.url || ''
    if (apiError.code === 'UNAUTHENTICATED' && !error.config?.anonymous && !CREDENTIAL_ROUTES.includes(url)) {
      onSessionExpired()
    }
    return Promise.reject(apiError)
  },
)

/** Unwraps the { ok, data, meta } envelope. */
async function send(config) {
  const { data: body } = await http.request(config)
  if (!body || body.ok !== true) {
    throw new ApiError({ code: 'UNKNOWN', message: 'The server returned an unexpected response.' })
  }
  return { data: body.data, meta: body.meta }
}

export const api = {
  get: async (url, params, extra) => (await send({ method: 'get', url, params, ...extra })).data,
  list: (url, params) => send({ method: 'get', url, params }),
  post: async (url, data, extra) => (await send({ method: 'post', url, data, ...extra })).data,
  put: async (url, data) => (await send({ method: 'put', url, data })).data,
  patch: async (url, data) => (await send({ method: 'patch', url, data })).data,
  delete: async (url) => (await send({ method: 'delete', url })).data,
}

/** Walks a paginated list (the server caps limit at 100). Flags the result if the safety cap is hit. */
export async function fetchAll(url, params = {}, maxPages = 20) {
  const items = []
  let truncated = false
  for (let page = 1; page <= maxPages; page += 1) {
    const { data, meta } = await api.list(url, { ...params, page, limit: 100 })
    items.push(...(data || []))
    if (!meta || page * meta.limit >= meta.total) return Object.assign(items, { truncated })
  }
  truncated = true
  return Object.assign(items, { truncated })
}
