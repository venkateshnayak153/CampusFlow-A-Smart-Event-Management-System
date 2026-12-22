import { newId } from '../db.js'
import { DEMO_REGISTRATION_KEYS } from '../accounts.js'
import { audit, fail, publicUser, requireUser } from '../helpers.js'
import { DEMO_OTP } from './otp.js'

export const authRoutes = [
  ['POST /auth/login', ({ db, body }) => {
    const user = db.users.find((u) => u.email === String(body.email).toLowerCase())
    if (!user || user.password !== body.password) fail(401, 'UNAUTHENTICATED', 'Invalid email or password')
    if (!user.isActive) fail(403, 'FORBIDDEN', 'This account has been deactivated.')
    audit(db, { user }, 'USER_LOGIN', 'user', user._id)
    return { token: `demo.${user._id}`, user: publicUser(user) }
  }],
  ['POST /auth/register', ({ db, body }) => {
    const email = String(body.email).toLowerCase()
    if (db.users.some((u) => u.email === email)) fail(409, 'CONFLICT', 'An account with this email already exists.')
    const role = body.role || 'student'
    if (!['student', 'faculty', 'admin'].includes(role)) fail(400, 'VALIDATION_ERROR', 'Role must be one of: student, faculty, admin')
    if (role !== 'student' && body.secretKey !== DEMO_REGISTRATION_KEYS[role]) fail(403, 'FORBIDDEN', 'Invalid secret key for this role.')
    const isStudent = role === 'student'
    if (body.otp !== DEMO_OTP) fail(400, 'VALIDATION_ERROR', 'Incorrect code.')
    const user = { _id: newId(db), name: body.name, email, password: body.password, role, department: body.department, year: isStudent ? body.year : undefined, usn: isStudent ? body.usn : undefined, isActive: true, createdAt: new Date().toISOString() }
    db.users.push(user)
    audit(db, { user }, 'USER_REGISTERED', 'user', user._id)
    return publicUser(user)
  }],
  ['GET /auth/me', (ctx) => publicUser(requireUser(ctx))],
  ['PATCH /auth/me', (ctx) => {
    const user = requireUser(ctx)
    user.name = ctx.body.name || user.name
    return publicUser(user)
  }],
  ['POST /auth/change-password', (ctx) => {
    const user = requireUser(ctx)
    if (user.password !== ctx.body.currentPassword) fail(401, 'UNAUTHENTICATED', 'Current password is incorrect')
    user.password = ctx.body.newPassword
    return {}
  }],
  // No email is sent in demo mode.
  ['POST /auth/forgot-password', () => ({})],
]
