import { newId } from './db.js'

export class DemoError extends Error {
  constructor(status, code, message, details) {
    super(message)
    Object.assign(this, { status, code, details })
  }
}
export const fail = (status, code, message, details) => { throw new DemoError(status, code, message, details) }

export const find = (list, id, what) => list.find((x) => x._id === id) || fail(404, 'NOT_FOUND', `${what} not found`)
export const requireUser = (ctx, ...roles) => {
  if (!ctx.user) fail(401, 'UNAUTHENTICATED', 'Please sign in.')
  if (roles.length && !roles.includes(ctx.user.role)) fail(403, 'FORBIDDEN', 'You do not have permission to do that.')
  return ctx.user
}
export const publicUser = ({ password, ...u }) => ({ ...u, id: u._id })
export const brief = (db, id) => {
  const u = db.users.find((x) => x._id === id)
  return u ? { _id: u._id, name: u.name, email: u.email, department: u.department, year: u.year, usn: u.usn } : null
}

export const organises = (db, user, clubId) => Boolean(user) && db.clubs.some((c) => c._id === clubId && c.organisers.includes(user._id))
export const coordinates = (db, user, clubId) => Boolean(user) && db.clubs.some((c) => c._id === clubId
  && c.facultyCoordinators.some((f) => f.email === user.email))

/** Mirrors the server's populated shape: clubId and venueId become objects. */
export function viewEvent(db, event) {
  const club = db.clubs.find((c) => c._id === event.clubId)
  const venue = db.venues.find((v) => v._id === event.venueId)
  const creator = db.users.find((u) => u._id === event.createdBy)
  return { ...event, clubId: { _id: event.clubId, name: club?.name }, venueId: venue || event.venueId, createdBy: creator ? { _id: creator._id, name: creator.name } : event.createdBy }
}

export function notify(db, userIds, type, title, message, eventId = null) {
  [...new Set(userIds)].forEach((userId) => db.notifications.unshift({
    id: newId(db), userId, type, title, message, eventId, read: false, createdAt: new Date().toISOString(),
  }))
}

export function audit(db, ctx, action, entityType, entityId, after = null, reason) {
  db.audit.unshift({
    _id: newId(db), actorLabel: ctx.user?.email || 'coordinator link', action, entityType, entityId, after,
    ...(reason ? { meta: { reason } } : {}), createdAt: new Date().toISOString(),
  })
}

export const paginate = (list, params = {}) => {
  const page = Number(params.page) || 1
  const limit = Math.min(Number(params.limit) || 20, 100)
  return { data: list.slice((page - 1) * limit, page * limit), meta: { page, limit, total: list.length } }
}
