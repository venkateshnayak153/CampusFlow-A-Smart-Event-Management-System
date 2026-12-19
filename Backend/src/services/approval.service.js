import { Approval } from '../models/Approval.js';
import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import {
  APPROVAL_STAGE,
  APPROVAL_STATUS,
  APPROVAL_DECISION,
  APPROVER_TYPE,
  EVENT_STATUS,
  ROLES,
  AUDIT_ACTIONS
} from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notifierService } from './notifier.service.js';
import { notificationService } from './notification.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const formatIst = (date) =>
  date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

const fail = (code, status, message, details) => {
  throw new AppError(code, status, message, details);
};

async function alreadyDecided(subjectId, round) {
  const decided = await Approval.findOne({
    subjectType: 'event',
    subjectId,
    round,
    decidedAt: { $ne: null }
  });
  fail(ERROR_CODES.ALREADY_DECIDED, 409, 'This proposal has already been decided.', {
    decidedBy: decided?.approverEmail,
    decidedAt: decided?.decidedAt
  });
}

async function emailAll(recipients, { subject, text, templateName, eventId }) {
  for (const to of recipients) {
    try {
      await notifierService.sendEmail({ to, subject, text, templateName, entityType: 'event', entityId: eventId });
    } catch {
      // a mail failure is logged by the notifier and must not undo a saved decision
    }
  }
}

