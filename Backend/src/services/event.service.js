import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { Venue } from '../models/Venue.js';
import { Approval } from '../models/Approval.js';
import { EVENT_STATUS, CLUB_STATUS, AUDIT_ACTIONS, TUNABLE, ACTIVE_STATUSES } from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { clashService } from './clash.service.js';
import { approvalService } from './approval.service.js';
import { notificationService } from './notification.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

function isOrganiserOf(club, userId) {
  return (club?.organisers || []).some((org) => org.toString() === userId.toString());
}

/** Rejects a draft whose final values are impossible. */
async function assertValidDraft({ venueId, start, end, seatLimit, registrationOpensAt: opens, registrationClosesAt: closes }) {
  const fail = (message) => {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, message);
  };

  const venue = await Venue.findById(venueId);
  if (!venue || !venue.isActive) fail('Selected venue is inactive or does not exist.');

  const minutes = (new Date(end) - new Date(start)) / 60000;
  if (Number.isNaN(minutes)) fail('Start and end must be valid dates.');
  if (minutes <= 0) fail('End time must be after start time.');
  if (minutes < TUNABLE.MIN_EVENT_MINUTES || minutes > TUNABLE.MAX_EVENT_MINUTES) {
    fail(`Event duration must be between ${TUNABLE.MIN_EVENT_MINUTES} and ${TUNABLE.MAX_EVENT_MINUTES} minutes.`);
  }
  if (opens && new Date(opens) >= new Date(closes || start)) fail('Registration must open before it closes.');
  if (seatLimit > venue.capacity) fail(`Seat limit cannot exceed the venue capacity (${venue.capacity}).`);
}

// Submissions run one at a time, so two of them can never take the same slot.
// This assumes a single server process.
let submitQueue = Promise.resolve();
function oneAtATime(task) {
  const result = submitQueue.then(task);
  submitQueue = result.catch(() => {});
  return result;
}

async function submitDraft(eventId, user, meta) {
  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
  }

  const club = await Club.findById(event.clubId);
  if (!club || club.status !== CLUB_STATUS.ACTIVE) {
    throw new AppError(ERROR_CODES.CLUB_NOT_ACTIVE, 403, 'Only active clubs can submit events.');
  }
  if (user.role !== 'admin' && !isOrganiserOf(club, user._id)) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
  }
  if (event.status !== EVENT_STATUS.DRAFT) {
    throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'Only draft events can be submitted.');
  }

  await assertValidDraft(event);
  const now = clockService.now();
  if (event.start <= now) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Start time must be in the future.');
  }
  if (!event.audienceKeys?.length) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Select at least one audience group.');
  }

  const clash = await clashService.checkClash({
    eventId: event._id,
    venueId: event.venueId,
    clubId: event.clubId,
    start: event.start,
    end: event.end,
    audienceKeys: [...event.audienceKeys],
    expectedTurnout: event.expectedTurnout,
    seatLimit: event.seatLimit
  });

  const actor = { actorType: 'user', actorId: user._id, actorLabel: `User:${user._id}`, entityType: 'event', entityId: event._id, meta };

  if (!clash.clear) {
    await auditService.log({ ...actor, action: AUDIT_ACTIONS.EVENT_CLASH_BLOCKED });
    throw new AppError(ERROR_CODES.CLASH_DETECTED, 409, 'This proposal overlaps another event.', {
      clashes: clash.clashes,
      suggestions: clash.suggestions
    });
  }

  // Guarded move: matches only if the draft has not changed since it was checked
  const submitted = await Event.findOneAndUpdate(
    { _id: event._id, status: EVENT_STATUS.DRAFT, updatedAt: event.updatedAt },
    {
      $set: {
        status: EVENT_STATUS.FACULTY_REVIEW,
        holdsSlotSince: now,
        requiresAdminApproval:
          (event.budget || 0) > TUNABLE.BUDGET_ADMIN_THRESHOLD || !!event.externalGuests
      },
      $inc: { approvalRound: 1 }
    },
    { new: true }
  );
  if (!submitted) {
    throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'The draft changed while submitting. Try again.');
  }

  let emails;
  try {
    emails = await approvalService.createFacultyApprovals({ event: submitted, club, meta });
  } catch (err) {
    // Do not leave the event waiting for approvals that do not exist
    await Approval.deleteMany({ subjectType: 'event', subjectId: event._id, round: submitted.approvalRound });
    await Event.updateOne(
      { _id: event._id, status: { $in: ACTIVE_STATUSES } },
      { $set: { status: EVENT_STATUS.DRAFT, holdsSlotSince: null } }
    );
    throw err;
  }

  await auditService.log({ ...actor, action: AUDIT_ACTIONS.EVENT_SUBMITTED });
  await notificationService.notifyFaculty(club.facultyCoordinators, {
    type: 'event_reminder',
    title: 'Proposal awaiting review',
    message: `${club.name} submitted "${submitted.title}" for your approval.`,
    eventId: submitted._id
  });
  await approvalService.sendApprovalEmails(emails);

  return submitted;
}

