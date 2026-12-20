import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { notifierService } from './notifier.service.js';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { clockService } from './clock.service.js';
import { auditService } from './audit.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';
import { AUDIT_ACTIONS, ROLES } from '../config/constants.js';

const RESET_TTL_MINUTES = 30;

// Which secret key unlocks self-registration for each privileged role.
const ROLE_KEYS = {
  [ROLES.FACULTY]: () => env.FACULTY_REGISTRATION_KEY,
  [ROLES.ADMIN]: () => env.ADMIN_REGISTRATION_KEY
};

/** Constant-time comparison, so response timing reveals nothing about the key. */
function keyMatches(expected, given) {
  if (!expected || typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(expected).digest();
  const b = crypto.createHash('sha256').update(given.trim()).digest();
  return crypto.timingSafeEqual(a, b);
}
const resetHash = (token) =>
  crypto.createHash('sha256').update(token + env.APPROVAL_TOKEN_PEPPER).digest('hex');

export const authService = {
  /**
   * Register a new account. Students sign up freely; faculty and admin accounts also
   * need the secret key for that role.
   */
  async register({ name, email, password, usn, department, year, role = ROLES.STUDENT, secretKey, meta = {} }) {
    // 1. Verify email domain matches ALLOWED_EMAIL_DOMAINS
    const domain = email.split('@')[1]?.toLowerCase();
    if (!env.ALLOWED_EMAIL_DOMAINS.includes(domain)) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        400,
        `Email domain must be one of: ${env.ALLOWED_EMAIL_DOMAINS.join(', ')}`
      );
    }

    // 1b. Faculty and admin sign-ups must present the secret key for that role
    if (role !== ROLES.STUDENT) {
      const expected = ROLE_KEYS[role]?.();
      if (!ROLE_KEYS[role]) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'This role cannot be self-registered.');
      }
      if (!keyMatches(expected, secretKey)) {
        await auditService.log({
          actorType: 'user',
          actorId: null,
          actorLabel: email,
          action: AUDIT_ACTIONS.USER_REGISTER_REJECTED,
          entityType: 'user',
          entityId: null,
          meta: { role, reason: expected ? 'Wrong secret key' : 'Role registration disabled', ...meta }
        });
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          403,
          'Invalid secret key for this role.',
          [{ field: 'secretKey', message: 'Invalid secret key for this role' }]
        );
      }
    }

    // 2. Check existing user
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw new AppError(ERROR_CODES.CONFLICT, 409, 'An account with this email already exists.');
    }

    // 3. Hash password (bcrypt cost 12 per Section 11)
    const passwordHash = await bcrypt.hash(password, 12);

    // 4. Create user
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role,
      ...(role === ROLES.STUDENT && { usn, year }),
      department,
      isActive: true
    });

    // 5. Audit log
    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: user.email,
      action: AUDIT_ACTIONS.USER_REGISTERED,
      entityType: 'user',
      entityId: user._id,
      meta: { role, ...meta }
    });

    return {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      year: user.year
    };
  },

  /**
   * Login user with email & password, returning JWT and user details
   */
  async login({ email, password, meta = {} }) {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user || !user.isActive) {
      await auditService.log({
        actorType: 'user',
        actorId: user?._id || null,
        actorLabel: email,
        action: AUDIT_ACTIONS.USER_LOGIN_FAILED,
        entityType: 'user',
        entityId: user?._id || null,
        meta: { reason: 'Account invalid or inactive', ...meta }
      });
      // Generic message to prevent user enumeration
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid email or password');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      await auditService.log({
        actorType: 'user',
        actorId: user._id,
        actorLabel: user.email,
        action: AUDIT_ACTIONS.USER_LOGIN_FAILED,
        entityType: 'user',
        entityId: user._id,
        meta: { reason: 'Password mismatch', ...meta }
      });
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid email or password');
    }

    user.lastLoginAt = clockService.now();
    await user.save();

    // Payload holds only sub and role (Section 11)
    const token = jwt.sign(
      { sub: user._id.toString(), role: user.role },
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN }
    );

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: user.email,
      action: AUDIT_ACTIONS.USER_LOGIN,
      entityType: 'user',
      entityId: user._id,
      meta
    });

    return {
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        year: user.year
      }
    };
  },

  /**
   * Change user password
   */
  async changePassword({ userId, currentPassword, newPassword, meta = {} }) {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Current password is incorrect');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: user.email,
      action: AUDIT_ACTIONS.USER_PASSWORD_CHANGED,
      entityType: 'user',
      entityId: user._id,
      meta
    });

    return { message: 'Password changed successfully' };
  },

  /** Name is the only field a user may change about themselves. */
  async updateProfile(userId, { name }) {
    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Name must be at least 2 characters long', [
        { field: 'name', message: 'Name must be at least 2 characters long' }
      ]);
    }
    const user = await User.findByIdAndUpdate(userId, { $set: { name: name.trim() } }, { new: true });
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      year: user.year,
      usn: user.usn
    };
  },

  /** Always answers the same way, so it cannot be used to find out who has an account. */
  async forgotPassword(email) {
    const user = await User.findOne({ email: String(email).toLowerCase(), isActive: true });
    if (!user) return { sent: true };

    const token = crypto.randomBytes(32).toString('base64url');
    user.resetTokenHash = resetHash(token);
    user.resetTokenExpiresAt = new Date(clockService.now().getTime() + RESET_TTL_MINUTES * 60000);
    await user.save();

    await notifierService.sendEmail({
      to: user.email,
      subject: 'Reset your CampusFlow password',
      text: [
        `Hello ${user.name},`,
        '',
        `Reset your password here: ${env.APP_BASE_URL}/reset-password/${token}`,
        `The link works once and expires in ${RESET_TTL_MINUTES} minutes.`,
        'If you did not ask for this, you can ignore this email.'
      ].join('\n'),
      templateName: 'password_reset',
      entityType: 'user',
      entityId: user._id
    });
    return { sent: true };
  },

  async resetPassword({ token, password, meta = {} }) {
    const user = await User.findOne({
      resetTokenHash: resetHash(String(token)),
      resetTokenExpiresAt: { $gt: clockService.now() }
    }).select('+resetTokenHash +resetTokenExpiresAt');
    if (!user) {
      throw new AppError(ERROR_CODES.TOKEN_INVALID, 400, 'This reset link is invalid or has expired.');
    }
    user.passwordHash = await bcrypt.hash(password, 12);
    user.resetTokenHash = undefined;
    user.resetTokenExpiresAt = undefined;
    await user.save();

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: user.email,
      action: AUDIT_ACTIONS.USER_PASSWORD_CHANGED,
      entityType: 'user',
      entityId: user._id,
      meta: { ...meta, via: 'reset_link' }
    });
    return { message: 'Password updated' };
  }
};