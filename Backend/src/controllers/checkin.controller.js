import { checkinService } from '../services/checkin.service.js';
import { ticketService } from '../services/ticket.service.js';
import { sendSuccess } from '../utils/response.js';

const metaOf = (req) => ({
  requestId: req.id,
  ip: req.ip,
  userAgent: req.headers['user-agent']
});

export async function getTicket(req, res, next) {
  try {
    const ticket = await ticketService.getTicket(req.params.id, req.user, metaOf(req));
    return sendSuccess(res, ticket);
  } catch (err) {
    next(err);
  }
}

export async function scanTicket(req, res, next) {
  try {
    const { eventId, qrText } = req.body || {};
    const result = await checkinService.scanTicket({ eventId, qrText, user: req.user, meta: metaOf(req) });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function listScans(req, res, next) {
  try {
    const result = await checkinService.listScans(req.params.id, req.user, req.query);
    return sendSuccess(res, result.items, 200, result.meta);
  } catch (err) {
    next(err);
  }
}

export async function getAttendance(req, res, next) {
  try {
    const { summary, csv } = await checkinService.getAttendance(req.params.id, req.user);
    if (req.query.format === 'csv') {
      res.attachment(`attendance-${req.params.id}.csv`);
      return res.send(csv);
    }
    return sendSuccess(res, summary);
  } catch (err) {
    next(err);
  }
}
