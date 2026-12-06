// Public sample credentials. They only work in demo mode, inside your own browser.
export const DEMO_PASSWORD = 'Demo@123'
export const DEMO_OTP = '123456'

export const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'student@campusflow.demo' },
  { label: 'Organiser', email: 'organiser@campusflow.demo' },
  { label: 'Faculty', email: 'faculty@campusflow.demo' },
  { label: 'Administrator', email: 'admin@campusflow.demo' },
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
