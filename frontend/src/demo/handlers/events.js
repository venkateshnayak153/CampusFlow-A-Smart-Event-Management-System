import { newId } from '../db.js'
import { audit, coordinates, fail, find, notify, organises, requireUser, viewEvent } from '../helpers.js'
import { checkClash } from '../scheduling.js'
import { dateKey } from '../../utils/format.js'

const PUBLIC = ['published', 'completed', 'cancelled']
const FIELDS = ['title', 'description', 'type', 'venueId', 'start', 'end', 'audience', 'expectedTurnout', 'seatLimit', 'budget', 'externalGuests', 'guestDetails', 'registrationOpensAt', 'registrationClosesAt', 'eligibility', 'rules', 'requiredResources']
const pick = (body) => Object.fromEntries(FIELDS.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]))
const keys = (audience = []) => audience.map((a) => `${a.department}-${a.year}`)
const now = () => new Date().toISOString()

function owned(ctx, { allowAdmin = false } = {}) {
  const user = requireUser(ctx)
  const event = find(ctx.db.events, ctx.params.id, 'Event')
  if (!organises(ctx.db, user, event.clubId) && !(allowAdmin && user.role === 'admin')) fail(403, 'FORBIDDEN', 'You are not an organiser of this event.')
  return event
}

export const eventRoutes = [
  ['GET /events', ({ db, query }) => db.events
    .filter((e) => e.status === 'published' && (!query.from || new Date(e.start) >= new Date(query.from)))
    .sort((a, b) => new Date(a.start) - new Date(b.start)).map((e) => viewEvent(db, e))],
  ['POST /events/check', (ctx) => { requireUser(ctx); return checkClash(ctx.db, ctx.body) }],
  ['GET /events/:id', (ctx) => {
    const { db, user } = ctx
    const event = find(db.events, ctx.params.id, 'Event')
    if (!PUBLIC.includes(event.status) && !(user?.role === 'admin' || organises(db, user, event.clubId) || coordinates(db, user, event.clubId))) {
      fail(404, 'NOT_FOUND', 'Event not found')
    }
    return viewEvent(db, event)
  }],
  ['POST /events', (ctx) => {
    const { db, body } = ctx
    const user = requireUser(ctx)
    const club = find(db.clubs, body.clubId, 'Club')
    if (club.status !== 'active') fail(403, 'CLUB_NOT_ACTIVE', 'Events can only be created for active clubs.')
    if (!organises(db, user, club._id)) fail(403, 'FORBIDDEN', 'You are not an organiser of this club.')
    const event = { ...pick(body), _id: newId(db), clubId: club._id, createdBy: user._id, status: 'draft', volunteers: [], audienceKeys: keys(body.audience), createdAt: now(), updatedAt: now() }
    db.events.push(event)
    audit(db, ctx, 'EVENT_CREATED', 'event', event._id, { title: event.title })
    return viewEvent(db, event)
  }],
  ['PATCH /events/:id', (ctx) => {
    const event = owned(ctx)
    if (event.status !== 'draft') fail(409, 'INVALID_STATE', 'Only drafts can be edited.')
    Object.assign(event, pick(ctx.body), { updatedAt: now() })
    event.audienceKeys = keys(event.audience)
    audit(ctx.db, ctx, 'EVENT_UPDATED', 'event', event._id, { title: event.title })
    return viewEvent(ctx.db, event)
  }],
  ['DELETE /events/:id', (ctx) => {
    const event = owned(ctx)
    if (event.status !== 'draft') fail(409, 'INVALID_STATE', 'Only drafts can be deleted.')
    ctx.db.events = ctx.db.events.filter((e) => e !== event)
    return {}
  }],
  ['POST /events/:id/submit', (ctx) => {
    const { db } = ctx
    const event = owned(ctx)
    if (event.status !== 'draft') fail(409, 'INVALID_STATE', 'Only drafts can be submitted.')
    if (!event.description) fail(400, 'VALIDATION_ERROR', 'Add a description before submitting.')
    if (new Date(event.start) <= new Date()) fail(400, 'VALIDATION_ERROR', 'The start time has passed. Choose a new date.')
    const result = checkClash(db, { ...event, eventId: event._id })
    if (!result.clear) fail(409, 'CLASH_DETECTED', 'This slot has a scheduling conflict.', result)
    event.status = 'faculty_review'
    event.updatedAt = now()
    delete event.lastFeedback
    const club = find(db.clubs, event.clubId, 'Club')
    club.facultyCoordinators.forEach((f) => {
      const id = newId(db)
      db.approvals.unshift({ _id: id, subjectType: 'event', subjectId: event._id, stage: 'faculty_event', approverEmail: f.email, status: 'pending', createdAt: now(), decidedAt: null, comment: '', reminderCount: 0, token: `demo-approval-${id}` })
    })
    const reviewers = db.users.filter((u) => club.facultyCoordinators.some((f) => f.email === u.email)).map((u) => u._id)
    notify(db, reviewers, 'event_reminder', 'Proposal awaiting review', `${event.title} needs your decision.`, event._id)
    audit(db, ctx, 'EVENT_SUBMITTED', 'event', event._id, { title: event.title, status: event.status })
    return viewEvent(db, event)
  }],
  ['POST /events/:id/cancel', (ctx) => {
    const { db } = ctx
    const event = owned(ctx, { allowAdmin: true })
    if (!['faculty_review', 'admin_review', 'published'].includes(event.status)) fail(409, 'INVALID_STATE', 'This event cannot be cancelled.')
    Object.assign(event, { status: 'cancelled', cancelReason: ctx.body.reason, cancelledAt: now() })
    const affected = db.registrations.filter((r) => r.eventId === event._id && r.status !== 'cancelled')
    affected.forEach((r) => { r.status = 'cancelled' })
    db.approvals.filter((a) => a.subjectId === event._id && a.status === 'pending').forEach((a) => { a.status = 'superseded' })
    notify(db, affected.map((r) => r.studentId), 'event_cancelled', 'Event cancelled', `${event.title} has been cancelled.`, event._id)
    audit(db, ctx, 'EVENT_CANCELLED', 'event', event._id, { title: event.title }, ctx.body.reason)
    return viewEvent(db, event)
  }],
  ['PUT /events/:id/volunteers', (ctx) => {
    const event = owned(ctx)
    ctx.body.volunteerIds.forEach((v) => find(ctx.db.users, v, 'User'))
    event.volunteers = ctx.body.volunteerIds
    return viewEvent(ctx.db, event)
  }],
  // body.posterUrl is prepared by the adapter from the uploaded file.
  ['POST /events/:id/poster', (ctx) => {
    const event = owned(ctx)
    event.posterUrl = ctx.body.posterUrl
    return viewEvent(ctx.db, event)
  }],
  ['GET /events/:id/approvals', (ctx) => {
    requireUser(ctx)
    return ctx.db.approvals.filter((a) => a.subjectId === ctx.params.id).map(({ token, ...a }) => a)
  }],
  ['GET /clubs/:id/events', (ctx) => {
    requireUser(ctx)
    return ctx.db.events.filter((e) => e.clubId === ctx.params.id).map((e) => viewEvent(ctx.db, e))
  }],
  ['GET /venues/:id/availability', ({ db, params, query }) => ({
    busySlots: db.events.filter((e) => e.venueId === params.id && ['faculty_review', 'admin_review', 'published'].includes(e.status) && dateKey(e.start) === query.date)
      .map((e) => ({ id: e._id, title: e.title, start: e.start, end: e.end })),
  })],
]
