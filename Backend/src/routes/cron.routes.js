// Runs the scheduled jobs over HTTP, for hosts such as Vercel where node-cron cannot run.
import crypto from 'crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { scheduledJobs } from '../jobs/scheduler.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();
const digest = (value) => crypto.createHash('sha256').update(value).digest();

router.get('/run', async (req, res, next) => {
  try {
    const expected = `Bearer ${env.CRON_SECRET}`;
    if (!env.CRON_SECRET || !crypto.timingSafeEqual(digest(req.headers.authorization || ''), digest(expected))) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Not allowed');
    }
    await scheduledJobs.runApprovalEscalation();
    await scheduledJobs.runTicketReleaseNotifier();
    await scheduledJobs.runEventCompletion();
    return sendSuccess(res, { ran: true });
  } catch (err) {
    next(err);
  }
});

export default router;
