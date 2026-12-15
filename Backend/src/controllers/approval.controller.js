import { approvalService } from '../services/approval.service.js';
import { sendSuccess } from '../utils/response.js';

const metaOf = (req) => ({
  requestId: req.id,
  ip: req.ip,
  userAgent: req.headers['user-agent']
});

export async function getApprovalLink(req, res, next) {
  try {
    const result = await approvalService.validateLinkToken(req.params.token);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function sendApprovalOtp(req, res, next) {
  try {
    const result = await approvalService.requestOtp(req.params.token, metaOf(req));
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function decideApproval(req, res, next) {
  try {
    const { otp, decision, comment } = req.body || {};
    const result = await approvalService.submitDecision({
      token: req.params.token,
      otp,
      decision,
      comment,
      meta: metaOf(req)
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}
