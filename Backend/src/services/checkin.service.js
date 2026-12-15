import crypto from 'crypto';
import { CheckIn } from '../models/CheckIn.js';
import { Registration } from '../models/Registration.js';
import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { User } from '../models/User.js';
import {
  CHECKIN_RESULT,
  REGISTRATION_STATUS,
  EVENT_STATUS,
  ROLES,
  AUDIT_ACTIONS,
  TUNABLE
} from '../config/constants.js';
import { ticketService } from './ticket.service.js';
import { clockService } from './clock.service.js';
import { auditService } from './audit.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const isOrganiser = (club, user) =>
  Boolean(club?.organisers.some((org) => String(org) === String(user._id)));

const isCoordinator = (club, user) =>
  user.role === ROLES.FACULTY &&
  Boolean(club?.facultyCoordinators.some((c) => c.email === user.email));

async function findEventAndClub(eventId) {
  const event = await Event.findById(eventId);
  if (!event) throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
  const club = await Club.findById(event.clubId);
  return { event, club };
}

/** Decides the result of one scan. Marks attendance only when the result is OK. */
async function evaluate({ event, club, qrText, user }) {
  const allowed =
    user.role === ROLES.ADMIN ||
    isOrganiser(club, user) ||
    event.volunteers.some((v) => String(v) === String(user._id));
  if (!allowed) return { result: CHECKIN_RESULT.NOT_AUTHORISED_SCANNER };

  const ticket = ticketService.verifySignedQrText(qrText);
  if (!ticket.valid) return { result: CHECKIN_RESULT[ticket.reason] };

  const registration = await Registration.findById(ticket.registrationId);
  if (!registration) return { result: CHECKIN_RESULT.NOT_FOUND };

  const found = { registration };
  if (ticket.eventId !== String(event._id) || String(registration.eventId) !== String(event._id)) {
    return { ...found, result: CHECKIN_RESULT.WRONG_EVENT };
  }
  if (registration.status !== REGISTRATION_STATUS.CONFIRMED || event.status === EVENT_STATUS.CANCELLED) {
    return { ...found, result: CHECKIN_RESULT.CANCELLED };
  }
  if (registration.ticket?.ticketId !== ticket.ticketId) {
    return { ...found, result: CHECKIN_RESULT.NOT_FOUND };
  }

  const now = clockService.now();
  const opens = new Date(event.start.getTime() - TUNABLE.CHECKIN_OPEN_MINUTES * 60000);
  if (now < opens || now > event.end) return { ...found, result: CHECKIN_RESULT.OUTSIDE_WINDOW };

  // Single use: only one scan can change checkedInAt from null
  const marked = await Registration.findOneAndUpdate(
    { _id: registration._id, status: REGISTRATION_STATUS.CONFIRMED, checkedInAt: null },
    { $set: { checkedInAt: now, checkedInBy: user._id } },
    { new: true }
  );
  return { ...found, result: marked ? CHECKIN_RESULT.OK : CHECKIN_RESULT.ALREADY_USED };
}

// Stops spreadsheet programs from running a cell as a formula
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const checkinService = {
  /** Every attempt is recorded, successful or not. */
  async scanTicket({ eventId, qrText, user, meta = {} }) {
    const validEventId = typeof eventId === 'string' && /^[0-9a-f]{24}$/i.test(eventId);
    if (!validEventId || typeof qrText !== 'string' || !qrText || qrText.length > 500) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'eventId and qrText are required.');
    }

    const { event, club } = await findEventAndClub(eventId);
    const { result, registration } = await evaluate({ event, club, qrText, user });

    const scan = await CheckIn.create({
      eventId: event._id,
      registrationId: registration?._id || null,
      studentId: registration?.studentId || null,
      scannedBy: user._id,
      scannedAt: clockService.now(),
      result,
      // Only a fingerprint is kept, never the QR text itself
      payloadFingerprint: crypto.createHash('sha256').update(qrText).digest('hex')
    });

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: `User:${user._id}`,
      action: result === CHECKIN_RESULT.OK ? AUDIT_ACTIONS.CHECKIN_OK : AUDIT_ACTIONS.CHECKIN_REJECTED,
      entityType: 'checkin',
      entityId: scan._id,
      meta
    });

    const student = registration ? await User.findById(registration.studentId) : null;
    return {
      result,
      student: student
        ? { name: student.name, department: student.department, year: student.year }
        : null
    };
  },

  async listScans(eventId, user, { page = 1, limit = 20 } = {}) {
    const { event, club } = await findEventAndClub(eventId);
    if (user.role !== ROLES.ADMIN && !isOrganiser(club, user)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You cannot view this scan log.');
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);

    const [items, total] = await Promise.all([
      CheckIn.find({ eventId: event._id })
        .select('-payloadFingerprint')
        .populate('studentId', 'name usn')
        .sort({ scannedAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      CheckIn.countDocuments({ eventId: event._id })
    ]);

    return { items, meta: { page: safePage, limit: safeLimit, total } };
  },

  async getAttendance(eventId, user) {
    const { event, club } = await findEventAndClub(eventId);
    if (user.role !== ROLES.ADMIN && !isOrganiser(club, user) && !isCoordinator(club, user)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You cannot view this attendance report.');
    }

    const registrations = await Registration.find({ eventId: event._id })
      .populate('studentId', 'name usn department year')
      .lean();

    const confirmed = registrations.filter((r) => r.status === REGISTRATION_STATUS.CONFIRMED);
    const checkedIn = confirmed.filter((r) => r.checkedInAt).length;

    const summary = {
      registered: confirmed.length,
      checkedIn,
      noShows: clockService.now() > event.end ? confirmed.length - checkedIn : 0,
      waitlisted: registrations.filter((r) => r.status === REGISTRATION_STATUS.WAITLISTED).length
    };

    const rows = [
      ['Name', 'USN', 'Department', 'Year', 'Status', 'Checked in at'],
      ...registrations.map((r) => [
        r.studentId?.name,
        r.studentId?.usn,
        r.studentId?.department,
        r.studentId?.year,
        r.status,
        r.checkedInAt ? r.checkedInAt.toISOString() : ''
      ])
    ];

    return { summary, csv: rows.map((row) => row.map(csvCell).join(',')).join('\r\n') };
  }
};