export const eventService = {
  submitEvent(eventId, user, meta = {}) {
    return oneAtATime(() => submitDraft(eventId, user, meta));
  },

  async createDraft(data, userId, meta = {}) {
    const club = await Club.findById(data.clubId);
    if (!club || club.status !== CLUB_STATUS.ACTIVE) {
      throw new AppError(ERROR_CODES.CLUB_NOT_ACTIVE, 403, 'Events can only be created for active clubs.');
    }

    if (!club.organisers.some((org) => org.toString() === userId.toString())) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }

    await assertValidDraft(data);

    // Derive audienceKeys
    const audienceKeys = (data.audience || []).map((a) => `${a.department}-${a.year}`);

    const requiresAdminApproval =
      (data.budget || 0) > TUNABLE.BUDGET_ADMIN_THRESHOLD || !!data.externalGuests;

    const { posterUrl, seatsLeft, status, ...clientFields } = data;
    const event = await Event.create({
      ...clientFields,
      createdBy: userId,
      status: EVENT_STATUS.DRAFT,
      audienceKeys,
      requiresAdminApproval
    });

    await auditService.log({
      actorType: 'user',
      actorId: userId,
      actorLabel: `User:${userId}`,
      action: AUDIT_ACTIONS.EVENT_CREATED,
      entityType: 'event',
      entityId: event._id,
      after: event.toObject(),
      meta
    });

    return event;
  },

  async dryRunClash(data, user) {
    const club = await Club.findById(data.clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }
    // Reviewers need the same check the organiser sees: admins, and the club's own coordinators
    const isCoordinator =
      user.role === 'faculty' &&
      (club.facultyCoordinators || []).some((c) => c.email === String(user.email).toLowerCase());
    if (user.role !== 'admin' && !isCoordinator && !isOrganiserOf(club, user._id)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }

    let audienceKeys = [];
    if (data.audience) {
      audienceKeys = data.audience.map((a) => `${a.department}-${a.year}`);
    } else if (data.audienceKeys) {
      audienceKeys = data.audienceKeys;
    }

    return clashService.checkClash({
      eventId: data.eventId,
      venueId: data.venueId,
      clubId: data.clubId,
      start: data.start,
      end: data.end,
      audienceKeys,
      expectedTurnout: data.expectedTurnout,
      seatLimit: data.seatLimit
    });
  },

  async listPublishedEvents(filters = {}, currentUser = null) {
    const query = { status: EVENT_STATUS.PUBLISHED };

    if (filters.venueId) query.venueId = filters.venueId;
    if (filters.clubId) query.clubId = filters.clubId;
    if (filters.from || filters.to) {
      query.start = {};
      if (filters.from) query.start.$gte = new Date(filters.from);
      if (filters.to) query.start.$lte = new Date(filters.to);
    }
    if (filters.audience) {
      query.audienceKeys = filters.audience;
    }
    if (filters.q) {
      query.title = { $regex: filters.q, $options: 'i' };
    }

    const safeLimit = Math.min(Math.max(parseInt(filters.limit, 10) || 20, 1), 100);
    const skip = (Math.max(parseInt(filters.page, 10) || 1, 1) - 1) * safeLimit;

    const [events, total] = await Promise.all([
      Event.find(query)
        .populate('clubId', 'name department')
        .populate('venueId', 'name building capacity')
        .sort({ start: 1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Event.countDocuments(query)
    ]);

    // Add audience-eligible flag for students
    let studentKey = null;
    if (currentUser && currentUser.department && currentUser.year) {
      studentKey = `${currentUser.department}-${currentUser.year}`;
    }

    const formattedEvents = events.map((ev) => ({
      ...ev,
      isEligible: studentKey ? (ev.audienceKeys || []).includes(studentKey) : true
    }));

    return {
      events: formattedEvents,
      meta: { page: parseInt(filters.page, 10) || 1, limit: safeLimit, total }
    };
  },

  async getEventById(eventId, currentUser = null) {
    const event = await Event.findById(eventId)
      .populate('clubId', 'name department organisers facultyCoordinators')
      .populate('venueId', 'name building capacity facilities')
      .populate('createdBy', 'name email');

    if (!event) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    }

    const isInsider = Boolean(currentUser) && (
      currentUser.role === 'admin'
      || isOrganiserOf(event.clubId, currentUser._id)
      || (event.clubId?.facultyCoordinators || []).some(
        (c) => c.email.toLowerCase() === currentUser.email?.toLowerCase()
      )
    );

    if (isInsider) return event;

    if (event.status !== EVENT_STATUS.PUBLISHED) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    }

    // Public view: hide people's details
    const publicEvent = event.toObject();
    if (publicEvent.clubId) {
      delete publicEvent.clubId.organisers;
      delete publicEvent.clubId.facultyCoordinators;
    }
    if (publicEvent.createdBy) delete publicEvent.createdBy.email;
    return publicEvent;
  },

  async listClubEvents(clubId, user) {
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }
    if (user.role !== 'admin' && !isOrganiserOf(club, user._id)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }

    return Event.find({ clubId })
      .populate('venueId', 'name capacity')
      .sort({ createdAt: -1 });
  },

  async updateDraft(eventId, updates, userId, meta = {}) {
    const event = await Event.findById(eventId);
    if (!event) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    }

    if (event.status !== EVENT_STATUS.DRAFT) {
      throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'Only draft events can be modified.');
    }

    const club = await Club.findById(event.clubId);
    if (!club.organisers.some((org) => org.toString() === userId.toString())) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }

    const before = event.toObject();

    if (updates.title) event.title = updates.title;
    if (updates.description !== undefined) event.description = updates.description;
    if (updates.type) event.type = updates.type;
    if (updates.venueId) event.venueId = updates.venueId;
    if (updates.start) event.start = new Date(updates.start);
    if (updates.end) event.end = new Date(updates.end);
    if (!(event.end > event.start)) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'End time must be after start time', [
        { field: 'end', message: 'End time must be after start time' }
      ]);
    }
    if (updates.expectedTurnout !== undefined) event.expectedTurnout = updates.expectedTurnout;
    if (updates.seatLimit !== undefined) event.seatLimit = updates.seatLimit;
    if (updates.budget !== undefined) event.budget = updates.budget;
    if (updates.externalGuests !== undefined) event.externalGuests = updates.externalGuests;
    if (updates.guestDetails !== undefined) event.guestDetails = updates.guestDetails;
    if (updates.eligibility !== undefined) event.eligibility = updates.eligibility;
    if (updates.rules !== undefined) event.rules = updates.rules;
    if (updates.requiredResources !== undefined) event.requiredResources = updates.requiredResources;
    if (updates.registrationOpensAt !== undefined) {
      event.registrationOpensAt = updates.registrationOpensAt ? new Date(updates.registrationOpensAt) : undefined;
    }
    if (updates.registrationClosesAt !== undefined) {
      event.registrationClosesAt = updates.registrationClosesAt ? new Date(updates.registrationClosesAt) : undefined;
    }

    if (updates.audience) {
      event.audience = updates.audience;
      event.audienceKeys = updates.audience.map((a) => `${a.department}-${a.year}`);
    }

    await assertValidDraft(event);

    event.requiresAdminApproval =
      (event.budget || 0) > TUNABLE.BUDGET_ADMIN_THRESHOLD || !!event.externalGuests;

    await event.save();

    await auditService.log({
      actorType: 'user',
      actorId: userId,
      actorLabel: `User:${userId}`,
      action: AUDIT_ACTIONS.EVENT_UPDATED,
      entityType: 'event',
      entityId: event._id,
      before,
      after: event.toObject(),
      meta
    });

    return event;
  },

  async deleteDraft(eventId, userId, meta = {}) {
    const event = await Event.findById(eventId);
    if (!event) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    }

    if (event.status !== EVENT_STATUS.DRAFT) {
      throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'Only draft events can be deleted.');
    }

    const club = await Club.findById(event.clubId);
    if (!club.organisers.some((org) => org.toString() === userId.toString())) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }

    await Event.findByIdAndDelete(eventId);

    await auditService.log({
      actorType: 'user',
      actorId: userId,
      actorLabel: `User:${userId}`,
      action: AUDIT_ACTIONS.EVENT_DELETED,
      entityType: 'event',
      entityId: eventId,
      before: event.toObject(),
      meta
    });

    return { message: 'Draft event deleted successfully' };
  },

  async updateVolunteers(eventId, volunteerIds, userId, meta = {}) {
    const event = await Event.findById(eventId);
    if (!event) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    }

    const club = await Club.findById(event.clubId);
    const isOrganiser = club.organisers.some((org) => org.toString() === userId.toString());
    const user = meta.currentUser;
    const isAdmin = user && user.role === 'admin';

    if (!isOrganiser && !isAdmin) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Unauthorized to manage volunteers for this event.');
    }

    event.volunteers = volunteerIds;
    await event.save();

    await auditService.log({
      actorType: 'user',
      actorId: userId,
      actorLabel: `User:${userId}`,
      action: AUDIT_ACTIONS.EVENT_VOLUNTEERS_UPDATED,
      entityType: 'event',
      entityId: event._id,
      after: { volunteers: volunteerIds },
      meta
    });

    return event;
  }
};