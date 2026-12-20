import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Event } from '../models/Event.js';
import { EVENT_STATUS } from '../config/constants.js';
import { clockService } from '../services/clock.service.js';
import { approvalEscalationService } from '../services/approvalEscalation.service.js';
import { ticketReleaseService } from '../services/ticketRelease.service.js';

export const scheduledJobs = {
  async runApprovalEscalation() {
    const startedAt = Date.now();
    const result = await approvalEscalationService.runEscalation();
    logger.info({ ...result, ms: Date.now() - startedAt }, '[CRON] approvalEscalation finished');
    return result;
  },

  async runTicketReleaseNotifier() {
    const startedAt = Date.now();
    const result = await ticketReleaseService.releaseDueTickets();
    logger.info({ ...result, ms: Date.now() - startedAt }, '[CRON] ticketReleaseNotifier finished');
    return result;
  },

  async runEventCompletion() {
    // Selects by state, so a missed run is covered by the next one
    const now = clockService.now();
    const result = await Event.updateMany(
      { status: EVENT_STATUS.PUBLISHED, end: { $lt: now } },
      { $set: { status: EVENT_STATUS.COMPLETED, completedAt: now } }
    );
    logger.info({ completed: result.modifiedCount }, '[CRON] eventCompletion finished');
    return { completed: result.modifiedCount };
  }
};

export function initScheduler() {
  if (!env.ENABLE_CRON) {
    logger.info('Scheduler disabled by configuration (ENABLE_CRON=false)');
    return;
  }

  // 1. Approval escalation - hourly
  cron.schedule('0 * * * *', () => {
    scheduledJobs.runApprovalEscalation().catch((err) => {
      logger.error({ err }, '[CRON] approvalEscalation failed');
    });
  });

  // 2. Ticket release notifier - every 15 minutes
  cron.schedule('*/15 * * * *', () => {
    scheduledJobs.runTicketReleaseNotifier().catch((err) => {
      logger.error({ err }, '[CRON] ticketReleaseNotifier failed');
    });
  });

  // 3. Event completion - every 15 minutes
  cron.schedule('*/15 * * * *', () => {
    scheduledJobs.runEventCompletion().catch((err) => {
      logger.error({ err }, '[CRON] eventCompletion failed');
    });
  });

  logger.info('Node-cron jobs successfully scheduled');
}
