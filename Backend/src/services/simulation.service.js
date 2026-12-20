import crypto from 'crypto';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { Registration } from '../models/Registration.js';
import { Notification } from '../models/Notification.js';
import { EVENT_STATUS, REGISTRATION_STATUS, ROLES } from '../config/constants.js';
import { registrationService } from './registration.service.js';
import { notifierService } from './notifier.service.js';
import { clockService } from './clock.service.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const invalid = (message) => {
  throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, message);
};

function intInRange(value, name, min, max, fallback) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) invalid(`${name} must be a whole number from ${min} to ${max}.`);
  return value;
}

/** Runs `worker` over `items` with at most `limit` in flight at once. */
async function runPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        results[index] = await worker(items[index], index);
      }
    })
  );
  return results;
}

/**
 * One simulation run on a temporary copy of the source event, so real events, seats and
 * registrations are never touched. The copy, the fake students and their registrations
 * are removed afterwards.
 */
async function runOnce({ source, requests, concurrency, seatLimit, doubleClick }) {
  const tag = crypto.randomBytes(3).toString('hex');
  const { department, year } = source.audience[0];
  const startedAt = Date.now();

  const copy = source.toObject();
  for (const key of ['_id', '__v', 'createdAt', 'updatedAt']) delete copy[key];
  const temp = await Event.create({
    ...copy,
    title: `[SIMULATION] ${source.title}`.slice(0, 120),
    status: EVENT_STATUS.PUBLISHED,
    seatLimit,
    seatsLeft: seatLimit,
    publishedAt: clockService.now(),
    registrationOpensAt: null,
    registrationClosesAt: null,
    holdsSlotSince: null
  });

  let students = [];
  try {
    students = await User.insertMany(
      Array.from({ length: requests }, (_, i) => ({
        name: `Sim Student ${i + 1}`,
        email: `sim-${tag}-${i}@sim.invalid`, // reserved TLD: can never be a real address
        passwordHash: '!simulation-account-cannot-sign-in',
        role: ROLES.STUDENT,
        usn: `SIM${tag}${i}`,
        department,
        year
      }))
    );

    const outcomes = await runPool(students, concurrency, async (student) => {
      const user = { _id: student._id, role: student.role, department, year, email: student.email };
      const attempt = () =>
        registrationService
          .registerForEvent(temp._id, user)
          .then((r) => ({ outcome: r.outcome }))
          .catch((err) => ({ error: err.code || err.message }));
      // A double click is two identical requests at the same moment
      return doubleClick ? Promise.all([attempt(), attempt()]) : [await attempt()];
    });

    const flat = outcomes.flat();
    const errors = {};
    for (const r of flat) if (r.error) errors[r.error] = (errors[r.error] || 0) + 1;
    const duplicateRejections = errors[ERROR_CODES.ALREADY_REGISTERED] || 0;
    const unexpectedErrors = Object.entries(errors)
      .filter(([code]) => code !== ERROR_CODES.ALREADY_REGISTERED)
      .reduce((sum, [, n]) => sum + n, 0);

    const grouped = await Registration.aggregate([
      { $match: { eventId: temp._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    const count = (status) => grouped.find((g) => g._id === status)?.count || 0;
    const confirmed = count(REGISTRATION_STATUS.CONFIRMED);
    const waitlisted = count(REGISTRATION_STATUS.WAITLISTED);

    const doubled = await Registration.aggregate([
      { $match: { eventId: temp._id, status: { $in: [REGISTRATION_STATUS.CONFIRMED, REGISTRATION_STATUS.WAITLISTED] } } },
      { $group: { _id: '$studentId', n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
      { $count: 'students' }
    ]);
    const duplicateRegistrations = doubled[0]?.students || 0;

    const finalEvent = await Event.findById(temp._id).select('seatsLeft');
    const seatsLeft = finalEvent.seatsLeft;
    const overbooked = Math.max(0, confirmed - seatLimit);
    const expectedConfirmed = Math.min(requests, seatLimit);
    const seatsConsistent = seatsLeft >= 0 && seatsLeft === seatLimit - confirmed;

    return {
      requests,
      concurrency,
      seatLimit,
      doubleClick,
      confirmed,
      waitlisted,
      seatsLeft,
      overbooked,
      duplicateRegistrations,
      duplicateRejections,
      unexpectedErrors,
      errors,
      durationMs: Date.now() - startedAt,
      passed:
        overbooked === 0 &&
        seatsConsistent &&
        duplicateRegistrations === 0 &&
        unexpectedErrors === 0 &&
        confirmed === expectedConfirmed &&
        confirmed + waitlisted === requests
    };
  } finally {
    // Always remove everything the run created, even when it failed part-way
    const ids = students.map((s) => s._id);
    try {
      await Registration.deleteMany({ eventId: temp._id });
      if (ids.length) {
        await Notification.deleteMany({ userId: { $in: ids } });
        await User.deleteMany({ _id: { $in: ids } });
      }
      await Event.deleteOne({ _id: temp._id });
    } catch (err) {
      logger.error({ err, simulationEventId: temp._id }, 'Simulation cleanup failed; remove the [SIMULATION] event by hand');
    }
  }
}

export const simulationService = {
  /**
   * Many students registering at once (brain.md 9.3 and 14.3). Reports how many were confirmed
   * and waitlisted, and whether any seat was oversold (overbooked must be 0).
   * Runs on a temporary copy of the event, so nothing real is changed.
   * Registration seats are handed out one request at a time inside this server process,
   * so this checks the guarantee end to end rather than the database guard on its own.
   */
  async simulateConcurrentRegistrations({ eventId, requests = 100, concurrency = 20, seatLimit, doubleClick = false, runs = 1 } = {}) {
    if (!eventId || !mongoose.isValidObjectId(eventId)) invalid('eventId must be a valid event id.');
    const total = intInRange(requests, 'requests', 1, 500, 100);
    const parallel = intInRange(concurrency, 'concurrency', 1, 100, 20);
    const repeats = intInRange(runs, 'runs', 1, 20, 1);

    const source = await Event.findById(eventId);
    if (!source) throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    if (!source.audience?.length) invalid('The event needs at least one audience group.');
    if (source.start <= clockService.now()) invalid('Pick an event that has not started yet, so registration can be open.');
    const seats = intInRange(seatLimit, 'seatLimit', 1, 500, source.seatLimit);

    notifierService.muted = true;
    try {
      const results = [];
      for (let i = 0; i < repeats; i += 1) {
        results.push(await runOnce({ source, requests: total, concurrency: parallel, seatLimit: seats, doubleClick: Boolean(doubleClick) }));
      }
      return {
        sourceEventId: source._id,
        runs: repeats,
        passed: results.every((r) => r.passed),
        totalOverbooked: results.reduce((sum, r) => sum + r.overbooked, 0),
        results
      };
    } finally {
      notifierService.muted = false;
    }
  },

  /**
   * Seed simulated campus data per Section 15
   */
  async seedCampusData({ reset = false } = {}) {
    logger.info('Simulating campus data generation...');
    // Implemented in Milestone 6
    return { success: true, message: 'Campus simulation seeded' };
  }
};
