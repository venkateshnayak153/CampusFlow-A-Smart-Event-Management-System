import { newId } from '../db.js'
import { audit, brief, fail, find, notify, paginate, publicUser, requireUser } from '../helpers.js'

const viewClub = (db, club) => ({ ...club, organisers: club.organisers.map((id) => brief(db, id)).filter(Boolean) })
// Faculty who coordinate or created a club (and admins) manage it. Students never do.
const manages = (user, club) => user.role === 'admin' || club.createdBy === user._id
  || club.facultyCoordinators.some((f) => f.email === user.email)
const manageClub = (ctx) => {
  const user = requireUser(ctx, 'faculty', 'admin')
  const club = find(ctx.db.clubs, ctx.params.id, 'Club')
  if (!manages(user, club)) fail(403, 'FORBIDDEN', 'Only the club’s faculty can do that.')
  return club
}
/** Looks up accounts by email and checks each has the expected role, like the server does. */
const usersByEmail = (db, emails, role, label) => {
  const wanted = [...new Set((emails || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean))]
  const found = wanted.map((e) => db.users.find((u) => u.email === e && u.role === role))
  const missing = wanted.filter((_, i) => !found[i])
  if (missing.length) fail(400, 'VALIDATION_ERROR', `No registered ${label} account for: ${missing.join(', ')}.`)
  return found
}
const TRANSITIONS = {
  open: [['submitted'], 'admin_review', 'CLUB_OPENED'],
  approve: [['admin_review'], 'active', 'CLUB_APPROVED'],
  reject: [['admin_review'], 'rejected', 'CLUB_REJECTED'],
  suspend: [['active'], 'suspended', 'CLUB_SUSPENDED'],
  reinstate: [['suspended'], 'active', 'CLUB_REINSTATED'],
}

const adminIds = (db) => db.users.filter((u) => u.role === 'admin').map((u) => u._id)
const facultyIds = (db, club, exceptId) => db.users
  .filter((u) => u.role === 'faculty' && u._id !== exceptId && club.facultyCoordinators.some((f) => f.email === u.email))
  .map((u) => u._id)

export const adminRoutes = [
  ['GET /clubs/mine', (ctx) => {
    const user = requireUser(ctx)
    if (user.role === 'faculty') return ctx.db.clubs.filter((c) => manages(user, c)).map((c) => viewClub(ctx.db, c))
    return ctx.db.clubs.filter((c) => c.organisers.includes(user._id))
  }],
  ['GET /clubs', ({ db }) => db.clubs.filter((c) => c.status === 'active')],
  ['GET /clubs/:id', (ctx) => { requireUser(ctx); return viewClub(ctx.db, find(ctx.db.clubs, ctx.params.id, 'Club')) }],
  // Only faculty form clubs: they pick the coordinator(s) (themselves by default) and the student organiser(s).
  ['POST /clubs', (ctx) => {
    const { db, body } = ctx
    const user = requireUser(ctx, 'faculty')
    if (db.clubs.some((c) => c.name.toLowerCase() === body.name.toLowerCase())) fail(409, 'CONFLICT', 'A club with this name already exists.')
    const faculty = usersByEmail(db, body.facultyEmails?.length ? body.facultyEmails : [user.email], 'faculty', 'faculty')
    const students = usersByEmail(db, body.organiserEmails, 'student', 'student')
    if (!students.length) fail(400, 'VALIDATION_ERROR', 'Assign at least one student organiser.')
    const club = {
      _id: newId(db), name: body.name, description: body.description, department: body.department,
      status: 'submitted', createdBy: user._id, organisers: students.map((s) => s._id),
      facultyCoordinators: faculty.map((f) => ({ name: f.name, email: f.email, verified: false })),
      createdAt: new Date().toISOString(), submittedAt: new Date().toISOString(), resubmitCount: 0,
    }
    db.clubs.push(club)
    notify(db, club.organisers, 'club_status', 'You were assigned to a club', `${user.name} made you an organiser of ${club.name}. It is waiting for administrator verification.`)
    notify(db, adminIds(db), 'club_status', 'Club awaiting verification', `${user.name} submitted ${club.name} for verification.`)
    notify(db, facultyIds(db, club, user._id), 'club_status', 'You were assigned as a club coordinator', `${user.name} made you a faculty coordinator of ${club.name}. It is waiting for administrator verification.`)
    audit(db, ctx, 'CLUB_SUBMITTED', 'club', club._id, { name: club.name })
    return viewClub(db, club)
  }],
  ['PATCH /clubs/:id', (ctx) => {
    const club = manageClub(ctx)
    if (!['rejected', 'submitted'].includes(club.status)) fail(409, 'INVALID_STATE', 'Club can only be edited while in rejected or submitted status.')
    const { name, description, department, facultyEmails, organiserEmails } = ctx.body
    if (name) club.name = name
    if (description !== undefined) club.description = description
    if (department !== undefined) club.department = department
    if (facultyEmails?.length) {
      club.facultyCoordinators = usersByEmail(ctx.db, facultyEmails, 'faculty', 'faculty').map((f) => ({ name: f.name, email: f.email, verified: false }))
    }
    if (organiserEmails?.length) club.organisers = usersByEmail(ctx.db, organiserEmails, 'student', 'student').map((s) => s._id)
    return viewClub(ctx.db, club)
  }],
  ['POST /clubs/:id/resubmit', (ctx) => {
    const club = manageClub(ctx)
    if (club.status !== 'rejected') fail(409, 'INVALID_STATE', 'Only rejected clubs can be resubmitted.')
    Object.assign(club, { status: 'submitted', resubmitCount: (club.resubmitCount || 0) + 1 })
    notify(ctx.db, adminIds(ctx.db), 'club_status', 'Club awaiting verification', `${club.name} was resubmitted for verification.`)
    return viewClub(ctx.db, club)
  }],
  ['POST /clubs/:id/organisers', (ctx) => {
    const club = manageClub(ctx)
    const [added] = usersByEmail(ctx.db, [ctx.body.email], 'student', 'student')
    if (club.organisers.includes(added._id)) fail(409, 'CONFLICT', 'User is already an organiser of this club.')
    club.organisers.push(added._id)
    return viewClub(ctx.db, club)
  }],
  ['DELETE /clubs/:id/organisers/:userId', (ctx) => {
    const club = manageClub(ctx)
    if (!club.organisers.includes(ctx.params.userId)) fail(404, 'NOT_FOUND', 'That student is not an organiser of this club.')
    if (club.organisers.length <= 1) fail(409, 'CONFLICT', 'A club needs at least one student organiser. Add another organiser before removing this one.')
    club.organisers = club.organisers.filter((id) => id !== ctx.params.userId)
    notify(ctx.db, [ctx.params.userId], 'club_status', 'Removed as organiser', `You are no longer an organiser of ${club.name}.`)
    return viewClub(ctx.db, club)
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
    if (action !== 'open') notify(ctx.db, [...club.organisers, ...facultyIds(ctx.db, club)], 'event_reminder', 'Club status updated', `${club.name} is now ${to}.`)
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
