import crypto from 'crypto';
import { Registration } from '../models/Registration.js';
import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { User } from '../models/User.js';
import {
  REGISTRATION_STATUS,
  REGISTRATION_CANCEL_REASON,
  EVENT_STATUS,
  ROLES,
  AUDIT_ACTIONS
} from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notifierService } from './notifier.service.js';
import { notificationService } from './notification.service.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const { CONFIRMED, WAITLISTED, CANCELLED } = REGISTRATION_STATUS;

const fail = (code, status, message) => {
  throw new AppError(code, status, message);
};

// Seat changes run one at a time, so a new request cannot slip in while a
// cancelled seat is being passed to the waitlist. Assumes one server process.
let seatQueue = Promise.resolve();
function oneAtATime(task) {
  const result = seatQueue.then(task);
  seatQueue = result.catch(() => {});
  return result;
}

const newTicket = () => ({
  ticketId: crypto.randomBytes(16).toString('hex'),
  issuedAt: clockService.now()
});

function record(action, registrationId, user, meta) {
  return auditService.log({
    actorType: 'user',
    actorId: user._id,
    actorLabel: `User:${user._id}`,
    action,
    entityType: 'registration',
    entityId: registrationId,
    meta
  });
}

const formatIst = (date) =>
  date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

function email(to, subject, text, templateName, eventId) {
  return notifierService.sendEmail({ to, subject, text, templateName, entityType: 'event', entityId: eventId });
}

async function register(eventId, user, meta) {
  if (user.role === ROLES.ADMIN) {
    fail(ERROR_CODES.FORBIDDEN, 403, 'Admin accounts cannot register for events.');
  }

  const event = await Event.findById(eventId);
  if (!event) fail(ERROR_CODES.NOT_FOUND, 404, 'Event not found');

  const now = clockService.now();
  const opens = event.registrationOpensAt;
  const closes = event.registrationClosesAt || event.start;
  if (event.status !== EVENT_STATUS.PUBLISHED || (opens && now < opens) || now >= closes || now >= event.start) {
    fail(ERROR_CODES.EVENT_NOT_OPEN, 409, 'Registration is not open for this event.');
  }
  if (!event.audienceKeys.includes(`${user.department}-${user.year}`)) {
    fail(ERROR_CODES.NOT_ELIGIBLE, 403, 'This event is not open to your department and year.');
  }

  const existing = await Registration.findOne({
    eventId: event._id,
    studentId: user._id,
    status: { $in: [CONFIRMED, WAITLISTED] }
  });
  if (existing) fail(ERROR_CODES.ALREADY_REGISTERED, 409, 'You are already registered.');

  // Atomic seat grab: matches only while a seat is left
  const seat = await Event.findOneAndUpdate(
    { _id: event._id, status: EVENT_STATUS.PUBLISHED, seatsLeft: { $gt: 0 } },
    { $inc: { seatsLeft: -1 } },
    { new: true }
  );
  const status = seat ? CONFIRMED : WAITLISTED;

  let registration;
  try {
    registration = await Registration.create({
      eventId: event._id,
      studentId: user._id,
      status,
      ...(seat ? { ticket: newTicket() } : { waitlistedAt: now })
    });
  } catch (err) {
    if (seat) await Event.updateOne({ _id: event._id }, { $inc: { seatsLeft: 1 } });
    if (err.code === 11000) {
      // Only a clash on this student + event means "already registered". Any other duplicate-key
      // error (for example a stale index left in MongoDB) is a server problem, not the student's.
      const keys = Object.keys(err.keyPattern || {});
      if (keys.includes('studentId')) fail(ERROR_CODES.ALREADY_REGISTERED, 409, 'You are already registered.');
      logger.error({ err, keyPattern: err.keyPattern }, 'Unexpected duplicate key while registering');
      fail(ERROR_CODES.CONFLICT, 409, 'Could not complete the registration. Please try again.');
    }
    throw err;
  }

  await record(
    seat ? AUDIT_ACTIONS.REGISTRATION_CONFIRMED : AUDIT_ACTIONS.REGISTRATION_WAITLISTED,
    registration._id,
    user,
    meta
  );

  const waitlistPosition = seat
    ? undefined
    : await Registration.countDocuments({ eventId: event._id, status: WAITLISTED });

  await notificationService.notify([user._id], {
    type: seat ? 'registration_confirmed' : 'registration_waitlisted',
    title: seat ? 'Registration confirmed' : 'Added to the waitlist',
    message: seat ? `You are registered for ${event.title}.` : `You are on the waitlist for ${event.title}.`,
    eventId: event._id
  });
  await email(
    user.email,
    seat ? `Registration confirmed: ${event.title}` : `Added to the waitlist: ${event.title}`,
    seat
      ? `You are registered for "${event.title}".`
      : `"${event.title}" is full. You are number ${waitlistPosition} on the waitlist.`,
    seat ? 'registration_confirmed' : 'registration_waitlisted',
    event._id
  );

  return { registrationId: registration._id, outcome: status, waitlistPosition };
}

