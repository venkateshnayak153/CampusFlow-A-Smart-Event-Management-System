import { otpService } from '../services/otp.service.js';
import { logger } from '../utils/logger.js';

/** Lets registration through only with a valid emailed code. */
export async function verifyOtp(req, res, next) {
  try {
    const { email, otp } = req.body;
    await otpService.verify(email, otp);

    // Delete the code only once the account is really created
    res.on('finish', () => {
      if (res.statusCode === 201) {
        otpService.consume(email).catch((err) => logger.error({ err }, 'Failed to delete used OTP'));
      }
    });
    delete req.body.otp;
    next();
  } catch (err) {
    next(err);
  }
}
