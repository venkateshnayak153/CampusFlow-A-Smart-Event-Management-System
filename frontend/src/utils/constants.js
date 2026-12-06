// Mirrors Backend/src/config/constants.js. Keep the two in step.
export const EVENT_TYPES = ['workshop', 'seminar', 'competition', 'cultural', 'sports', 'fest', 'other']
export const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'ME', 'CIV', 'AIML', 'ISE']
export const YEARS = [1, 2, 3, 4]
export const ROLES = ['student', 'faculty', 'admin', 'volunteer']
export const BUDGET_ADMIN_THRESHOLD = 10000
export const MIN_EVENT_MINUTES = 15
export const MAX_EVENT_MINUTES = 720

// [label, MUI colour] for every status the server can return.
export const STATUS = {
  draft: ['Draft', 'default'],
  faculty_review: ['Pending Faculty', 'warning'],
  admin_review: ['Pending Admin', 'warning'],
  published: ['Published', 'success'],
  completed: ['Completed', 'info'],
  rejected: ['Rejected', 'error'],
  cancelled: ['Cancelled', 'default'],
  submitted: ['Submitted', 'warning'],
  active: ['Verified', 'success'],
  suspended: ['Suspended', 'error'],
  pending: ['Pending', 'warning'],
  approved: ['Approved', 'success'],
  changes_requested: ['Changes Requested', 'secondary'],
  superseded: ['Superseded', 'default'],
  expired: ['Expired', 'error'],
  confirmed: ['Confirmed', 'success'],
  waitlisted: ['Waitlisted', 'warning'],
  checked_in: ['Checked In', 'success'],
  not_checked_in: ['Not Checked In', 'default'],
  enabled: ['Active', 'success'],
  disabled: ['Deactivated', 'error'],
}

export const homeFor = (user) => {
  if (user?.role === 'admin') return '/admin'
  if (user?.role === 'faculty') return '/faculty'
  return '/student'
}