async function cancel(registrationId, user, meta) {
  const registration = await Registration.findById(registrationId);
  if (!registration || String(registration.studentId) !== String(user._id)) {
    fail(ERROR_CODES.NOT_FOUND, 404, 'Registration not found');
  }
  if (registration.status === CANCELLED || registration.checkedInAt) {
    fail(ERROR_CODES.INVALID_TRANSITION, 409, 'This registration can no longer be cancelled.');
  }

  const event = await Event.findById(registration.eventId);
  const now = clockService.now();
  if (!event || event.status !== EVENT_STATUS.PUBLISHED || now >= event.start) {
    fail(ERROR_CODES.INVALID_TRANSITION, 409, 'Registrations cannot be cancelled after the event has started.');
  }

  const heldSeat = registration.status === CONFIRMED;
  const cancelled = await Registration.findOneAndUpdate(
    { _id: registration._id, status: registration.status },
    {
      $set: { status: CANCELLED, cancelledAt: now, cancelReason: REGISTRATION_CANCEL_REASON.STUDENT },
      $unset: { ticket: 1 }
    },
    { new: true }
  );
  if (!cancelled) fail(ERROR_CODES.INVALID_TRANSITION, 409, 'The registration changed. Try again.');

  await record(AUDIT_ACTIONS.REGISTRATION_CANCELLED, registration._id, user, meta);

  // Confirm to the student. A failed notice never undoes the cancellation.
  await notificationService.notify([user._id], {
    type: 'registration_cancelled',
    title: 'Registration cancelled',
    message: heldSeat
      ? `Your registration for ${event.title} was cancelled.`
      : `You were removed from the waitlist for ${event.title}.`,
    eventId: event._id
  });
  await email(
    user.email,
    `Registration cancelled: ${event.title}`,
    heldSeat
      ? `Your registration for "${event.title}" has been cancelled and your ticket is no longer valid.\nYou can register again while seats are available.`
      : `You have been removed from the waitlist for "${event.title}".\nYou can join the waitlist again while registration is open.`,
    'registration_cancelled',
    event._id
  );

  if (!heldSeat) return { cancelled: true };

  // Pass the seat to the student who has waited longest
  const promoted = await Registration.findOneAndUpdate(
    { eventId: event._id, status: WAITLISTED },
    { $set: { status: CONFIRMED, promotedAt: now, ticket: newTicket() } },
    { sort: { waitlistedAt: 1 }, new: true }
  );

  if (!promoted) {
    await Event.updateOne(
      { _id: event._id, $expr: { $lt: ['$seatsLeft', '$seatLimit'] } },
      { $inc: { seatsLeft: 1 } }
    );
    return { cancelled: true };
  }

  await auditService.log({
    actorType: 'system',
    actorLabel: 'system:waitlist',
    action: AUDIT_ACTIONS.REGISTRATION_PROMOTED,
    entityType: 'registration',
    entityId: promoted._id
  });
  const student = await User.findById(promoted.studentId);
  if (student) {
    await notificationService.notify([student._id], {
      type: 'waitlist_promoted',
      title: 'You are off the waitlist',
      message: `A seat opened up for ${event.title}.`,
      eventId: event._id
    });
    await email(
      student.email,
      `You are off the waitlist: ${event.title}`,
      [
        `A seat opened up and you are now registered for "${event.title}".`,
        `When: ${formatIst(event.start)} IST`,
        'Your ticket is in My Tickets. If you can no longer attend, please cancel so someone else can take the seat.'
      ].join('\n'),
      'waitlist_promoted',
      event._id
    );
  }

  return { cancelled: true };
}

export const registrationService = {
  registerForEvent(eventId, user, meta = {}) {
    return oneAtATime(() => register(eventId, user, meta));
  },

  cancelRegistration(registrationId, user, meta = {}) {
    return oneAtATime(() => cancel(registrationId, user, meta));
  },

  async listMine(userId) {
    return Registration.find({ studentId: userId })
      .select('-ticket')
      .populate({
        path: 'eventId',
        populate: [
          { path: 'venueId', select: 'name building' },
          { path: 'clubId', select: 'name' }
        ]
      })
      .sort({ createdAt: -1 })
      .lean();
  },

  /** Roster for the club's organisers, its faculty coordinators and admins. */
  async listForEvent(eventId, user, { status, page = 1, limit = 20 } = {}) {
    const event = await Event.findById(eventId);
    if (!event) fail(ERROR_CODES.NOT_FOUND, 404, 'Event not found');

    const club = await Club.findById(event.clubId);
    const allowed =
      user.role === ROLES.ADMIN ||
      club?.organisers.some((org) => String(org) === String(user._id)) ||
      (user.role === ROLES.FACULTY && club?.facultyCoordinators.some((c) => c.email === user.email));
    if (!allowed) fail(ERROR_CODES.FORBIDDEN, 403, 'You cannot view these registrations.');

    const filter = { eventId: event._id };
    if (Object.values(REGISTRATION_STATUS).includes(status)) filter.status = status;

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);

    const [items, total] = await Promise.all([
      Registration.find(filter)
        .select('-ticket')
        .populate('studentId', 'name email usn department year')
        // Waitlisted rows come out in queue order
        .sort({ waitlistedAt: 1, createdAt: 1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      Registration.countDocuments(filter)
    ]);

    return { items, meta: { page: safePage, limit: safeLimit, total } };
  }
};