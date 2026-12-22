import { fail } from '../helpers.js'

export const DEMO_OTP = '123456'

export const otpRoutes = [
  ['POST /auth/otp/send', ({ db, body }) => {
    const email = String(body.email).toLowerCase()
    if (db.users.some((u) => u.email === email)) fail(409, 'CONFLICT', 'An account with this email already exists.')
    return { expiresInMinutes: 10, demoCode: DEMO_OTP }
  }],
]
