// A simplified clash check so the demo can show warnings. The real rules belong to the backend.
import { dateKey, timeKey, toIso } from '../utils/format.js'

const HOLDS = ['faculty_review', 'admin_review', 'published']
const overlap = (a, b) => new Date(a.start) < new Date(b.end) && new Date(b.start) < new Date(a.end)

function clashesFor(db, slot) {
  const found = []
  const venue = db.venues.find((v) => v._id === slot.venueId)
  if (venue && Number(slot.seatLimit) > venue.capacity) found.push({ type: 'capacity', detail: `${venue.name} holds ${venue.capacity} people.` })
  db.events.filter((e) => e._id !== slot.eventId && HOLDS.includes(e.status) && overlap(e, slot)).forEach((e) => {
    const type = e.venueId === slot.venueId ? 'venue' : e.clubId === slot.clubId ? 'club' : null
    if (type) {
      found.push({
        type, eventId: e._id, title: e.title, start: e.start, end: e.end, clubName: db.clubs.find((c) => c._id === e.clubId)?.name,
        detail: type === 'venue' ? 'The venue is already booked.' : 'Your club already has an event then.',
      })
    }
  })
  return found
}

function suggest(db, slot) {
  const length = new Date(slot.end) - new Date(slot.start)
  const make = (venueId, start, reasonNote) => ({ ...slot, venueId, start, end: new Date(new Date(start).getTime() + length).toISOString(), reasonNote })
  const candidates = [
    ...db.venues.filter((v) => v.isActive && v._id !== slot.venueId).map((v) => make(v._id, slot.start, 'Same time, different venue')),
    ...[1, 2, 3].map((d) => make(slot.venueId, new Date(new Date(slot.start).getTime() + d * 86400000).toISOString(), `Same venue, ${d} day(s) later`)),
    ...['09:00', '14:00'].filter((t) => t !== timeKey(slot.start)).map((t) => make(slot.venueId, toIso(dateKey(slot.start), t), 'Same day, different time')),
  ]
  return candidates.filter((c) => new Date(c.start) > Date.now() && !clashesFor(db, c).length).slice(0, 3)
    .map((c) => ({ venueId: c.venueId, venueName: db.venues.find((v) => v._id === c.venueId)?.name, start: c.start, end: c.end, reasonNote: c.reasonNote }))
}

export function checkClash(db, slot) {
  const clashes = clashesFor(db, slot)
  return { clear: !clashes.length, clashes, suggestions: clashes.length ? suggest(db, slot) : [] }
}
