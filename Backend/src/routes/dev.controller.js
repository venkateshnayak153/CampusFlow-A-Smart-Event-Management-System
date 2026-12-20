import { simulationService } from '../services/simulation.service.js';
import { clockService } from '../services/clock.service.js';
import { auditService } from '../services/audit.service.js';
import { scheduledJobs, JOB_NAMES } from '../jobs/scheduler.js';
import { AUDIT_ACTIONS } from '../config/constants.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';
import { sendSuccess } from '../utils/response.js';

// Development and evaluation only (brain.md 9.3). The router is not mounted in production.

const MAX_ADVANCE_MS = 365 * 24 * 3600000;

const bad = (message) => new AppError(ERROR_CODES.VALIDATION_ERROR, 400, message);

function boundedInt(value, name, { min, max, fallback }) {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) throw bad(`${name} must be a whole number from ${min} to ${max}.`);
  return value;
}

const clockState = () => ({ now: clockService.now().toISOString(), simulated: clockService.isSimulated() });

export async function seedData(req, res, next) {
  try {
    const { reset = false, seed, students } = req.body || {};
    if (typeof reset !== 'boolean') throw bad('reset must be true or false.');
    const result = await simulationService.seedCampusData({
      reset,
      ...(seed !== undefined && { seed }),
      ...(students !== undefined && { students })
    });
    return sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}

export function getClock(req, res) {
  return sendSuccess(res, clockState());
}

/** Body: { action: "set", time } | { action: "advance", hours?, minutes?, ms? } | { action: "reset" } */
export async function updateClock(req, res, next) {
  try {
    const { action, time, hours = 0, minutes = 0, ms = 0 } = req.body || {};

    if (action === 'reset') {
      clockService.resetClock();
    } else if (action === 'set') {
      const instant = new Date(time);
      if (!time || Number.isNaN(instant.getTime())) throw bad('time must be a valid ISO 8601 date.');
      clockService.setFixedTime(instant);
    } else if (action === 'advance') {
      if (![hours, minutes, ms].every(Number.isFinite)) throw bad('hours, minutes and ms must be numbers.');
      const total = hours * 3600000 + minutes * 60000 + ms;
      if (total <= 0 || total > MAX_ADVANCE_MS) throw bad('The amount to advance must be positive and at most one year.');
      clockService.advanceTime(total);
    } else {
      throw bad('action must be set, advance or reset.');
    }

    await auditService.log({
      actorType: 'user',
      actorId: req.user._id,
      actorLabel: `User:${req.user._id}`,
      action: AUDIT_ACTIONS.JOB_RUN,
      entityType: 'system',
      entityId: null,
      after: clockState(),
      meta: { requestId: req.id, reason: `dev clock ${action}` }
    });
    return sendSuccess(res, clockState());
  } catch (err) {
    next(err);
  }
}

export async function runJob(req, res, next) {
  try {
    const method = JOB_NAMES[req.params.name];
    if (!method) {
      throw bad(`Unknown job. Use one of: ${Object.keys(JOB_NAMES).join(', ')}.`);
    }
    const result = await scheduledJobs[method]();
    await auditService.log({
      actorType: 'user',
      actorId: req.user._id,
      actorLabel: `User:${req.user._id}`,
      action: AUDIT_ACTIONS.JOB_RUN,
      entityType: 'system',
      entityId: null,
      after: result,
      meta: { requestId: req.id, reason: `dev run-job ${req.params.name}` }
    });
    return sendSuccess(res, { job: req.params.name, ranAt: clockService.now().toISOString(), result });
  } catch (err) {
    next(err);
  }
}

export async function simulateConcurrentRegistrations(req, res, next) {
  try {
    const body = req.body || {};
    if (typeof body.eventId !== 'string' || !/^[0-9a-f]{24}$/i.test(body.eventId)) throw bad('eventId must be a valid event id.');
    for (const flag of ['doubleClick', 'keep']) {
      if (body[flag] !== undefined && typeof body[flag] !== 'boolean') throw bad(`${flag} must be true or false.`);
    }
    const requests = boundedInt(body.requests, 'requests', { min: 1, max: 1000, fallback: 100 });
    const result = await simulationService.simulateConcurrentRegistrations({
      eventId: body.eventId,
      requests,
      concurrency: boundedInt(body.concurrency, 'concurrency', { min: 1, max: 1000, fallback: requests }),
      runs: boundedInt(body.runs, 'runs', { min: 1, max: 50, fallback: 1 }),
      doubleClick: body.doubleClick === true,
      keep: body.keep === true
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}
