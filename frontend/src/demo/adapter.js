// An Axios adapter that answers requests from the demo database instead of the network.
// It uses the same { ok, data, meta } envelope as the backend, so no page knows which mode it is in.
import { loadDb, saveDb } from './db.js'
import { DemoError, paginate } from './helpers.js'
import { authRoutes } from './handlers/auth.js'
import { otpRoutes } from './handlers/otp.js'
import { eventRoutes } from './handlers/events.js'
import { registrationRoutes } from './handlers/registrations.js'
import { approvalRoutes } from './handlers/approvals.js'
import { adminRoutes } from './handlers/admin.js'

const routes = [...authRoutes, ...otpRoutes, ...eventRoutes, ...registrationRoutes, ...approvalRoutes, ...adminRoutes]
  .map(([spec, handler, options = {}]) => {
    const [method, path] = spec.split(' ')
    return { method, parts: path.split('/'), handler, options }
  })
  // Literal segments win over parameters (e.g. /events/check before /events/:id).
  .sort((a, b) => a.parts.filter((p) => p.startsWith(':')).length - b.parts.filter((p) => p.startsWith(':')).length)

function match(method, url) {
  const parts = url.split('/')
  for (const route of routes) {
    if (route.method !== method || route.parts.length !== parts.length) continue
    const params = {}
    if (route.parts.every((p, i) => (p.startsWith(':') ? (params[p.slice(1)] = decodeURIComponent(parts[i]), true) : p === parts[i]))) {
      return { route, params }
    }
  }
  return null
}

/** Shrinks an uploaded poster so it fits comfortably in localStorage. */
async function posterDataUrl(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 800 / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.75)
}

async function readBody(data) {
  if (typeof FormData !== 'undefined' && data instanceof FormData) return { posterUrl: await posterDataUrl(data.get('poster')) }
  if (typeof data === 'string') return data ? JSON.parse(data) : {}
  return data || {}
}

// Requests run one at a time so that two saves can never overwrite each other.
let queue = Promise.resolve()

async function handle(config) {
  const method = config.method.toUpperCase()
  const found = match(method, config.url)
  const respond = (status, body) => ({ status, statusText: String(status), headers: {}, config, data: body })
  try {
    if (!found) throw new DemoError(404, 'NOT_FOUND', `Route not found: ${method} ${config.url}`)
    const body = await readBody(config.data)
    const db = loadDb()
    const token = String(config.headers?.Authorization || '').replace('Bearer demo.', '')
    const user = db.users.find((u) => u._id === token && u.isActive) || null
    if (config.headers?.Authorization && !user) throw new DemoError(401, 'UNAUTHENTICATED', 'Your session is no longer valid.')
    const result = await found.route.handler({ db, user, body, params: found.params, query: config.params || {} })
    saveDb(db)
    if (method !== 'GET' && !config.url.startsWith('/notifications')) window.dispatchEvent(new Event('cf:data-changed'))
    let envelope = { ok: true, data: result }
    if (found.route.options.paged) envelope = { ok: true, ...result }
    // The public event list is the one plain list the server paginates.
    else if (config.url === '/events' && method === 'GET') envelope = { ok: true, ...paginate(result, { limit: 100, ...config.params }) }
    return respond(200, JSON.parse(JSON.stringify(envelope)))
  } catch (error) {
    if (!(error instanceof DemoError)) console.error(error)
    const status = error.status || 500
    const failure = new Error(error.message)
    failure.config = config
    failure.response = respond(status, {
      ok: false,
      error: { code: error.code || 'INTERNAL_ERROR', message: error instanceof DemoError ? error.message : 'The demo could not complete that action.', details: error.details },
    })
    throw failure
  }
}

export async function demoAdapter(config) {
  await new Promise((r) => setTimeout(r, 120)) // a short delay so loading states are visible
  const result = queue.then(() => handle(config))
  queue = result.catch(() => {})
  return result
}
