import crypto from 'crypto';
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
  AUDIT_ACTIONS,
  TUNABLE
} from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notifierService } from './notifier.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

/** Only hashes are stored. The raw token and code exist only in the emails. */
function hashToken(token) {
  return crypto.createHash('sha256').update(token + env.APPROVAL_TOKEN_PEPPER).digest('hex');
}

function hashOtp(approvalId, otp) {
  return hashToken(`${approvalId}:${otp}`);
}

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

/** Loads the approval behind a link and checks that it can still be acted on. */
async function findOpenApproval(token) {
  const approval = await Approval.findOne({ tokenHash: hashToken(String(token)) });
  if (!approval || approval.stage !== APPROVAL_STAGE.FACULTY_EVENT) {
    fail(ERROR_CODES.TOKEN_INVALID, 404, 'This approval link is not valid.');
  }
  if (approval.status !== APPROVAL_STATUS.PENDING) {
    await alreadyDecided(approval.subjectId, approval.round);
  }
  if (approval.tokenExpiresAt <= clockService.now()) {
    fail(ERROR_CODES.TOKEN_EXPIRED, 410, 'This approval link has expired.');
  }

  const event = await Event.findById(approval.subjectId)
    .populate('clubId', 'name department')
    .populate('venueId', 'name building capacity');
  if (!event) {
    fail(ERROR_CODES.TOKEN_INVALID, 404, 'This approval link is not valid.');
  }
  if (event.status !== EVENT_STATUS.FACULTY_REVIEW || event.approvalRound !== approval.round) {
    await alreadyDecided(approval.subjectId, approval.round);
  }

  return { approval, event };
}

async function emailAll(recipients, { subject, text, templateName, eventId }) {
  for (const to of recipients) {
    await notifierService.sendEmail({ to, subject, text, templateName, entityType: 'event', entityId: eventId });
  }
}

export const approvalService = {
  hashToken,

  /**
   * Create one pending approval per faculty coordinator (brain.md Section 8.3).
   * Returns the emails to send, so nothing is sent unless every record was saved.
   */
  async createFacultyApprovals({ event, club, meta = {} }) {
    const expiresAt = new Date(clockService.now().getTime() + TUNABLE.APPROVAL_LINK_TTL_HOURS * 3600000);
    const emails = [];

    for (const coordinator of club.facultyCoordinators) {
      const token = crypto.randomBytes(32).toString('base64url');

      const approval = await Approval.create({
        subjectType: 'event',
        subjectId: event._id,
        stage: APPROVAL_STAGE.FACULTY_EVENT,
        round: event.approvalRound,
        approverType: APPROVER_TYPE.FACULTY_EMAIL,
        approverEmail: coordinator.email,
        tokenHash: hashToken(token),
        tokenExpiresAt: expiresAt,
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
          `Review it here: ${env.APP_BASE_URL}/approve/${token}`,
          `This link expires in ${TUNABLE.APPROVAL_LINK_TTL_HOURS} hours.`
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

  /** Read only, so email scanners that open links change nothing. */
  async validateLinkToken(token) {
    const { event } = await findOpenApproval(token);
    return { event };
  },

  async requestOtp(token, meta = {}) {
    const { approval, event } = await findOpenApproval(token);
    if (approval.otpAttempts >= TUNABLE.OTP_MAX_ATTEMPTS) {
      fail(ERROR_CODES.OTP_LOCKED, 423, 'This link is locked after too many wrong codes.');
    }

    const now = clockService.now();
    const otp = crypto.randomInt(0, 1000000).toString().padStart(6, '0');

    // The cooldown is part of the filter, so two quick clicks send only one code
    const updated = await Approval.findOneAndUpdate(
      {
        _id: approval._id,
        status: APPROVAL_STATUS.PENDING,
        $or: [
          { otpSentAt: null },
          { otpSentAt: { $lte: new Date(now.getTime() - TUNABLE.OTP_RESEND_COOLDOWN_SECONDS * 1000) } }
        ]
      },
      {
        $set: {
          otpHash: hashOtp(approval._id, otp),
          otpExpiresAt: new Date(now.getTime() + TUNABLE.OTP_TTL_MINUTES * 60000),
          otpSentAt: now,
          otpAttempts: 0
        }
      },
      { new: true }
    );
    if (!updated) {
      fail(ERROR_CODES.OTP_COOLDOWN, 429, 'Please wait a minute before asking for another code.');
    }

    await auditService.log({
      actorType: 'coordinator_link',
      actorLabel: approval.approverEmail,
      action: AUDIT_ACTIONS.APPROVAL_OTP_SENT,
      entityType: 'approval',
      entityId: approval._id,
      meta
    });

    await emailAll([approval.approverEmail], {
      subject: `Your approval code for ${event.title}`,
      text: `Your one-time code is ${otp}. It expires in ${TUNABLE.OTP_TTL_MINUTES} minutes.`,
      templateName: 'approval_otp',
      eventId: event._id
    });

    return { sent: true };
  },

  async submitDecision({ token, otp, decision, comment, meta = {} }) {
    if (!Object.values(APPROVAL_DECISION).includes(decision)) {
      fail(ERROR_CODES.VALIDATION_ERROR, 400, 'Decision must be approve, request_changes or reject.');
    }
    const note = typeof comment === 'string' ? comment.trim().slice(0, 1000) : '';
    if (decision !== APPROVAL_DECISION.APPROVE && !note) {
      fail(ERROR_CODES.VALIDATION_ERROR, 400, 'A comment is required for this decision.');
    }

    const { approval, event } = await findOpenApproval(token);
    const now = clockService.now();

    if (typeof otp !== 'string' || !otp || !approval.otpHash || approval.otpExpiresAt <= now) {
      fail(ERROR_CODES.OTP_REQUIRED, 401, 'Ask for a new code and enter it.');
    }

    // Count the attempt before comparing, so parallel guesses cannot exceed the limit
    const attempt = await Approval.findOneAndUpdate(
      {
        _id: approval._id,
        status: APPROVAL_STATUS.PENDING,
        otpAttempts: { $lt: TUNABLE.OTP_MAX_ATTEMPTS }
      },
      { $inc: { otpAttempts: 1 } },
      { new: true }
    );
    if (!attempt) {
      fail(ERROR_CODES.OTP_LOCKED, 423, 'This link is locked after too many wrong codes.');
    }

    const actor = { actorType: 'coordinator_link', actorLabel: approval.approverEmail, meta };
    const matches = crypto.timingSafeEqual(
      Buffer.from(hashOtp(approval._id, otp)),
      Buffer.from(attempt.otpHash)
    );
    if (!matches) {
      await auditService.log({
        ...actor,
        action: AUDIT_ACTIONS.APPROVAL_OTP_FAILED,
        entityType: 'approval',
        entityId: approval._id
      });
      const attemptsLeft = TUNABLE.OTP_MAX_ATTEMPTS - attempt.otpAttempts;
      if (attemptsLeft <= 0) {
        fail(ERROR_CODES.OTP_LOCKED, 423, 'This link is locked after too many wrong codes.');
      }
      fail(ERROR_CODES.OTP_INVALID, 401, 'That code is not correct.', { attemptsLeft });
    }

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
          decidedVia: 'email_link',
          decidedIp: meta.ip,
          decidedUserAgent: meta.userAgent
        },
        $unset: { otpHash: 1, otpExpiresAt: 1 }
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