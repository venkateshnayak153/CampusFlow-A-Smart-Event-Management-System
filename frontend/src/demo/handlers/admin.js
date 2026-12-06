import { newId } from '../db.js'
import { audit, brief, fail, find, notify, organises, paginate, publicUser, requireUser } from '../helpers.js'

const viewClub = (db, club) => ({ ...club, organisers: club.organisers.map((id) => brief(db, id)).filter(Boolean) })
const myClub = (ctx) => {
  const user = requireUser(ctx)
  const club = find(ctx.db.clubs, ctx.params.id, 'Club')
  if (!organises(ctx.db, user, club._id)) fail(403, 'FORBIDDEN', 'You are not an organiser of this club.')
  return club
}
const TRANSITIONS = {
  open: [['submitted'], 'admin_review', 'CLUB_OPENED'],
  approve: [['admin_review'], 'active', 'CLUB_APPROVED'],
  reject: [['admin_review'], 'rejected', 'CLUB_REJECTED'],
  suspend: [['active'], 'suspended', 'CLUB_SUSPENDED'],
  reinstate: [['suspended'], 'active', 'CLUB_REINSTATED'],
}

export const adminRoutes = [
  ['GET /clubs/mine', (ctx) => {
    const user = requireUser(ctx)
    return ctx.db.clubs.filter((c) => c.organisers.includes(user._id))
  }],
  ['GET /clubs', ({ db }) => db.clubs.filter((c) => c.status === 'active')],
  ['GET /clubs/:id', (ctx) => { requireUser(ctx); return viewClub(ctx.db, find(ctx.db.clubs, ctx.params.id, 'Club')) }],
  ['POST /clubs', (ctx) => {
    const { db, body } = ctx
    const user = requireUser(ctx, 'student')
    if (db.clubs.some((c) => c.name.toLowerCase() === body.name.toLowerCase())) fail(409, 'CONFLICT', 'A club with this name already exists.')
    const club = { ...body, _id: newId(db), status: 'submitted', organisers: [user._id], createdAt: new Date().toISOString(), resubmitCount: 0 }
    db.clubs.push(club)
    audit(db, ctx, 'CLUB_SUBMITTED', 'club', club._id, { name: club.name })
    return club
  }],
  ['PATCH /clubs/:id', (ctx) => {
    const club = myClub(ctx)
    const { name, description, department, facultyCoordinators } = ctx.body
    Object.assign(club, { name, description, department, facultyCoordinators })
    return club
  }],
  ['POST /clubs/:id/resubmit', (ctx) => {
    const club = myClub(ctx)
    if (club.status !== 'rejected') fail(409, 'INVALID_STATE', 'Only rejected clubs can be resubmitted.')
    Object.assign(club, { status: 'submitted', resubmitCount: (club.resubmitCount || 0) + 1 })
    return club
  }],
  ['POST /clubs/:id/organisers', (ctx) => {
    const club = myClub(ctx)
    const added = ctx.db.users.find((u) => u.email === ctx.body.email.toLowerCase() && u.role === 'student')
    if (!added) fail(404, 'NOT_FOUND', 'No student has that email address.')
    if (!club.organisers.includes(added._id)) club.organisers.push(added._id)
    return club
  }],
  ['GET /admin/clubs', (ctx) => {
    requireUser(ctx, 'admin')
    return paginate(ctx.db.clubs.filter((c) => !ctx.query.status || c.status === ctx.query.status).map((c) => viewClub(ctx.db, c)), ctx.query)
  }, { paged: true }],
  ...Object.entries(TRANSITIONS).map(([action, [from, to, auditAction]]) => [`POST /admin/clubs/:id/${action}`, (ctx) => {
    requireUser(ctx, 'admin')
    const club = find(ctx.db.clubs, ctx.params.id, 'Club')
    if (!from.includes(club.status)) fail(409, 'INVALID_STATE', `A ${club.status} club cannot be updated this way.`)
    club.status = to
    if (action === 'reject') club.decision = { reason: ctx.body.reason }
    if (action === 'suspend') club.suspendReason = ctx.body.reason
    if (action !== 'open') notify(ctx.db, club.organisers, 'event_reminder', 'Club status updated', `${club.name} is now ${to}.`)
    audit(ctx.db, ctx, auditAction, 'club', club._id, { name: club.name, status: to }, ctx.body.reason)
    return viewClub(ctx.db, club)
  }]),

  ['GET /venues', ({ db }) => db.venues.filter((v) => v.isActive)],
  ['POST /venues', (ctx) => {
    requireUser(ctx, 'admin')
    const venue = { ...ctx.body, _id: newId(ctx.db), isActive: true }
    ctx.db.venues.push(venue)
    audit(ctx.db, ctx, 'VENUE_CREATED', 'venue', venue._id, { name: venue.name })
    return venue
  }],
  ['PATCH /venues/:id', (ctx) => {
    requireUser(ctx, 'admin')
    const venue = find(ctx.db.venues, ctx.params.id, 'Venue')
    Object.assign(venue, ctx.body)
    audit(ctx.db, ctx, 'VENUE_UPDATED', 'venue', venue._id, { name: venue.name })
    return venue
  }],

  ['GET /users', (ctx) => {
    requireUser(ctx, 'admin')
    const { role, department } = ctx.query
    return paginate(ctx.db.users.filter((u) => (!role || u.role === role) && (!department || u.department === department)).map(publicUser), ctx.query)
  }, { paged: true }],
  ['POST /users', (ctx) => {
    requireUser(ctx, 'admin')
    const email = ctx.body.email.toLowerCase()
    if (ctx.db.users.some((u) => u.email === email)) fail(409, 'CONFLICT', 'An account with this email already exists.')
    const user = { ...ctx.body, email, _id: newId(ctx.db), isActive: true, createdAt: new Date().toISOString() }
    ctx.db.users.push(user)
    audit(ctx.db, ctx, 'USER_REGISTERED', 'user', user._id, { name: user.name, role: user.role })
    return publicUser(user)
  }],
  ['PATCH /users/:id', (ctx) => {
    requireUser(ctx, 'admin')
    const user = find(ctx.db.users, ctx.params.id, 'User')
    if (user._id === ctx.user._id) fail(409, 'INVALID_STATE', 'You cannot change your own account here.')
    const { role, isActive } = ctx.body
    if (role !== undefined) user.role = role
    if (isActive !== undefined) user.isActive = isActive
    audit(ctx.db, ctx, 'USER_ROLE_CHANGED', 'user', user._id, { role: user.role, isActive: user.isActive })
    return publicUser(user)
  }],
  ['GET /admin/audit', (ctx) => {
    requireUser(ctx, 'admin')
    const { action, entityType, from, to } = ctx.query
    return paginate(ctx.db.audit.filter((l) => (!action || l.action === action) && (!entityType || l.entityType === entityType)
      && (!from || l.createdAt >= from) && (!to || l.createdAt <= to))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), ctx.query)
  }, { paged: true }],

  ['GET /notifications', (ctx) => {
    const user = requireUser(ctx)
    return ctx.db.notifications.filter((n) => n.userId === user._id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }],
  ['PATCH /notifications/:id/read', (ctx) => {
    const user = requireUser(ctx)
    const note = ctx.db.notifications.find((n) => n.id === ctx.params.id && n.userId === user._id)
    if (note) note.read = true
    return {}
  }],
  ['POST /notifications/read-all', (ctx) => {
    const user = requireUser(ctx)
    ctx.db.notifications.filter((n) => n.userId === user._id).forEach((n) => { n.read = true })
    return {}
  }],
]
