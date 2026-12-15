import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { auditService } from './audit.service.js';
import { AUDIT_ACTIONS, ROLES } from '../config/constants.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';
import { env } from '../config/env.js';

export const userService = {
  async listUsers({ role, department, q, page = 1, limit = 20 }) {
    const filter = {};
    if (role) filter.role = role;
    if (department) filter.department = department;
    if (q) {
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { usn: { $regex: q, $options: 'i' } }
      ];
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * safeLimit;

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      User.countDocuments(filter)
    ]);

    return {
      users,
      meta: { page: parseInt(page, 10) || 1, limit: safeLimit, total }
    };
  },

  async createUserByAdmin(data, adminId, meta = {}) {
    const { name, email, password, role, usn, department, year } = data || {};
    const fail = (message) => {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, message);
    };

    if (typeof name !== 'string' || !name.trim()) fail('Name is required.');
    if (typeof email !== 'string' || !email.includes('@')) fail('A valid email is required.');
    if (!env.ALLOWED_EMAIL_DOMAINS.includes(email.split('@').pop().toLowerCase())) {
      fail(`Email domain must be one of: ${env.ALLOWED_EMAIL_DOMAINS.join(', ')}`);
    }
    if (typeof password !== 'string' || password.length < 8) {
      fail('Password must be at least 8 characters.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, role, usn, department, year, passwordHash });

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.USER_REGISTERED,
      entityType: 'user',
      entityId: user._id,
      meta
    });

    const created = user.toObject();
    delete created.passwordHash;
    return created;
  },

  async updateUserByAdmin(userId, updates, adminId, meta = {}) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    const before = user.toObject();

    if (updates.role !== undefined) user.role = updates.role;
    if (updates.isActive !== undefined) user.isActive = updates.isActive;
    if (updates.department !== undefined) user.department = updates.department;

    await user.save();

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.USER_ROLE_CHANGED,
      entityType: 'user',
      entityId: user._id,
      before,
      after: user.toObject(),
      meta
    });

    return user;
  }
};