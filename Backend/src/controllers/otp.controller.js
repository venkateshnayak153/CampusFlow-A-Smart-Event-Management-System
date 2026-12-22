import { otpService } from '../services/otp.service.js';
import { sendSuccess } from '../utils/response.js';

export async function sendOtp(req, res, next) {
  try {
    return sendSuccess(res, await otpService.send(req.body.email));
  } catch (err) {
    next(err);
  }
}
