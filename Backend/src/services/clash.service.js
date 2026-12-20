import { Event } from '../models/Event.js';
import { Venue } from '../models/Venue.js';
import { ACTIVE_STATUSES, TUNABLE } from '../config/constants.js';
import { clockService } from './clock.service.js';

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
// India has no daylight saving, so a fixed offset is exact. Working hours are defined in IST.
const IST_OFFSET_MS = 330 * MINUTE;
// The requested day plus the next two
const SEARCH_DAYS = 3;

const istTimeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
});

/** The UTC instant of 00:00 IST on the IST calendar day that contains `date`. */
function istMidnight(date) {
  return new Date(Math.floor((date.getTime() + IST_OFFSET_MS) / DAY) * DAY - IST_OFFSET_MS);
}

/** Strict overlap: events that only touch at an edge do not clash. */
function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

function describeShift(candidateStart, requestedStart) {
  const dayDiff = Math.round((istMidnight(candidateStart) - istMidnight(requestedStart)) / DAY);
  if (dayDiff > 0) {
    return `${dayDiff} day${dayDiff > 1 ? 's' : ''} later at ${istTimeFormat.format(candidateStart)}`;
  }
  const diffMinutes = Math.round((candidateStart - requestedStart) / MINUTE);
  if (diffMinutes === 0) return 'same time';
  const abs = Math.abs(diffMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  const parts = [];
  if (hours) parts.push(`${hours} hour${hours > 1 ? 's' : ''}`);
  if (minutes) parts.push(`${minutes} minutes`);
  return `${parts.join(' ')} ${diffMinutes > 0 ? 'later' : 'earlier'}`;
}

/**
 * Pure search over one working day (no database access, so it can be tested directly).
 * Returns every fully clear (venue, start) candidate, unranked.
 *
 * `events` are the slot-holding events that overlap the day's working window.
 * `venues` are active venues already filtered to enough capacity.
 */
export function findFreeSlotsForDay({ dayStart, request, events, venues, now }) {
  const { start, end, venueId, clubId, audienceKeys = [] } = request;
  const duration = end.getTime() - start.getTime();
  const { START_HOUR, START_MINUTE, END_HOUR, END_MINUTE } = TUNABLE.WORKING_HOURS;
  const windowStart = dayStart.getTime() + (START_HOUR * 60 + START_MINUTE) * MINUTE;
  const windowEnd = dayStart.getTime() + (END_HOUR * 60 + END_MINUTE) * MINUTE;
  if (duration <= 0 || windowEnd - windowStart < duration) return [];

  // Step grid across working hours, plus the exact requested time so that
  // "other venue, same time" is always offered even if it is not on the grid
  const starts = new Set();
  for (let t = windowStart; t + duration <= windowEnd; t += TUNABLE.SLOT_STEP_MINUTES * MINUTE) {
    starts.add(t);
  }
  const requestedMs = start.getTime();
  if (requestedMs >= windowStart && requestedMs + duration <= windowEnd) starts.add(requestedMs);

  const keySet = new Set(audienceKeys);
  const found = [];

  for (const s of starts) {
    if (s <= now.getTime()) continue;
    const e = s + duration;
    const overlapping = events.filter((ev) => overlaps(ev.start.getTime(), ev.end.getTime(), s, e));

    // Organiser and audience clashes do not depend on the venue, so they rule out the time itself
    if (overlapping.some((ev) => String(ev.clubId) === String(clubId))) continue;
    if (overlapping.some((ev) => (ev.audienceKeys || []).some((k) => keySet.has(k)))) continue;

    const busyVenues = new Set(overlapping.map((ev) => String(ev.venueId)));
    for (const venue of venues) {
      if (busyVenues.has(String(venue._id))) continue;
      const sameVenue = String(venue._id) === String(venueId);
      const candidateStart = new Date(s);
      found.push({
        venueId: venue._id,
        venueName: venue.name,
        start: candidateStart,
        end: new Date(e),
        sameVenue,
        distance: Math.abs(s - requestedMs),
        reasonNote: `${sameVenue ? 'Same venue' : venue.name}, ${describeShift(candidateStart, start)}`
      });
    }
  }
  return found;
}

/** Closest to the requested start first, then the requested venue, then venue name for a stable order. */
function rankSuggestions(found) {
  return found.sort(
    (a, b) =>
      a.distance - b.distance ||
      Number(b.sameVenue) - Number(a.sameVenue) ||
      a.venueName.localeCompare(b.venueName)
  );
}

export const clashService = {
  /**
   * Check for clashes across venue, organiser, audience, and capacity
   * Sourced directly from brain.md Section 8.1
   */
  async checkClash({
    eventId = null,
    venueId,
    clubId,
    start,
    end,
    audienceKeys,
    expectedTurnout,
    seatLimit
  }) {
    const startDate = new Date(start);
    const endDate = new Date(end);

    const venue = await Venue.findById(venueId);
    if (!venue || !venue.isActive) {
      return {
        clear: false,
        clashes: [{ type: 'venue', detail: 'Selected venue is inactive or does not exist' }],
        suggestions: []
      };
    }

    const clashes = [];

    // Capacity check (not an overlap check)
    if (expectedTurnout > venue.capacity || seatLimit > venue.capacity) {
      clashes.push({
        type: 'capacity',
        detail: `Expected turnout (${expectedTurnout}) or seat limit (${seatLimit}) exceeds venue capacity (${venue.capacity})`
      });
    }

    // Overlap query condition: existing.start < new.end AND existing.end > new.start
    const candidateQuery = {
      status: { $in: ACTIVE_STATUSES },
      start: { $lt: endDate },
      end: { $gt: startDate }
    };
    if (eventId) {
      candidateQuery._id = { $ne: eventId };
    }

    const overlappingEvents = await Event.find(candidateQuery).populate('clubId', 'name');

    for (const ev of overlappingEvents) {
      // 1. Venue clash
      if (ev.venueId.toString() === venueId.toString()) {
        clashes.push({
          type: 'venue',
          eventId: ev._id,
          title: ev.title,
          clubName: ev.clubId?.name,
          start: ev.start,
          end: ev.end,
          detail: `Venue is already booked from ${ev.start.toISOString()} to ${ev.end.toISOString()}`
        });
      }

      // 2. Organiser clash
      if (ev.clubId && ev.clubId._id.toString() === clubId.toString()) {
        clashes.push({
          type: 'organiser',
          eventId: ev._id,
          title: ev.title,
          clubName: ev.clubId?.name,
          start: ev.start,
          end: ev.end,
          detail: `Club already has another slot-holding event during this time`
        });
      }

      // 3. Audience clash
      const audienceIntersection = (ev.audienceKeys || []).filter((k) => audienceKeys.includes(k));
      if (audienceIntersection.length > 0) {
        clashes.push({
          type: 'audience',
          eventId: ev._id,
          title: ev.title,
          clubName: ev.clubId?.name,
          start: ev.start,
          end: ev.end,
          detail: `Audience clash on: ${audienceIntersection.join(', ')}`
        });
      }
    }

    const clear = clashes.length === 0;
    if (clear) return { clear, clashes, suggestions: [] };

    const { suggestions, note } = await this.generateSuggestions({
      eventId,
      venueId,
      clubId,
      start: startDate,
      end: endDate,
      audienceKeys,
      expectedTurnout,
      seatLimit
    });

    return { clear, clashes, suggestions, ...(note && { suggestionsNote: note }) };
  },

  /**
   * Suggest the nearest free slots (brain.md Section 8.1 Suggestion algorithm).
   * Same venue at other times, and other big-enough venues at the requested time and nearby times.
   * Searches the requested day first, then the next two days only if that day has nothing.
   */
  async generateSuggestions({ eventId = null, venueId, clubId, start, end, audienceKeys = [], expectedTurnout, seatLimit }) {
    const requiredCapacity = Math.max(expectedTurnout || 0, seatLimit || 0);
    const venues = await Venue.find({ isActive: true, capacity: { $gte: requiredCapacity } }).select('name capacity');
    if (venues.length === 0) {
      return { suggestions: [], note: 'No active venue is large enough for this event.' };
    }

    const now = clockService.now();
    const firstDay = istMidnight(start);
    const { START_HOUR, START_MINUTE, END_HOUR, END_MINUTE } = TUNABLE.WORKING_HOURS;

    for (let d = 0; d < SEARCH_DAYS; d += 1) {
      const dayStart = new Date(firstDay.getTime() + d * DAY);
      const windowStart = new Date(dayStart.getTime() + (START_HOUR * 60 + START_MINUTE) * MINUTE);
      const windowEnd = new Date(dayStart.getTime() + (END_HOUR * 60 + END_MINUTE) * MINUTE);

      // One query per day for every slot-holding event, then everything else happens in memory
      const query = {
        status: { $in: ACTIVE_STATUSES },
        start: { $lt: windowEnd },
        end: { $gt: windowStart }
      };
      if (eventId) query._id = { $ne: eventId };
      const events = await Event.find(query).select('venueId clubId audienceKeys start end').lean();

      const found = findFreeSlotsForDay({
        dayStart,
        request: { start, end, venueId, clubId, audienceKeys },
        events,
        venues,
        now
      });

      if (found.length > 0) {
        const suggestions = rankSuggestions(found)
          .slice(0, TUNABLE.SUGGESTION_COUNT)
          .map(({ venueId: id, venueName, start: s, end: e, reasonNote }) => ({
            venueId: id,
            venueName,
            start: s,
            end: e,
            reasonNote
          }));
        return { suggestions };
      }
    }

    return {
      suggestions: [],
      note: `No free slot found within working hours over the next ${SEARCH_DAYS} days. Try a different date or a shorter duration.`
    };
  }
};
