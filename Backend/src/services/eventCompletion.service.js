import { Event } from '../models/Event.js';
import { EVENT_STATUS } from '../config/constants.js';
import { clockService } from './clock.service.js';

export const eventCompletionService = {
  /** Marks published events whose end time has passed as completed. Safe to re-run. */
  async completeFinishedEvents() {
    const now = clockService.now();
    const result = await Event.updateMany(
      { status: EVENT_STATUS.PUBLISHED, end: { $lt: now } },
      { $set: { status: EVENT_STATUS.COMPLETED, completedAt: now } }
    );
    return { completed: result.modifiedCount };
  }
};
