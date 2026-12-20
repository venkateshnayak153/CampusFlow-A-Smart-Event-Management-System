import { clockService } from '../services/clock.service.js';
import { simulationService } from '../services/simulation.service.js';
import { scheduledJobs } from '../jobs/scheduler.js';
import { sendSuccess } from '../utils/response.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const clockState = () => ({ now: clockService.now(), simulated: clockService.isSimulated() });
const invalid = (message) => new AppError(ERROR_CODES.VALIDATION_ERROR, 400, message);

// Public job names mapped to the functions the scheduler also calls
const JOBS = {
  approvalEscalation: 'runApprovalEscalation',
  ticketReleaseNotifier: 'runTicketReleaseNotifier',
  eventCompletion: 'runEventCompletion'
};

export async function getClock(req, res, next) {
  try {
    return sendSuccess(res, clockState());
  } catch (err) {
    next(err);
  }
}

/** Body: { action: "set", time } | { action: "advance", minutes | hours | days } | { action: "reset" } */
export async function updateClock(req, res, next) {
  try {
    const { action, time, minutes, hours, days } = req.body || {};
    if (action === 'set') {
      const instant = new Date(time);
      if (!time || Number.isNaN(instant.getTime())) throw invalid('time must be a valid ISO date.');
      clockService.setFixedTime(instant);
    } else if (action === 'advance') {
      const ms = ((minutes || 0) * 60 + (hours || 0) * 3600 + (days || 0) * 86400) * 1000;
      if (!Number.isFinite(ms) || ms <= 0) throw invalid('Give a positive number of minutes, hours or days.');
      clockService.advanceTime(ms);
    } else if (action === 'reset') {
      clockService.resetClock();
    } else {
      throw invalid('action must be set, advance or reset.');
    }
    return sendSuccess(res, clockState());
  } catch (err) {
    next(err);
  }
}

export async function runJob(req, res, next) {
  try {
    const fn = JOBS[req.params.name];
    if (!fn) throw invalid(`Unknown job. Use one of: ${Object.keys(JOBS).join(', ')}.`);
    const result = await scheduledJobs[fn]();
    return sendSuccess(res, { job: req.params.name, result });
  } catch (err) {
    next(err);
  }
}

export async function simulateConcurrentRegistrations(req, res, next) {
  try {
    return sendSuccess(res, await simulationService.simulateConcurrentRegistrations(req.body || {}));
  } catch (err) {
    next(err);
  }
}
