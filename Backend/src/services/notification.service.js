import { clockService } from './clock.service.js';
import { Notification } from '../models/Notification.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';
import { logger } from '../utils/logger.js';

export const notificationService = {
  /** In-app notices. A failure here must never break the action that triggered it. */
  async notify(userIds, { type, title, message = '', eventId = null }) {
    try {
      const ids = [...new Set((userIds || []).map(String))];
      if (!ids.length) return;
      await Notification.insertMany(ids.map((userId) => ({ userId, type, title, message, eventId })));
    } catch (err) {
      logger.error({ err, type }, 'Failed to create notifications');
    }
  },

  async listMine(userId) {
    const rows = await Notification.find({ userId }).sort({ createdAt: -1 }).limit(50).lean();
    return rows.map((n) => ({ ...n, id: n._id, read: Boolean(n.readAt) }));
  },

  async markRead(id, userId) {
    const res = await Notification.updateOne({ _id: id, userId, readAt: null }, { $set: { readAt: clockService.now() } });
    if (!res.matchedCount && !(await Notification.exists({ _id: id, userId }))) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Notification not found');
    }
    return {};
  },

  async markAllRead(userId) {
    await Notification.updateMany({ userId, readAt: null }, { $set: { readAt: clockService.now() } });
    return {};
  }
};
