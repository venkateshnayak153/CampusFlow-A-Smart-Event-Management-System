import crypto from 'crypto';
import { Approval } from '../models/Approval.js';
import { env } from '../config/env.js';
import {
  APPROVAL_STAGE,
  APPROVAL_STATUS,
  APPROVER_TYPE,
  AUDIT_ACTIONS,
  TUNABLE
} from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notifierService } from './notifier.service.js';

/** Only this hash is stored. The raw token exists only in the email. */
function hashToken(token) {
  return crypto.createHash('sha256').update(token + env.APPROVAL_TOKEN_PEPPER).digest('hex');
}

const formatIst = (date) =>
  date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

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

  // Coordinator link and OTP flow (brain.md Section 8.3) - next step
  async validateLinkToken(token) {
    return null;
  },

  async requestOtp(token) {
    return null;
  },

  async submitDecision({ token, otp, decision, comment, ip, userAgent }) {
    return null;
  }
};