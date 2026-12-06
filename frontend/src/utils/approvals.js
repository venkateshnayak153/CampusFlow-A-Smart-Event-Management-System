import { idOf, toEvent } from './models.js'

/** Approval records may carry the event as `event` or a populated `subjectId`. */
export function toApproval(raw) {
  const embedded = raw.event || (typeof raw.subjectId === 'object' ? raw.subjectId : null)
  const event = toEvent(embedded)
  return { ...raw, id: idOf(raw), event, eventKey: event?.id || idOf(raw.subjectId) }
}
