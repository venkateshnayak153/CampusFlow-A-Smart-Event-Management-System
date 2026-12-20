import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ticketReleaseService } from '../services/ticketRelease.service.js';
import { approvalEscalationService } from '../services/approvalEscalation.service.js';
import { eventCompletionService } from '../services/eventCompletion.service.js';

/** Time a job and log its result. Wall-clock time is fine here: it measures duration, not business time. */
async function timed(name, fn) {
  const startedAt = performance.now();
  const result = await fn();
  logger.info({ ...result, ms: Math.round(performance.now() - startedAt) }, `[CRON] ${name} finished`);
  return result;
}

export const scheduledJobs = {
  runApprovalEscalation: () => timed('approvalEscalation', () => approvalEscalationService.runEscalation()),
  runTicketReleaseNotifier: () => timed('ticketReleaseNotifier', () => ticketReleaseService.releaseDueTickets()),
  runEventCompletion: () => timed('eventCompletion', () => eventCompletionService.completeFinishedEvents())
};

/** Names accepted by the dev run-job route (brain.md 9.3). */
export const JOB_NAMES = {
  approvalEscalation: 'runApprovalEscalation',
  ticketReleaseNotifier: 'runTicketReleaseNotifier',
  eventCompletion: 'runEventCompletion'
};

export function initScheduler() {
  if (!env.ENABLE_CRON) {
    logger.info('Scheduler disabled by configuration (ENABLE_CRON=false)');
    return;
  }

  const schedule = (expression, jobKey) =>
    cron.schedule(expression, () => {
      scheduledJobs[jobKey]().catch((err) => {
        logger.error({ err }, `[CRON] ${jobKey} failed`);
      });
    });

  schedule('0 * * * *', 'runApprovalEscalation'); // hourly
  schedule('*/15 * * * *', 'runTicketReleaseNotifier'); // every 15 minutes
  schedule('*/15 * * * *', 'runEventCompletion'); // every 15 minutes

  logger.info('Node-cron jobs successfully scheduled');
}
