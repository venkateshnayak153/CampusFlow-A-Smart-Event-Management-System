import { collect } from './validators.js'
import { dateKey, timeKey, toIso } from './format.js'
import { MAX_EVENT_MINUTES, MIN_EVENT_MINUTES } from './constants.js'

export const emptyEventForm = (clubId = '') => ({
  clubId, title: '', description: '', type: '', date: '', startTime: '', endTime: '', venueId: '',
  seatLimit: '', expectedTurnout: '', opensDate: '', opensTime: '', closesDate: '', closesTime: '', audience: [],
  eligibility: '', rules: '', requiredResources: '', budget: '', externalGuests: false, guestDetails: '',
})

export function formFromEvent(e) {
  return {
    ...emptyEventForm(e.clubKey),
    title: e.title || '', description: e.description || '', type: e.type || '',
    date: dateKey(e.start), startTime: timeKey(e.start), endTime: timeKey(e.end), venueId: e.venueKey,
    seatLimit: e.seatLimit ?? '', expectedTurnout: e.expectedTurnout || '',
    opensDate: dateKey(e.registrationOpensAt), opensTime: timeKey(e.registrationOpensAt),
    closesDate: dateKey(e.registrationClosesAt), closesTime: timeKey(e.registrationClosesAt),
    audience: (e.audience || []).map((a) => `${a.department}-${a.year}`),
    eligibility: e.eligibility || '', rules: e.rules || '', requiredResources: e.requiredResources || '',
    budget: e.budget ?? '', externalGuests: Boolean(e.externalGuests), guestDetails: e.guestDetails || '',
  }
}

export const audienceFromKeys = (keys) => keys.map((k) => {
  const [department, year] = k.split('-')
  return { department, year: Number(year) }
})

export function payloadFromForm(f) {
  const opens = toIso(f.opensDate, f.opensTime)
  const closes = toIso(f.closesDate, f.closesTime)
  return {
    clubId: f.clubId, title: f.title.trim(), description: f.description.trim(), type: f.type, venueId: f.venueId,
    start: toIso(f.date, f.startTime), end: toIso(f.date, f.endTime),
    audience: audienceFromKeys(f.audience),
    expectedTurnout: Number(f.expectedTurnout), seatLimit: Number(f.seatLimit),
    budget: Number(f.budget || 0), externalGuests: f.externalGuests, guestDetails: f.guestDetails.trim(),
    ...(opens ? { registrationOpensAt: opens } : {}),
    ...(closes ? { registrationClosesAt: closes } : {}),
    eligibility: f.eligibility.trim(), rules: f.rules.trim(), requiredResources: f.requiredResources.trim(),
  }
}

/** Drafts need what the server requires to store them; submission needs the descriptive fields too. */
export function validateEventForm(f, venue, forSubmit) {
  const start = toIso(f.date, f.startTime)
  const end = toIso(f.date, f.endTime)
  const minutes = start && end ? (new Date(end) - new Date(start)) / 60000 : 0
  const opens = toIso(f.opensDate, f.opensTime)
  const closes = toIso(f.closesDate, f.closesTime)
  const whole = (v) => Number.isInteger(Number(v)) && Number(v) >= 1
  const tooBig = (v) => venue && Number(v) > venue.capacity && `Exceeds the venue capacity of ${venue.capacity}.`
  return collect({
    clubId: !f.clubId && 'Choose the organising club.',
    title: f.title.trim().length < 3 && 'Use at least 3 characters.',
    description: forSubmit && !f.description.trim() && 'Describe the event before submitting.',
    type: !f.type && 'Choose a category.',
    date: (!f.date && 'Pick a date.') || (start && new Date(start) <= new Date() && 'The start must be in the future.'),
    startTime: !f.startTime && 'Enter a start time.',
    endTime: (!f.endTime && 'Enter an end time.') || (start && end && minutes <= 0 && 'Must be after the start time.')
      || (minutes > 0 && (minutes < MIN_EVENT_MINUTES || minutes > MAX_EVENT_MINUTES) && 'Events last 15 minutes to 12 hours.'),
    venueId: !f.venueId && 'Choose a venue.',
    seatLimit: (!whole(f.seatLimit) && 'Enter a whole number of seats.') || tooBig(f.seatLimit),
    expectedTurnout: (!whole(f.expectedTurnout) && 'Enter the expected turnout.') || tooBig(f.expectedTurnout),
    opensDate: (Boolean(f.opensDate) !== Boolean(f.opensTime) && 'Enter both a date and a time, or neither.')
      || (opens && (closes || start) && new Date(opens) >= new Date(closes || start) && 'Registration must open before it closes.'),
    closesDate: (Boolean(f.closesDate) !== Boolean(f.closesTime) && 'Enter both a date and a time, or neither.')
      || (closes && start && new Date(closes) > new Date(start) && 'Registration must close by the event start.'),
    audience: !f.audience.length && 'Select at least one department and year.',
    budget: Number(f.budget || 0) < 0 && 'Budget cannot be negative.',
    guestDetails: f.externalGuests && !f.guestDetails.trim() && 'Describe the external guests.',
  })
}

/** A conflict check needs only the schedule and capacity, not the whole form. */
export function validateScheduleCheck(f, venue) {
  const all = validateEventForm(f, venue, false)
  const needed = ['clubId', 'date', 'startTime', 'endTime', 'venueId', 'seatLimit', 'expectedTurnout']
  return Object.fromEntries(Object.entries(all).filter(([key]) => needed.includes(key)))
}

/** Names the fields the server accepted the request for but did not store. */
export function droppedFields(sent, saved) {
  const labels = { eligibility: 'eligibility criteria', rules: 'event rules', requiredResources: 'required resources', registrationOpensAt: 'registration start', registrationClosesAt: 'registration deadline' }
  return Object.entries(labels).filter(([key]) => {
    if (key === 'registrationOpensAt' || key === 'registrationClosesAt') {
      // An update omits the field entirely when cleared, so only compare values that were sent.
      return sent[key] && new Date(saved?.[key] || 0).getTime() !== new Date(sent[key]).getTime()
    }
    return sent[key] && saved?.[key] !== sent[key]
  }).map(([, label]) => label)
}

/** The schedule errors that can be known while the person is still typing. Empty values stay quiet. */
export function scheduleErrors(f) {
  const start = toIso(f.date, f.startTime)
  const end = toIso(f.date, f.endTime)
  const minutes = start && end ? (new Date(end) - new Date(start)) / 60000 : null
  return {
    date: f.date && start && new Date(start) <= new Date() ? 'The start must be in the future.' : undefined,
    startTime: f.date && f.startTime && start && new Date(start) <= new Date() ? 'The start must be in the future.' : undefined,
    endTime: minutes === null ? undefined
      : minutes <= 0 ? 'The end time must be after the start time.'
        : (minutes < MIN_EVENT_MINUTES || minutes > MAX_EVENT_MINUTES) ? 'Events last 15 minutes to 12 hours.' : undefined,
  }
}
