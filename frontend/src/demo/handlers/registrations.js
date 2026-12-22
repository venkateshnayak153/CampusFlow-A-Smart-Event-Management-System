import QRCode from 'qrcode'
import { newId } from '../db.js'
import { audit, brief, fail, find, notify, organises, requireUser, viewEvent } from '../helpers.js'
import { ticketCode } from '../accounts.js'

const HOUR = 3600000
const isActive = (r) => r.status !== 'cancelled'

function eventForStaff(ctx) {
  const user = requireUser(ctx)
  const event = find(ctx.db.events, ctx.params.id, 'Event')
  if (user.role !== 'admin' && !organises(ctx.db, user, event.clubId)) fail(403, 'FORBIDDEN', 'You cannot view this event’s registrations.')
  return event
}

function scan(ctx) {
  const { db, body } = ctx
  const user = requireUser(ctx)
  const event = find(db.events, body.eventId, 'Event')
  if (user.role !== 'admin' && !organises(db, user, event.clubId) && !event.volunteers.includes(user._id)) return { result: 'NOT_AUTHORISED_SCANNER' }
  const match = /^CFDEMO\.([0-9a-f]{24})$/.exec(body.qrText || '')
  if (!match) return { result: 'MALFORMED' }
  const registration = db.registrations.find((r) => r._id === match[1])
  if (!registration) return { result: 'NOT_FOUND' }
  const student = brief(db, registration.studentId)
  if (registration.eventId !== event._id) return { result: 'WRONG_EVENT' }
  if (registration.status !== 'confirmed') return { result: 'CANCELLED', student }
  if (Date.now() > new Date(event.end)) return { result: 'EXPIRED', student }
  if (Date.now() < new Date(event.start) - HOUR) return { result: 'OUTSIDE_WINDOW', student }
  if (registration.checkedInAt) return { result: 'ALREADY_USED', student }
  registration.checkedInAt = new Date().toISOString()
  audit(db, ctx, 'CHECKIN_OK', 'checkin', registration._id)
  return { result: 'OK', student }
}

export const registrationRoutes = [
  ['GET /me/registrations', (ctx) => {
    const user = requireUser(ctx)
    return ctx.db.registrations.filter((r) => r.studentId === user._id).map((r) => {
      const event = ctx.db.events.find((e) => e._id === r.eventId)
      return { ...r, eventId: event ? viewEvent(ctx.db, event) : r.eventId }
    })
  }],
  ['POST /events/:id/registrations', (ctx) => {
    const { db } = ctx
    const user = requireUser(ctx, 'student', 'volunteer')
    const event = find(db.events, ctx.params.id, 'Event')
    if (event.status !== 'published' || Date.now() >= new Date(event.registrationClosesAt || event.start)) fail(409, 'REGISTRATION_CLOSED', 'Registration is closed.')
    if (user.department && !event.audienceKeys.includes(`${user.department}-${user.year}`)) fail(403, 'NOT_ELIGIBLE', 'This event is not open to your department and year.')
    if (db.registrations.some((r) => r.eventId === event._id && r.studentId === user._id && isActive(r))) fail(409, 'ALREADY_REGISTERED', 'You are already registered.')
    const status = event.seatsLeft > 0 ? 'confirmed' : 'waitlisted'
    if (status === 'confirmed') event.seatsLeft -= 1
    // A previously cancelled record is replaced so each student has one row per event.
    db.registrations = db.registrations.filter((r) => !(r.eventId === event._id && r.studentId === user._id))
    const registration = { _id: newId(db), eventId: event._id, studentId: user._id, status, createdAt: new Date().toISOString(), checkedInAt: null }
    db.registrations.push(registration)
    const confirmed = status === 'confirmed'
    notify(db, [user._id], 'registration_confirmed', confirmed ? 'Registration confirmed' : 'Added to the waitlist',
      confirmed ? `You are registered for ${event.title}. Your ticket is ready.` : `You are on the waitlist for ${event.title}.`, event._id)
    audit(db, ctx, confirmed ? 'REGISTRATION_CONFIRMED' : 'REGISTRATION_WAITLISTED', 'registration', registration._id)
    const position = db.registrations.filter((r) => r.eventId === event._id && r.status === 'waitlisted').length
    return { ...registration, outcome: status, ...(confirmed ? {} : { waitlistPosition: position }) }
  }],
  ['DELETE /registrations/:id', (ctx) => {
    const { db } = ctx
    const user = requireUser(ctx)
    const registration = find(db.registrations, ctx.params.id, 'Registration')
    if (registration.studentId !== user._id) fail(403, 'FORBIDDEN', 'This is not your registration.')
    const heldSeat = registration.status === 'confirmed'
    registration.status = 'cancelled'
    const event = find(db.events, registration.eventId, 'Event')
    if (heldSeat) {
      const next = db.registrations.filter((r) => r.eventId === event._id && r.status === 'waitlisted')
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))[0]
      if (next) {
        next.status = 'confirmed'
        notify(db, [next.studentId], 'waitlist_promoted', 'You are off the waitlist', `A seat opened up for ${event.title}.`, event._id)
      } else event.seatsLeft += 1
    }
    notify(db, [user._id], 'registration_cancelled', 'Registration cancelled', `Your registration for ${event.title} was cancelled.`, event._id)
    audit(db, ctx, 'REGISTRATION_CANCELLED', 'registration', registration._id)
    return {}
  }],
  ['GET /registrations/:id/ticket', async (ctx) => {
    const user = requireUser(ctx)
    const registration = find(ctx.db.registrations, ctx.params.id, 'Registration')
    if (registration.studentId !== user._id) fail(403, 'FORBIDDEN', 'This is not your ticket.')
    if (registration.status !== 'confirmed') fail(409, 'INVALID_STATE', 'Tickets are issued for confirmed registrations only.')
    const qrText = ticketCode(registration._id)
    return { qrText, qrPngDataUrl: await QRCode.toDataURL(qrText, { width: 360, margin: 1 }) }
  }],
  ['GET /events/:id/registrations', (ctx) => {
    const event = eventForStaff(ctx)
    return ctx.db.registrations.filter((r) => r.eventId === event._id).map((r) => ({ ...r, studentId: brief(ctx.db, r.studentId) }))
  }],
  ['GET /events/:id/attendance', (ctx) => {
    const event = eventForStaff(ctx)
    const list = ctx.db.registrations.filter((r) => r.eventId === event._id)
    const registered = list.filter((r) => r.status === 'confirmed').length
    const checkedIn = list.filter((r) => r.checkedInAt).length
    return { registered, checkedIn, noShows: new Date(event.end) < Date.now() ? registered - checkedIn : 0, waitlisted: list.filter((r) => r.status === 'waitlisted').length }
  }],
  ['POST /checkin/scan', scan],
]