export const approvalService = {
  /**
   * One pending approval per faculty coordinator. Coordinators decide inside CampusFlow while
   * signed in, so the email is only a notice and carries no link that could approve anything.
   * Returns the emails to send, so nothing is sent unless every record was saved.
   */
  async createFacultyApprovals({ event, club, meta = {} }) {
    const emails = [];

    for (const coordinator of club.facultyCoordinators) {
      const approval = await Approval.create({
        subjectType: 'event',
        subjectId: event._id,
        stage: APPROVAL_STAGE.FACULTY_EVENT,
        round: event.approvalRound,
        approverType: APPROVER_TYPE.FACULTY_EMAIL,
        approverEmail: coordinator.email,
        status: APPROVAL_STATUS.PENDING
      });

      await auditService.log({
        actorType: 'system',
        actorLabel: 'system:approvals',
        action: AUDIT_ACTIONS.APPROVAL_CREATED,
        entityType: 'approval',
        entityId: approval._id,
        meta
      });

      emails.push({
        to: coordinator.email,
        subject: `Approval needed: ${event.title}`,
        text: [
          `Hello ${coordinator.name},`,
          '',
          `${club.name} has submitted "${event.title}" for your approval.`,
          `From: ${formatIst(event.start)} IST`,
          `To: ${formatIst(event.end)} IST`,
          `Expected turnout: ${event.expectedTurnout}`,
          'Clash check: passed',
          '',
          `Sign in to CampusFlow with this email address to review and decide: ${env.APP_BASE_URL}/faculty/approvals`
        ].join('\n'),
        templateName: 'approval_request',
        entityType: 'event',
        entityId: event._id
      });
    }

    return emails;
  },

  async sendApprovalEmails(emails) {
    for (const email of emails) {
      await notifierService.sendEmail(email);
    }
  },

  /** A signed-in faculty coordinator decides on an event waiting in faculty review. */
  async decideAsCoordinator({ eventId, user, decision, comment, meta = {} }) {
    if (!Object.values(APPROVAL_DECISION).includes(decision)) {
      fail(ERROR_CODES.VALIDATION_ERROR, 400, 'Decision must be approve, request_changes or reject.');
    }
    const note = typeof comment === 'string' ? comment.trim().slice(0, 1000) : '';
    if (decision !== APPROVAL_DECISION.APPROVE && !note) {
      fail(ERROR_CODES.VALIDATION_ERROR, 400, 'A comment is required for this decision.');
    }

    const event = await Event.findById(eventId);
    if (!event) fail(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    if (event.status !== EVENT_STATUS.FACULTY_REVIEW) {
      await alreadyDecided(event._id, event.approvalRound);
    }

    const approval = await Approval.findOne({
      subjectType: 'event',
      subjectId: event._id,
      stage: APPROVAL_STAGE.FACULTY_EVENT,
      round: event.approvalRound,
      approverEmail: String(user.email).toLowerCase(),
      status: APPROVAL_STATUS.PENDING
    });
    if (!approval) {
      fail(ERROR_CODES.FORBIDDEN, 403, 'You are not a coordinator who can decide on this event.');
    }

    const now = clockService.now();
    const actor = { actorType: 'user', actorId: user._id, actorLabel: user.email, meta };

    let change;
    let approvalStatus;
    if (decision === APPROVAL_DECISION.APPROVE) {
      if (event.start <= now) {
        fail(ERROR_CODES.INVALID_TRANSITION, 409, 'The start time has passed, so this event cannot be approved.');
      }
      approvalStatus = APPROVAL_STATUS.APPROVED;
      change = event.requiresAdminApproval
        ? { status: EVENT_STATUS.ADMIN_REVIEW }
        : {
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
        holdsSlotSince: null, // releases the slot
        lastFeedback: { comment: note, at: now }
      };
    }

    // First decision wins: only one request can move the event out of faculty_review
    const moved = await Event.findOneAndUpdate(
      { _id: event._id, status: EVENT_STATUS.FACULTY_REVIEW, approvalRound: approval.round },
      { $set: change },
      { new: true }
    );
    if (!moved) {
      await alreadyDecided(event._id, approval.round);
    }

    await Approval.updateOne(
      { _id: approval._id },
      {
        $set: {
          status: approvalStatus,
          decision,
          comment: note,
          decidedAt: now,
          decidedVia: 'console',
          decidedIp: meta.ip,
          decidedUserAgent: meta.userAgent,
          approverUserId: user._id
        }
      }
    );
    await Approval.updateMany(
      {
        subjectType: 'event',
        subjectId: event._id,
        round: approval.round,
        status: APPROVAL_STATUS.PENDING
      },
      { $set: { status: APPROVAL_STATUS.SUPERSEDED } }
    );

    await auditService.log({
      ...actor,
      action: AUDIT_ACTIONS.APPROVAL_DECIDED,
      entityType: 'approval',
      entityId: approval._id
    });

    const eventAction = {
      [EVENT_STATUS.PUBLISHED]: AUDIT_ACTIONS.EVENT_PUBLISHED,
      [EVENT_STATUS.DRAFT]: AUDIT_ACTIONS.EVENT_CHANGES_REQUESTED,
      [EVENT_STATUS.REJECTED]: AUDIT_ACTIONS.EVENT_REJECTED
    }[change.status];
    if (eventAction) {
      await auditService.log({ ...actor, action: eventAction, entityType: 'event', entityId: event._id });
    }

    // Emails
    const club = await Club.findById(event.clubId?._id || event.clubId);
    const organisers = await User.find({ _id: { $in: club.organisers } });
    const result = {
      [EVENT_STATUS.PUBLISHED]: 'has been approved and published',
      [EVENT_STATUS.ADMIN_REVIEW]: 'passed faculty review and now needs administrator approval',
      [EVENT_STATUS.DRAFT]: 'was sent back for changes',
      [EVENT_STATUS.REJECTED]: 'was rejected'
    }[change.status];

    await notificationService.notify(
      organisers.map((u) => u._id),
      {
        type: `event_${decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'changes_requested'}`,
        title: { approve: 'Event approved', reject: 'Event rejected', request_changes: 'Modifications requested' }[decision],
        message: `"${event.title}" ${result}.${note ? ` ${note}` : ''}`,
        eventId: event._id
      }
    );
    await emailAll(organisers.map((u) => u.email), {
      subject: `${event.title}: decision received`,
      text: `"${event.title}" ${result}.${note ? `\nComment: ${note}` : ''}`,
      templateName: 'approval_decided',
      eventId: event._id
    });

    const others = club.facultyCoordinators
      .map((c) => c.email)
      .filter((email) => email !== approval.approverEmail);
    await emailAll(others, {
      subject: `${event.title}: already decided`,
      text: `"${event.title}" was already decided by ${approval.approverEmail}. No action is needed.`,
      templateName: 'approval_decided',
      eventId: event._id
    });

    if (change.status === EVENT_STATUS.ADMIN_REVIEW) {
      await Approval.create({
        subjectType: 'event',
        subjectId: event._id,
        stage: APPROVAL_STAGE.ADMIN_EVENT,
        round: approval.round,
        approverType: APPROVER_TYPE.ADMIN_USER,
        status: APPROVAL_STATUS.PENDING
      });
      const admins = await User.find({ role: ROLES.ADMIN, isActive: true });
      await notificationService.notify(admins.map((u) => u._id), {
        type: 'event_reminder',
        title: 'Event awaiting approval',
        message: `"${event.title}" passed faculty review and needs your approval.`,
        eventId: event._id
      });
      await emailAll(admins.map((u) => u.email), {
        subject: `Admin approval needed: ${event.title}`,
        text: `"${event.title}" passed faculty review and needs your approval.`,
        templateName: 'admin_approval_needed',
        eventId: event._id
      });
    }

    return { eventStatus: change.status };
  }
};
