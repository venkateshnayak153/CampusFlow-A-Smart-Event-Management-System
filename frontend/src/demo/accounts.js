// Public sample credentials. They only work in demo mode, inside your own browser.
export const DEMO_PASSWORD = 'Demo@123'

// Secret keys for trying faculty / admin self-registration in demo mode.
export const DEMO_REGISTRATION_KEYS = { faculty: 'FACULTY-KEY-2026', admin: 'ADMIN-KEY-2026' }

export const DEMO_ACCOUNTS = [
  { label: 'Student', role: 'student', email: 'student@campusflow.demo' },
  { label: 'Organiser', role: 'student', email: 'organiser@campusflow.demo' },
  { label: 'Faculty', role: 'faculty', email: 'faculty@campusflow.demo' },
  { label: 'Administrator', role: 'admin', email: 'admin@campusflow.demo' },
]

/** Sample tickets for the live event, so the scanner can be tried without a camera. */
export const ticketCode = (registrationId) => `CFDEMO.${registrationId}`
export const demoId = (n) => n.toString(16).padStart(24, '0')
export const LIVE_EVENT_ID = demoId(0x410)
export const SAMPLE_TICKETS = [
  ['Valid ticket', ticketCode(demoId(0x1f01))],
  ['Already used', ticketCode(demoId(0x1f02))],
  ['Invalid code', 'NOT-A-TICKET'],
]
