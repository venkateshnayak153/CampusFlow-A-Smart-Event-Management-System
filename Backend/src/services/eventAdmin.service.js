import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { User } from '../models/User.js';
import { Approval } from '../models/Approval.js';
import { Registration } from '../models/Registration.js';
import {
  EVENT_STATUS,
  APPROVAL_STAGE,
  APPROVAL_STATUS,
  APPROVAL_DECISION,
  APPROVER_TYPE,
  REGISTRATION_STATUS,
  REGISTRATION_CANCEL_REASON,
  ROLES,
  AUDIT_ACTIONS
} from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notifierService } from './notifier.service.js';
import { notificationService } from './notification.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const fail = (code, status, message) => {
  throw new AppError(code, status, message);
};

const POPULATE = [
  { path: 'clubId', select: 'name department' },
  { path: 'venueId', select: 'name building capacity' },
  { path: 'createdBy', select: 'name' }
];

const SAFE_APPROVAL = '-tokenHash -otpHash -otpExpiresAt -decidedIp -decidedUserAgent';

async function loadEventForStaff(eventId, user) {
  const event = await Event.findById(eventId);
  if (!event) fail(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
  const club = await Club.findById(event.clubId);
  const isOrganiser = (club?.organisers || []).some((o) => String(o) === String(user._id));
  const isCoordinator = (club?.facultyCoordinators || []).some(
    (c) => c.email === String(user.email).toLowerCase()
  );
  return { event, club, isOrganiser, isCoordinator };
}

async function emailAll(recipients, { subject, text, templateName, eventId }) {
  for (const to of recipients) {
    try {
      await notifierService.sendEmail({ to, subject, text, templateName, entityType: 'event', entityId: eventId });
    } catch {
      // delivery failures are logged by the notifier; they must not undo a decision
    }
  }
}

export const eventAdminService = {
  /** Approval records for one event, visible to the club's people and admins. */
  async listApprovals(eventId, user) {
    const { event, isOrganiser, isCoordinator } = await loadEventForStaff(eventId, user);
    if (user.role !== ROLES.ADMIN && !isOrganiser && !isCoordinator) {
      fail(ERROR_CODES.FORBIDDEN, 403, 'You cannot view these approvals.');
    }
    return Approval.find({ subjectType: 'event', subjectId: event._id })
      .select(SAFE_APPROVAL)
      .sort({ createdAt: 1 })
      .lean();
  },

  /** The signed-in coordinator's own approval requests. */
  async facultyApprovals(user, status) {
    const filter = { stage: APPROVAL_STAGE.FACULTY_EVENT, approverEmail: String(user.email).toLowerCase() };
    if (status && status !== 'all') {
      if (!Object.values(APPROVAL_STATUS).includes(status)) fail(ERROR_CODES.VALIDATION_ERROR, 400, 'Unknown status.');
      filter.status = status;
    }
    const rows = await Approval.find(filter).select(SAFE_APPROVAL).sort({ createdAt: -1 }).lean();
    const events = await Event.find({ _id: { $in: rows.map((r) => r.subjectId) } }).populate(POPULATE).lean();
    const byId = new Map(events.map((e) => [String(e._id), e]));
    return rows
      .map((r) => ({ ...r, event: byId.get(String(r.subjectId)) || null }))
      .filter((r) => r.event);
  },

  /** Events waiting for an administrator (status pending) or flagged expired. */
  async adminQueue({ status = 'pending' } = {}) {
    const filter =
      status === 'expired'
        ? { stage: APPROVAL_STAGE.FACULTY_EVENT, status: APPROVAL_STATUS.EXPIRED }
        : { stage: APPROVAL_STAGE.ADMIN_EVENT, ...(status === 'all' ? {} : { status }) };
    const rows = await Approval.find(filter).select(SAFE_APPROVAL).sort({ createdAt: -1 }).lean();
    const events = await Event.find({ _id: { $in: rows.map((r) => r.subjectId) } }).populate(POPULATE).lean();
    const byId = new Map(events.map((e) => [String(e._id), e]));
    const seen = new Set();
    return rows
      .map((r) => ({ ...r, event: byId.get(String(r.subjectId)) || null }))
      .filter((r) => {
        if (!r.event) return false;
        if (status !== 'expired') return true;
        // Expired records stay on file after an override, so list only events still waiting
        // for a decision, once each even when both coordinators' approvals expired
        if (r.event.status !== EVENT_STATUS.FACULTY_REVIEW || seen.has(String(r.subjectId))) return false;
        seen.add(String(r.subjectId));
        return true;
      });
  },

  /** Administrator decision on an event in admin_review. Guarded so the first decision wins. */
  async adminDecide(eventId, decision, comment, admin, meta = {}) {
    const note = typeof comment === 'string' ? comment.trim().slice(0, 1000) : '';
    if (decision !== APPROVAL_DECISION.APPROVE && !note) {
      fail(ERROR_CODES.VALIDATION_ERROR, 400, 'A comment is required for this decision.');
    }
    const event = await Event.findById(eventId);
    if (!event) fail(ERROR_CODES.NOT_FOUND, 404, 'Event not found');

    // Normal case: the event is in admin review. Override case: the faculty stage expired with
    // no decision, so the event is still in faculty review and the admin may decide directly.
    const fromFacultyStage = event.status === EVENT_STATUS.FACULTY_REVIEW;
    if (fromFacultyStage) {
      const facultyFilter = {
        subjectType: 'event',
        subjectId: event._id,
        stage: APPROVAL_STAGE.FACULTY_EVENT,
        round: event.approvalRound
      };
      const stillPending = await Approval.countDocuments({ ...facultyFilter, status: APPROVAL_STATUS.PENDING });
      const hasExpired = await Approval.countDocuments({ ...facultyFilter, status: APPROVAL_STATUS.EXPIRED });
      if (stillPending > 0 || hasExpired === 0) {
        fail(ERROR_CODES.INVALID_TRANSITION, 409, 'Faculty review is still in progress for this event.');
      }
    } else if (event.status !== EVENT_STATUS.ADMIN_REVIEW) {
      fail(ERROR_CODES.INVALID_TRANSITION, 409, 'This event is not awaiting administrator review.');
    }

    const now = clockService.now();
    let change;
    let approvalStatus;
    if (decision === APPROVAL_DECISION.APPROVE) {
      if (event.start <= now) {
        fail(ERROR_CODES.INVALID_TRANSITION, 409, 'The start time has passed, so this event cannot be approved.');
      }
      approvalStatus = APPROVAL_STATUS.APPROVED;
      change = {
        status: EVENT_STATUS.PUBLISHED,
        publishedAt: now,
        seatsLeft: event.seatLimit,
        registrationOpensAt: event.registrationOpensAt || now,
        registrationClosesAt: event.registrationClosesAt || event.start
      };
    } else {
      const rejected = decision === APPROVAL_DECISION.REJECT;
      approvalStatus = rejected ? APPROVAL_STATUS.REJECTED : APPROVAL_STATUS.CHANGES_REQUESTED;
      change = {
        status: rejected ? EVENT_STATUS.REJECTED : EVENT_STATUS.DRAFT,
        holdsSlotSince: null,
        lastFeedback: { by: admin._id, comment: note, at: now }
      };
    }

    const moved = await Event.findOneAndUpdate(
      { _id: event._id, status: event.status, approvalRound: event.approvalRound },
      { $set: change },
      { new: true }
    );
    if (!moved) fail(ERROR_CODES.ALREADY_DECIDED, 409, 'This event has already been decided.');

    const record = {
      status: approvalStatus,
      decision,
      comment: note,
      decidedAt: now,
      decidedVia: 'console',
      approverUserId: admin._id,
      approverEmail: admin.email
    };
    const updated = await Approval.findOneAndUpdate(
      { subjectType: 'event', subjectId: event._id, stage: APPROVAL_STAGE.ADMIN_EVENT, status: APPROVAL_STATUS.PENDING },
      { $set: record }
    );
    if (!updated) {
      await Approval.create({
        subjectType: 'event',
        subjectId: event._id,
        stage: APPROVAL_STAGE.ADMIN_EVENT,
        round: event.approvalRound,
        approverType: APPROVER_TYPE.ADMIN_USER,
        ...record
      });
    }

    const actor = { actorType: 'user', actorId: admin._id, actorLabel: admin.email, meta };
    if (fromFacultyStage) {
      await auditService.log({ ...actor, action: AUDIT_ACTIONS.ADMIN_OVERRIDE, entityType: 'event', entityId: event._id });
    }
    await auditService.log({ ...actor, action: AUDIT_ACTIONS.APPROVAL_DECIDED, entityType: 'approval', entityId: updated?._id || event._id });
    const eventAction = {
      [EVENT_STATUS.PUBLISHED]: AUDIT_ACTIONS.EVENT_PUBLISHED,
      [EVENT_STATUS.DRAFT]: AUDIT_ACTIONS.EVENT_CHANGES_REQUESTED,
      [EVENT_STATUS.REJECTED]: AUDIT_ACTIONS.EVENT_REJECTED
    }[change.status];
    await auditService.log({ ...actor, action: eventAction, entityType: 'event', entityId: event._id });

    const club = await Club.findById(event.clubId);
    const organisers = await User.find({ _id: { $in: club.organisers } });
    const wording = {
      [EVENT_STATUS.PUBLISHED]: ['Event approved', 'has been approved and published'],
      [EVENT_STATUS.DRAFT]: ['Modifications requested', 'was sent back for changes'],
      [EVENT_STATUS.REJECTED]: ['Event rejected', 'was rejected']
    }[change.status];
    await notificationService.notify(
      organisers.map((u) => u._id),
      {
        type: `event_${decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'changes_requested'}`,
        title: wording[0],
        message: `${event.title} ${wording[1]}.${note ? ` ${note}` : ''}`,
        eventId: event._id
      }
    );
    await emailAll(organisers.map((u) => u.email), {
      subject: `${event.title}: decision received`,
      text: `"${event.title}" ${wording[1]}.${note ? `\nComment: ${note}` : ''}`,
      templateName: 'approval_decided',
      eventId: event._id
    });

    return { eventStatus: change.status };
  },

  /** Cancel a live event: organiser of the club or an admin. Registrations are cancelled without promotion. */
  async cancelEvent(eventId, reason, user, meta = {}) {
    const note = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
    if (!note) fail(ERROR_CODES.VALIDATION_ERROR, 400, 'A reason is required.');
    const { event, isOrganiser } = await loadEventForStaff(eventId, user);
    if (user.role !== ROLES.ADMIN && !isOrganiser) {
      fail(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }
    const cancellable = [EVENT_STATUS.FACULTY_REVIEW, EVENT_STATUS.ADMIN_REVIEW, EVENT_STATUS.PUBLISHED];
    if (!cancellable.includes(event.status)) {
      fail(ERROR_CODES.INVALID_TRANSITION, 409, 'Only events under review or published can be cancelled.');
    }

    const now = clockService.now();
    const moved = await Event.findOneAndUpdate(
      { _id: event._id, status: event.status },
      { $set: { status: EVENT_STATUS.CANCELLED, cancelledAt: now, cancelReason: note, holdsSlotSince: null } },
      { new: true }
    );
    if (!moved) fail(ERROR_CODES.INVALID_TRANSITION, 409, 'The event changed. Try again.');

    await Approval.updateMany(
      { subjectType: 'event', subjectId: event._id, status: APPROVAL_STATUS.PENDING },
      { $set: { status: APPROVAL_STATUS.SUPERSEDED } }
    );

    const active = await Registration.find({
      eventId: event._id,
      status: { $in: [REGISTRATION_STATUS.CONFIRMED, REGISTRATION_STATUS.WAITLISTED] }
    }).lean();
    await Registration.updateMany(
      { _id: { $in: active.map((r) => r._id) } },
      {
        $set: { status: REGISTRATION_STATUS.CANCELLED, cancelledAt: now, cancelReason: REGISTRATION_CANCEL_REASON.EVENT_CANCELLED },
        $unset: { ticket: 1 }
      }
    );

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: user.email,
      action: AUDIT_ACTIONS.EVENT_CANCELLED,
      entityType: 'event',
      entityId: event._id,
      meta: { ...meta, reason: note }
    });

    const students = await User.find({ _id: { $in: active.map((r) => r.studentId) } });
    await notificationService.notify(
      students.map((u) => u._id),
      { type: 'event_cancelled', title: 'Event cancelled', message: `${event.title} was cancelled. ${note}`, eventId: event._id }
    );
    await emailAll(students.map((u) => u.email), {
      subject: `Cancelled: ${event.title}`,
      text: `"${event.title}" has been cancelled.\nReason: ${note}`,
      templateName: 'event_cancelled',
      eventId: event._id
    });

    // The club's own people hear about it too, except the person who cancelled
    const club = await Club.findById(event.clubId);
    const others = (await User.find({ _id: { $in: club?.organisers || [] } })).filter((u) => String(u._id) !== String(user._id));
    await notificationService.notify(
      others.map((u) => u._id),
      { type: 'event_cancelled', title: 'Event cancelled', message: `${event.title} was cancelled by ${user.name}. ${note}`, eventId: event._id }
    );
    const staffEmails = [
      ...others.map((u) => u.email),
      ...(club?.facultyCoordinators || []).map((c) => c.email)
    ].filter((address) => address && address !== String(user.email).toLowerCase());
    await emailAll([...new Set(staffEmails)], {
      subject: `Cancelled: ${event.title}`,
      text: `"${event.title}" was cancelled by ${user.name}.\nReason: ${note}\n${active.length} registration(s) were cancelled and those students have been notified.`,
      templateName: 'event_cancelled_staff',
      eventId: event._id
    });

    return { cancelled: true, registrationsCancelled: active.length };
  }
};
