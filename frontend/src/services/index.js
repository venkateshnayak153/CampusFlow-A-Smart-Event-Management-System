// All server calls live here. Entries marked (pending) are not implemented by the current backend.
// See ../../../docs/API_GAPS.md. In backend mode the UI shows an "unavailable" state for them.
import { api, fetchAll } from './client.js'

export const authApi = {
  login: (body) => api.post('/auth/login', body),
  register: (body) => api.post('/auth/register', body),
  me: () => api.get('/auth/me'),
  changePassword: (body) => api.post('/auth/change-password', body),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }), // (pending, not in brain.md)
  updateProfile: (body) => api.patch('/auth/me', body), // (pending, not in brain.md)
}

export const eventApi = {
  published: (params) => fetchAll('/events', params),
  get: (id) => api.get(`/events/${id}`),
  forClub: (clubId) => api.get(`/clubs/${clubId}/events`),
  create: (body) => api.post('/events', body),
  update: (id, body) => api.patch(`/events/${id}`, body),
  remove: (id) => api.delete(`/events/${id}`),
  setVolunteers: (id, volunteerIds) => api.put(`/events/${id}/volunteers`, { volunteerIds }),
  checkClash: (body) => api.post('/events/check', body),
  submit: (id) => api.post(`/events/${id}/submit`), // (pending)
  cancel: (id, reason) => api.post(`/events/${id}/cancel`, { reason }), // (pending)
  approvals: (id) => api.get(`/events/${id}/approvals`), // (pending)
  uploadPoster: (id, file) => { // (pending, not in brain.md)
    const form = new FormData()
    form.append('poster', file)
    return api.post(`/events/${id}/poster`, form)
  },
}

export const registrationApi = {
  mine: () => api.get('/me/registrations'), // (pending)
  register: (eventId) => api.post(`/events/${eventId}/registrations`), // (pending)
  cancel: (id) => api.delete(`/registrations/${id}`), // (pending)
  ticket: (id) => api.get(`/registrations/${id}/ticket`), // (pending)
  roster: (eventId) => fetchAll(`/events/${eventId}/registrations`), // (pending)
  attendance: (eventId) => api.get(`/events/${eventId}/attendance`), // (pending)
  scan: (eventId, qrText) => api.post('/checkin/scan', { eventId, qrText }), // (pending)
}

export const clubApi = {
  active: () => api.get('/clubs'),
  mine: () => api.get('/clubs/mine'),
  get: (id) => api.get(`/clubs/${id}`),
  submit: (body) => api.post('/clubs', body),
  update: (id, body) => api.patch(`/clubs/${id}`, body),
  resubmit: (id) => api.post(`/clubs/${id}/resubmit`),
  addOrganiser: (id, email) => api.post(`/clubs/${id}/organisers`, { email }),
}

export const venueApi = {
  list: () => api.get('/venues'),
  availability: (id, date) => api.get(`/venues/${id}/availability`, { date }),
  create: (body) => api.post('/venues', body),
  update: (id, body) => api.patch(`/venues/${id}`, body),
}

export const approvalApi = {
  // Public coordinator link flow: the URL token is the credential, so no session header is sent.
  link: (token) => api.get(`/approvals/link/${encodeURIComponent(token)}`, undefined, { anonymous: true }), // (pending)
  sendOtp: (token) => api.post(`/approvals/link/${encodeURIComponent(token)}/otp`, {}, { anonymous: true }), // (pending)
  decide: (token, body) => api.post(`/approvals/link/${encodeURIComponent(token)}/decision`, body, { anonymous: true }), // (pending)
  faculty: (status) => api.get('/faculty/approvals', status ? { status } : undefined), // (pending)
  adminQueue: (params) => api.get('/admin/approvals', params), // (pending)
  adminDecide: (eventId, action, comment) => api.post(`/admin/events/${eventId}/${action}`, comment ? { comment } : {}), // (pending)
}

export const adminApi = {
  users: (params) => api.list('/users', params),
  allUsers: (params) => fetchAll('/users', params),
  createUser: (body) => api.post('/users', body),
  updateUser: (id, body) => api.patch(`/users/${id}`, body),
  clubs: (status) => fetchAll('/admin/clubs', { status }),
  clubAction: (id, action, reason) => api.post(`/admin/clubs/${id}/${action}`, reason ? { reason } : {}),
  audit: (params) => api.list('/admin/audit', params),
  stats: () => api.get('/admin/stats'), // (pending)
}

export const notificationApi = { // (pending, not in brain.md)
  list: () => api.get('/notifications'),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/read-all'),
}
