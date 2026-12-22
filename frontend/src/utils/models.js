import { API_BASE_URL, DEMO_MODE } from '../services/config.js'

// Posters are served by whichever backend we are talking to, even if the saved link
// names another host (for example localhost).
function posterSrc(url) {
  const at = url ? url.indexOf('/uploads/posters/') : -1
  return DEMO_MODE || at < 0 ? url || '' : new URL(API_BASE_URL).origin + url.slice(at)
}

// Normalisers. The server mixes populated objects and bare ids, and `_id` with `id`.
export const idOf = (x) => (x && typeof x === 'object' ? x._id || x.id || '' : x || '')
const obj = (x) => (x && typeof x === 'object' ? x : null)

export function toEvent(raw) {
  if (!raw) return null
  const club = obj(raw.clubId) || obj(raw.club)
  const venue = obj(raw.venueId) || obj(raw.venue)
  const seatsTaken = typeof raw.seatLimit === 'number' && typeof raw.seatsLeft === 'number'
    ? Math.max(raw.seatLimit - raw.seatsLeft, 0) : null
  return {
    ...raw,
    id: idOf(raw),
    club,
    clubKey: idOf(raw.clubId) || idOf(raw.club),
    clubName: club?.name || raw.clubName || '',
    venue,
    venueKey: idOf(raw.venueId) || idOf(raw.venue),
    venueName: venue?.name || raw.venueName || '',
    posterUrl: posterSrc(raw.posterUrl),
    seatsTaken,
    registrationCount: raw.registrationCount ?? seatsTaken,
  }
}

export function toRegistration(raw) {
  const event = toEvent(obj(raw.event) || obj(raw.eventId))
  return {
    ...raw,
    id: idOf(raw) || raw.registrationId,
    event,
    eventKey: event?.id || idOf(raw.eventId),
    student: obj(raw.student) || obj(raw.studentId),
  }
}

export const isActiveRegistration = (r) => r.status === 'confirmed' || r.status === 'waitlisted'

export function registrationBucket(r, now = Date.now()) {
  if (r.status === 'cancelled' || r.event?.status === 'cancelled') return 'cancelled'
  if (r.event?.status === 'completed' || (r.event?.end && new Date(r.event.end).getTime() < now)) return 'completed'
  return 'upcoming'
}

/**
 * Which registration button to show. This only drives the UI: the server makes the real decision.
 */
export function registrationState(event, registration, user, now = Date.now()) {
  if (registration && isActiveRegistration(registration)) {
    return { key: 'registered', label: registration.status === 'waitlisted' ? 'On Waitlist' : 'Registered', disabled: true }
  }
  const opens = event.registrationOpensAt && new Date(event.registrationOpensAt).getTime()
  const closes = new Date(event.registrationClosesAt || event.start).getTime()
  if (event.status !== 'published' || now >= closes || now >= new Date(event.start).getTime()) {
    return { key: 'closed', label: 'Registration Closed', disabled: true }
  }
  if (opens && now < opens) return { key: 'closed', label: 'Registration Not Open Yet', disabled: true }
  if (user?.department && user?.year && event.audienceKeys?.length
    && !event.audienceKeys.includes(`${user.department}-${user.year}`)) {
    return { key: 'ineligible', label: 'Not Eligible', disabled: true }
  }
  if (typeof event.seatsLeft === 'number' && event.seatsLeft <= 0) {
    return event.waitlistEnabled === false
      ? { key: 'full', label: 'Event Full', disabled: true }
      : { key: 'waitlist', label: 'Join Waitlist', disabled: false }
  }
  return { key: 'open', label: 'Register', disabled: false }
}

export const audienceSummary = (audience = []) => {
  if (!audience.length) return 'Not specified'
  const byDept = {}
  audience.forEach((a) => { (byDept[a.department] ||= []).push(a.year) })
  return Object.entries(byDept).map(([d, ys]) => `${d} (year ${ys.sort().join(', ')})`).join(' · ')
}
