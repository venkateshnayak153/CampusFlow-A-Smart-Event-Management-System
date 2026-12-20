import { Event } from '../models/Event.js';
import { Registration } from '../models/Registration.js';
import { env } from '../config/env.js';
import { TUNABLE, REGISTRATION_STATUS, EVENT_STATUS, AUDIT_ACTIONS } from '../config/constants.js';
import { clockService } from './clock.service.js';
import { auditService } from './audit.service.js';
import { notifierService } from './notifier.service.js';
import { notificationService } from './notification.service.js';

const HOUR = 3600000;
const istDateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
  timeStyle: 'short'
});

export const ticketReleaseService = {
  /**
   * Tells students their QR ticket is available (brain.md 8.6, ticketReleaseNotifier).
   * Selects work by state, so a missed run is covered by the next one, and each registration
   * is claimed with a guarded update so two overlapping runs never notify the same student twice.
   * Cron and the dev run-job route both call this.
   */
  async releaseDueTickets() {
    const now = clockService.now();
    const releaseWindowEnd = new Date(now.getTime() + TUNABLE.TICKET_RELEASE_HOURS * HOUR);

    // Published events that start within the release window and have not started yet
    const events = await Event.find({
      status: EVENT_STATUS.PUBLISHED,
      start: { $gt: now, $lte: releaseWindowEnd }
    })
      .select('title start venueId')
      .populate('venueId', 'name');

    let notified = 0;

    for (const event of events) {
      const registrations = await Registration.find({
        eventId: event._id,
        status: REGISTRATION_STATUS.CONFIRMED,
        ticketNotifiedAt: null,
        'ticket.ticketId': { $exists: true, $ne: null }
      }).populate('studentId', 'name email');

      let eventCount = 0;

      for (const registration of registrations) {
        // Claim first. If another run got here first, skip.
        const claimed = await Registration.findOneAndUpdate(
          { _id: registration._id, status: REGISTRATION_STATUS.CONFIRMED, ticketNotifiedAt: null },
          { $set: { ticketNotifiedAt: now } }
        );
        if (!claimed || !registration.studentId) continue;

        const student = registration.studentId;
        const when = istDateTime.format(event.start);
        const where = event.venueId?.name ? ` at ${event.venueId.name}` : '';

        await notificationService.notify([student._id], {
          type: 'ticket_ready',
          title: 'Your ticket is ready',
          message: `Your QR ticket for "${event.title}" is now available. Open QR Tickets to view it.`,
          eventId: event._id
        });

        // A failed email is logged and audited by the notifier. It is not retried, so a bad
        // address cannot make every run try again. The in-app notice and ticket page still work.
        await notifierService.sendEmail({
          to: student.email,
          subject: `Your ticket for ${event.title} is ready`,
          text:
            `Hi ${student.name},\n\n` +
            `Your QR ticket for "${event.title}" (${when} IST${where}) is now available.\n` +
            `Sign in and open QR Tickets to view it: ${env.APP_BASE_URL}/student/tickets\n\n` +
            `Show it at the entrance. It works once.`,
          templateName: 'ticket_ready',
          entityType: 'event',
          entityId: event._id
        });

        eventCount += 1;
      }

      if (eventCount > 0) {
        notified += eventCount;
        await auditService.log({
          actorType: 'system',
          actorLabel: 'system:ticketReleaseNotifier',
          action: AUDIT_ACTIONS.TICKET_RELEASE_NOTIFIED,
          entityType: 'event',
          entityId: event._id,
          after: { notified: eventCount }
        });
      }
    }

    return { events: events.length, notified };
  }
};
