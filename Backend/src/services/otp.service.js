import crypto from 'crypto';
import { Otp } from '../models/Otp.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { TUNABLE } from '../config/constants.js';
import { notifierService } from './notifier.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const {
  OTP_TTL_MINUTES: TTL_MINUTES,
  OTP_RESEND_COOLDOWN_SECONDS: RESEND_SECONDS,
  OTP_MAX_ATTEMPTS: MAX_ATTEMPTS
} = TUNABLE;

const hash = (email, code) =>
  crypto.createHmac('sha256', env.APPROVAL_TOKEN_PEPPER).update(`${email}:${code}`).digest('hex');

const otpError = (code, message) =>
  new AppError(code, undefined, message, [{ field: 'otp', message }]);

export const otpService = {
  /** Emails a fresh 6-digit code to a college address that has no account yet. */
  async send(rawEmail) {
    const email = rawEmail.toLowerCase();

    if (!env.ALLOWED_EMAIL_DOMAINS.includes(email.split('@')[1])) {
      const message = `Email domain must be one of: ${env.ALLOWED_EMAIL_DOMAINS.join(', ')}`;
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, message, [{ field: 'email', message }]);
    }
    if (await User.findOne({ email })) {
      throw new AppError(ERROR_CODES.CONFLICT, 409, 'An account with this email already exists.');
    }

    const previous = await Otp.findOne({ email });
    if (previous && Date.now() - previous.lastSentAt.getTime() < RESEND_SECONDS * 1000) {
      throw new AppError(ERROR_CODES.OTP_COOLDOWN, 429, 'Please wait a minute before asking for another code.');
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await Otp.findOneAndUpdate(
      { email },
      {
        codeHash: hash(email, code),
        attempts: 0,
        lastSentAt: new Date(),
        expiresAt: new Date(Date.now() + TTL_MINUTES * 60 * 1000)
      },
      { upsert: true }
    );

    const text = `Your CampusFlow registration code is ${code}. It expires in ${TTL_MINUTES} minutes.`;
    const result = await notifierService.sendEmail({
      to: email,
      subject: 'Your CampusFlow verification code',
      text,
      html: `<p>${text}</p>`,
      templateName: 'registration_otp'
    });
    if (!result.success) {
      await Otp.deleteOne({ email });
      throw new Error('Could not send the verification email');
    }

    return { expiresInMinutes: TTL_MINUTES };
  },

  /** Throws unless the code is correct. Each try counts, so the code cannot be guessed. */
  async verify(rawEmail, code) {
    const email = rawEmail.toLowerCase();
    // Count the attempt in the same step as reading, so parallel requests cannot skip the limit
    const record = await Otp.findOneAndUpdate(
      { email, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
      { $inc: { attempts: 1 } },
      { new: true }
    );
    if (!record) throw otpError(ERROR_CODES.OTP_LOCKED, 'Code expired or too many wrong tries. Request a new one.');

    const given = Buffer.from(hash(email, String(code ?? '').trim()));
    if (!crypto.timingSafeEqual(given, Buffer.from(record.codeHash))) throw otpError(ERROR_CODES.OTP_INVALID, 'Incorrect code.');

    // A correct code does not use up a try (the account step may still fail and be retried)
    await Otp.updateOne({ email }, { $inc: { attempts: -1 } });
  },

  consume(email) {
    return Otp.deleteOne({ email: email.toLowerCase() });
  }
};
