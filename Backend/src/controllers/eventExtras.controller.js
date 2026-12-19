import multer from 'multer';
import { approvalService } from '../services/approval.service.js';
import { eventAdminService } from '../services/eventAdmin.service.js';
import { posterService } from '../services/poster.service.js';
import { notificationService } from '../services/notification.service.js';
import { sendSuccess } from '../utils/response.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const metaOf = (req) => ({ requestId: req.id, ip: req.ip, userAgent: req.headers['user-agent'] });
const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (err) {
    next(err);
  }
};

export const eventApprovals = wrap(async (req, res) =>
  sendSuccess(res, await eventAdminService.listApprovals(req.params.id, req.user)));

export const cancelEvent = wrap(async (req, res) =>
  sendSuccess(res, await eventAdminService.cancelEvent(req.params.id, req.body?.reason, req.user, metaOf(req))));

export const facultyApprovals = wrap(async (req, res) =>
  sendSuccess(res, await eventAdminService.facultyApprovals(req.user, req.query.status)));

export const adminQueue = wrap(async (req, res) =>
  sendSuccess(res, await eventAdminService.adminQueue(req.query)));

export const adminDecision = (decision) => wrap(async (req, res) =>
  sendSuccess(res, await eventAdminService.adminDecide(req.params.id, decision, req.body?.comment, req.user, metaOf(req))));

export const facultyDecision = (decision) => wrap(async (req, res) =>
  sendSuccess(res, await approvalService.decideAsCoordinator({
    eventId: req.params.id, user: req.user, decision, comment: req.body?.comment, meta: metaOf(req)
  })));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('poster');

export const uploadPoster = (req, res, next) => {
  upload(req, res, async (err) => {
    if (err) {
      return next(
        err.code === 'LIMIT_FILE_SIZE'
          ? new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Posters can be at most 2 MB.')
          : new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'The upload could not be read.')
      );
    }
    try {
      const event = await posterService.save(req.params.id, req.file, req.user, metaOf(req));
      return sendSuccess(res, event);
    } catch (e) {
      return next(e);
    }
  });
};

export const listNotifications = wrap(async (req, res) =>
  sendSuccess(res, await notificationService.listMine(req.user._id)));
export const readNotification = wrap(async (req, res) =>
  sendSuccess(res, await notificationService.markRead(req.params.id, req.user._id)));
export const readAllNotifications = wrap(async (req, res) =>
  sendSuccess(res, await notificationService.markAllRead(req.user._id)));
