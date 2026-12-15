import { registrationService } from '../services/registration.service.js';
import { sendSuccess } from '../utils/response.js';

const metaOf = (req) => ({
  requestId: req.id,
  ip: req.ip,
  userAgent: req.headers['user-agent']
});

export async function registerForEvent(req, res, next) {
  try {
    const result = await registrationService.registerForEvent(req.params.id, req.user, metaOf(req));
    return sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}

export async function cancelRegistration(req, res, next) {
  try {
    const result = await registrationService.cancelRegistration(req.params.id, req.user, metaOf(req));
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function listMyRegistrations(req, res, next) {
  try {
    const registrations = await registrationService.listMine(req.user._id);
    return sendSuccess(res, registrations);
  } catch (err) {
    next(err);
  }
}

export async function listEventRegistrations(req, res, next) {
  try {
    const result = await registrationService.listForEvent(req.params.id, req.user, req.query);
    return sendSuccess(res, result.items, 200, result.meta);
  } catch (err) {
    next(err);
  }
}
