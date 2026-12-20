import { Approval } from '../models/Approval.js';
import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { APPROVAL_STAGE, APPROVAL_STATUS, EVENT_STATUS, ROLES, TUNABLE, AUDIT_ACTIONS } from '../config/constants.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notifierService } from './notifier.service.js';
import { notificationService } from './notification.service.js';

const HOUR = 3600000;
const SYSTEM = { actorType: 'system', actorLabel: 'system:approvalEscalation' };

async function emailAll(recipients, { subject, text, templateName, eventId }) {
  for (const to of recipients) {
    try {
      await notifierService.sendEmail({ to, subject, text, templateName, entityType: 'event', entityId: eventId });
    } catch {
      // delivery failures are logged by the notifier; they must not stop the job
    }
  }
}

export const approvalEscalationService = {
  /**
   * Hourly job (brain.md 8.3, Escalation). For every pending faculty approval that has waited
   * ESCALATION_HOURS since its last reminder (or since creation):
   *   - reminderCount < MAX_REMINDERS: remind the coordinator, tell the admins it is overdue.
   *   - otherwise: expire it. When no faculty approval is left pending for the event, the admins
   *     (who can then decide directly) and the organisers are told.
   * Coordinators decide inside the app, so reminders carry no new link, only a pointer to sign in.
   * Selects work by state and claims each approval with a guarded update, so a missed run is
   * covered by the next one and two overlapping runs never send the same reminder twice.
   */
  async runEscalation() {
    const now = clockService.now();
    const dueBefore = new Date(now.getTime() - TUNABLE.ESCALATION_HOURS * HOUR);

    const due = await Approval.find({
      subjectType: 'event',
      stage: APPROVAL_STAGE.FACULTY_EVENT,
      status: APPROVAL_STATUS.PENDING,
      $or: [{ escalatedAt: { $lte: dueBefore } }, { escalatedAt: null, createdAt: { $lte: dueBefore } }]
    });
    if (due.length === 0) return { due: 0, reminded: 0, expired: 0, skipped: 0 };

    const events = await Event.find({ _id: { $in: [...new Set(due.map((a) => String(a.subjectId)))] } }).select(
      'title start status approvalRound clubId'
    );
    const eventById = new Map(events.map((e) => [String(e._id), e]));
    const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id email');

    let reminded = 0;
    let expired = 0;
    let skipped = 0;
    const overdueEvents = new Map(); // reminded this run: tell the admins once per event
    const fullyExpiredEvents = new Map();

    for (const approval of due) {
      const event = eventById.get(String(approval.subjectId));
      // Only approvals that still matter: the event must still be waiting on this round
      if (!event || event.status !== EVENT_STATUS.FACULTY_REVIEW || event.approvalRound !== approval.round) {
        skipped += 1;
        continue;
      }

      const startPassed = event.start <= now;

      if (approval.reminderCount < TUNABLE.MAX_REMINDERS && !startPassed) {
        // Claim with the values we read, so only one run can act on this reminder
        const claimed = await Approval.findOneAndUpdate(
          {
            _id: approval._id,
            status: APPROVAL_STATUS.PENDING,
            reminderCount: approval.reminderCount,
            escalatedAt: approval.escalatedAt ?? null
          },
          { $set: { escalatedAt: now }, $inc: { reminderCount: 1 } },
          { new: true }
        );
        if (!claimed) continue;

        reminded += 1;
        overdueEvents.set(String(event._id), event);

        await auditService.log({
          ...SYSTEM,
          action: AUDIT_ACTIONS.APPROVAL_ESCALATED,
          entityType: 'approval',
          entityId: approval._id,
          after: { reminderCount: claimed.reminderCount }
        });

        const message = `"${event.title}" is still waiting for your decision (reminder ${claimed.reminderCount} of ${TUNABLE.MAX_REMINDERS}). Sign in to review it.`;
        const coordinator = await User.findOne({ email: approval.approverEmail }).select('_id');
        if (coordinator) {
          await notificationService.notify([coordinator._id], {
            type: 'event_reminder',
            title: 'Approval overdue',
            message,
            eventId: event._id
          });
        }
        await emailAll([approval.approverEmail], {
          subject: `Reminder: decision needed for ${event.title}`,
          text: `${message}\n${env.APP_BASE_URL}/faculty/proposals/${event._id}`,
          templateName: 'approval_reminder',
          eventId: event._id
        });
        continue;
      }

      // Out of reminders (or the event start has passed): expire and hand over to the admins
      const expiredNow = await Approval.findOneAndUpdate(
        { _id: approval._id, status: APPROVAL_STATUS.PENDING, reminderCount: approval.reminderCount },
        { $set: { status: APPROVAL_STATUS.EXPIRED } },
        { new: true }
      );
      if (!expiredNow) continue;

      expired += 1;
      await auditService.log({
        ...SYSTEM,
        action: AUDIT_ACTIONS.APPROVAL_EXPIRED,
        entityType: 'approval',
        entityId: approval._id,
        after: { reminderCount: expiredNow.reminderCount }
      });

      const stillPending = await Approval.countDocuments({
        subjectType: 'event',
        subjectId: event._id,
        stage: APPROVAL_STAGE.FACULTY_EVENT,
        round: approval.round,
        status: APPROVAL_STATUS.PENDING
      });
      if (stillPending === 0) fullyExpiredEvents.set(String(event._id), event);
    }

    // Admin notice for events that were reminded this run
    for (const event of overdueEvents.values()) {
      if (fullyExpiredEvents.has(String(event._id))) continue; // the expiry notice below covers it
      const message = `Faculty approval for "${event.title}" is overdue. Coordinators have been reminded.`;
      await notificationService.notify(admins.map((u) => u._id), {
        type: 'event_reminder',
        title: 'Approval overdue',
        message,
        eventId: event._id
      });
      await emailAll(admins.map((u) => u.email), {
        subject: `Approval overdue: ${event.title}`,
        text: message,
        templateName: 'approval_overdue_admin',
        eventId: event._id
      });
    }

    // Expiry: the admins can now decide directly, and the organisers should know why it is slow
    for (const event of fullyExpiredEvents.values()) {
      const club = await Club.findById(event.clubId).select('organisers');
      const organisers = await User.find({ _id: { $in: club?.organisers || [] } }).select('_id email');

      const adminMessage = `Faculty approval for "${event.title}" expired with no decision. Open it to approve, request changes or reject.`;
      await notificationService.notify(admins.map((u) => u._id), {
        type: 'event_reminder',
        title: 'Faculty approval expired',
        message: adminMessage,
        eventId: event._id
      });
      await emailAll(admins.map((u) => u.email), {
        subject: `Admin decision needed: ${event.title}`,
        text: `${adminMessage}\n${env.APP_BASE_URL}/admin/events/${event._id}`,
        templateName: 'approval_overdue_admin',
        eventId: event._id
      });

      const organiserMessage = `No faculty coordinator decided on "${event.title}" in time, so it has been passed to the administrators.`;
      await notificationService.notify(organisers.map((u) => u._id), {
        type: 'event_reminder',
        title: 'Approval passed to administrators',
        message: organiserMessage,
        eventId: event._id
      });
      await emailAll(organisers.map((u) => u.email), {
        subject: `${event.title}: passed to administrators`,
        text: organiserMessage,
        templateName: 'approval_overdue_admin',
        eventId: event._id
      });
    }

    return { due: due.length, reminded, expired, skipped };
  }
};
