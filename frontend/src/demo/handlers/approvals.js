import { audit, fail, find, notify, requireUser, viewEvent } from '../helpers.js'
import { BUDGET_ADMIN_THRESHOLD } from '../../utils/constants.js'

const DECISIONS = {
  approve: ['approved', 'event_approved'],
  reject: ['rejected', 'event_rejected'],
  request_changes: ['changes_requested', 'event_changes_requested'],
}

/** Applies a decision to an event and tells its organisers. */
function applyDecision(ctx, event, decision, comment, stage) {
  const { db } = ctx
  const club = find(db.clubs, event.clubId, 'Club')
  let message
  if (decision === 'approve') {
    if (stage === 'faculty' && (event.budget > BUDGET_ADMIN_THRESHOLD || event.externalGuests)) {
      event.status = 'admin_review'
      message = `${event.title} passed faculty review and now needs administrator approval.`
      notify(db, db.users.filter((u) => u.role === 'admin').map((u) => u._id), 'event_reminder', 'Event awaiting approval', message, event._id)
    } else {
      const taken = db.registrations.filter((r) => r.eventId === event._id && r.status === 'confirmed').length
      Object.assign(event, { status: 'published', publishedAt: new Date().toISOString(), seatsLeft: event.seatLimit - taken })
      message = `${event.title} is now published.`
    }
  } else {
    event.status = decision === 'reject' ? 'rejected' : 'draft'
    event.lastFeedback = { comment, at: new Date().toISOString() }
    message = `${event.title}: ${comment}`
  }
  const titles = { approve: 'Event approved', reject: 'Event rejected', request_changes: 'Modifications requested' }
  notify(db, club.organisers, DECISIONS[decision][1], titles[decision], message, event._id)
  audit(db, ctx, 'APPROVAL_DECIDED', 'event', event._id, { title: event.title, status: event.status }, comment)
}

export const approvalRoutes = [
  ['GET /faculty/approvals', (ctx) => {
    const user = requireUser(ctx, 'faculty')
    const { status } = ctx.query
    return ctx.db.approvals
      .filter((a) => a.approverEmail === user.email && (!status || status === 'all' || a.status === status))
      .map((record) => {
        const { token, ...a } = record // eslint-disable-line no-unused-vars
        const event = ctx.db.events.find((e) => e._id === a.subjectId)
        return { ...a, event: event ? viewEvent(ctx.db, event) : null }
      }).filter((a) => a.event)
  }],
  ...[['approve', 'approve'], ['request-changes', 'request_changes'], ['reject', 'reject']].map(([path, decision]) => [
    `POST /faculty/events/:id/${path}`,
    (ctx) => {
      const user = requireUser(ctx, 'faculty')
      const { db, body } = ctx
      const event = find(db.events, ctx.params.id, 'Event')
      const record = db.approvals.find((a) => a.subjectId === event._id && a.approverEmail === user.email && a.status === 'pending')
      if (event.status !== 'faculty_review') fail(409, 'ALREADY_DECIDED', 'This proposal has already been decided.')
      if (!record) fail(403, 'FORBIDDEN', 'You are not a coordinator who can decide on this event.')
      if (decision !== 'approve' && !body.comment) fail(400, 'VALIDATION_ERROR', 'Feedback is required.')
      Object.assign(record, { status: DECISIONS[decision][0], comment: body.comment || '', decidedAt: new Date().toISOString() })
      db.approvals.filter((a) => a !== record && a.subjectId === event._id && a.status === 'pending').forEach((a) => { a.status = 'superseded' })
      applyDecision(ctx, event, decision, body.comment, 'faculty')
      return {}
    },
  ]),
  ['GET /admin/approvals', (ctx) => {
    requireUser(ctx, 'admin')
    return ctx.db.events.filter((e) => e.status === 'admin_review').map((e) => ({ subjectType: 'event', event: viewEvent(ctx.db, e), status: 'pending' }))
  }],
  ...[['approve', 'approve'], ['request-changes', 'request_changes'], ['reject', 'reject']].map(([path, decision]) => [
    `POST /admin/events/:id/${path}`,
    (ctx) => {
      requireUser(ctx, 'admin')
      const event = find(ctx.db.events, ctx.params.id, 'Event')
      if (event.status !== 'admin_review') fail(409, 'INVALID_STATE', 'This event is not awaiting administrator review.')
      if (decision !== 'approve' && !ctx.body.comment) fail(400, 'VALIDATION_ERROR', 'Feedback is required.')
      ctx.db.approvals.unshift({ _id: `${event._id}-admin-${Date.now()}`, subjectType: 'event', subjectId: event._id, stage: 'admin_event', approverEmail: ctx.user.email, status: DECISIONS[decision][0], comment: ctx.body.comment || '', createdAt: new Date().toISOString(), decidedAt: new Date().toISOString() })
      applyDecision(ctx, event, decision, ctx.body.comment, 'admin')
      return {}
    },
  ]),
]
