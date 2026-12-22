// All server calls live here. Every call below is implemented by the backend (Backend/src/routes).
import { api, fetchAll } from './client.js'

export const authApi = {
  login: (body) => api.post('/auth/login', body),
  register: (body) => api.post('/auth/register', body),
  sendOtp: (email) => api.post('/auth/otp/send', { email }),
  me: () => api.get('/auth/me'),
  changePassword: (body) => api.post('/auth/change-password', body),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }, { anonymous: true }),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  updateProfile: (body) => api.patch('/auth/me', body),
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
  submit: (id) => api.post(`/events/${id}/submit`),
  cancel: (id, reason) => api.post(`/events/${id}/cancel`, { reason }),
  approvals: (id) => api.get(`/events/${id}/approvals`),
  uploadPoster: (id, file) => {
    const form = new FormData()
    form.append('poster', file)
    return api.post(`/events/${id}/poster`, form)
  },
}

export const registrationApi = {
  mine: () => api.get('/me/registrations'),
  register: (eventId) => api.post(`/events/${eventId}/registrations`),
  cancel: (id) => api.delete(`/registrations/${id}`),
  ticket: (id) => api.get(`/registrations/${id}/ticket`),
  roster: (eventId) => fetchAll(`/events/${eventId}/registrations`),
  attendance: (eventId) => api.get(`/events/${eventId}/attendance`),
  scans: async (eventId) => {
    const { data } = await api.list(`/events/${eventId}/checkins`, { limit: 10 })
    return Array.isArray(data) ? data : data?.items || []
  },
  scan: (eventId, qrText) => api.post('/checkin/scan', { eventId, qrText }),
}

export const clubApi = {
  active: () => api.get('/clubs'),
  mine: () => api.get('/clubs/mine'),
  get: (id) => api.get(`/clubs/${id}`),
  submit: (body) => api.post('/clubs', body),
  update: (id, body) => api.patch(`/clubs/${id}`, body),
  resubmit: (id) => api.post(`/clubs/${id}/resubmit`),
  addOrganiser: (id, email) => api.post(`/clubs/${id}/organisers`, { email }),
  removeOrganiser: (id, userId) => api.delete(`/clubs/${id}/organisers/${userId}`),
}

export const venueApi = {
  list: () => api.get('/venues'),
  availability: (id, date) => api.get(`/venues/${id}/availability`, { date }),
  create: (body) => api.post('/venues', body),
  update: (id, body) => api.patch(`/venues/${id}`, body),
}

export const approvalApi = {
  // Public coordinator link flow: the URL token is the credential, so no session header is sent.
  faculty: (status) => api.get('/faculty/approvals', status ? { status } : undefined),
  adminQueue: (params) => api.get('/admin/approvals', params),
  facultyDecide: (eventId, action, comment) => api.post(`/faculty/events/${eventId}/${action}`, comment ? { comment } : {}),
  adminDecide: (eventId, action, comment) => api.post(`/admin/events/${eventId}/${action}`, comment ? { comment } : {}),
}

export const adminApi = {
  users: (params) => api.list('/users', params),
  allUsers: (params) => fetchAll('/users', params),
  createUser: (body) => api.post('/users', body),
  updateUser: (id, body) => api.patch(`/users/${id}`, body),
  clubs: (status) => fetchAll('/admin/clubs', { status }),
  clubAction: (id, action, reason) => api.post(`/admin/clubs/${id}/${action}`, reason ? { reason } : {}),
  audit: (params) => api.list('/admin/audit', params),
  stats: () => api.get('/admin/stats'),
}

export const notificationApi = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/read-all'),
}
