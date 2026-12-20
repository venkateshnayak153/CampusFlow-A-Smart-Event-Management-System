import { isEmail, isNonEmptyString } from '../middlewares/validate.js';
import { ROLES, TUNABLE } from '../config/constants.js';

// Roles a person may sign up as. Faculty and admin also need the matching secret key.
export const SELF_REGISTER_ROLES = [ROLES.STUDENT, ROLES.FACULTY, ROLES.ADMIN];

export function validateRegister(req) {
  const errors = [];
  const { name, email, password, usn, department, year, role, secretKey } = req.body || {};

  if (role !== undefined && !SELF_REGISTER_ROLES.includes(role)) {
    errors.push({ field: 'role', message: `Role must be one of: ${SELF_REGISTER_ROLES.join(', ')}` });
  } else if ((role === ROLES.FACULTY || role === ROLES.ADMIN) && !isNonEmptyString(secretKey)) {
    errors.push({ field: 'secretKey', message: 'The secret key is required for this role' });
  }

  if (!isNonEmptyString(name) || name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Name must be at least 2 characters long' });
  }

  if (!isEmail(email)) {
    errors.push({ field: 'email', message: 'Valid email address is required' });
  }

  if (typeof password !== 'string' || password.length < 8) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters long' });
  }

  if (department && !TUNABLE.DEPARTMENTS.includes(department.toUpperCase())) {
    errors.push({ field: 'department', message: `Department must be one of: ${TUNABLE.DEPARTMENTS.join(', ')}` });
  }

  if (year !== undefined && year !== null) {
    const yr = Number(year);
    if (!TUNABLE.YEARS.includes(yr)) {
      errors.push({ field: 'year', message: `Year must be one of: ${TUNABLE.YEARS.join(', ')}` });
    }
  }

  return errors;
}

export function validateLogin(req) {
  const errors = [];
  const { email, password } = req.body || {};

  if (!isEmail(email)) {
    errors.push({ field: 'email', message: 'Valid email address is required' });
  }

  if (!isNonEmptyString(password)) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  return errors;
}

export function validateChangePassword(req) {
  const errors = [];
  const { currentPassword, newPassword } = req.body || {};

  if (!isNonEmptyString(currentPassword)) {
    errors.push({ field: 'currentPassword', message: 'Current password is required' });
  }

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    errors.push({ field: 'newPassword', message: 'New password must be at least 8 characters long' });
  }

  return errors;
}

export function validateForgotPassword(req) {
  return isEmail(req.body?.email) ? [] : [{ field: 'email', message: 'Valid email address is required' }];
}

export function validateResetPassword(req) {
  const errors = [];
  const { token, password } = req.body || {};
  if (!isNonEmptyString(token)) errors.push({ field: 'token', message: 'Reset token is required' });
  if (typeof password !== 'string' || password.length < 8) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters long' });
  }
  return errors;
}
