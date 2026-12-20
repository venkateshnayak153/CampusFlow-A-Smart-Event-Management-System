import { Club } from '../models/Club.js';
import { Event } from '../models/Event.js';
import { Approval } from '../models/Approval.js';
import { AuditLog } from '../models/AuditLog.js';
import { CheckIn } from '../models/CheckIn.js';
import {
  CLUB_STATUS,
  EVENT_STATUS,
  CHECKIN_RESULT,
  APPROVAL_STAGE,
  APPROVAL_STATUS,
  AUDIT_ACTIONS
} from '../config/constants.js';
import { clockService } from './clock.service.js';

const HOUR_MS = 3600000;

/** Counts grouped by a field, with every known value present (zero when absent) so the shape never changes. */
async function countsBy(model, field, values, match = {}) {
  const rows = await model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
  const counts = Object.fromEntries(Object.values(values).map((v) => [v, 0]));
  for (const row of rows) counts[row._id] = row.count;
  return counts;
}

export const statsService = {
  /**
   * Admin dashboard and evaluation numbers (brain.md 9.3, GET /admin/stats).
   * Read-only. Everything here is computed from stored records, nothing is cached.
   */
  async getStats() {
    const [clubsByStatus, eventsByStatus, scanResults, clashesBlocked, reminders, expired, adminOverrides, turnaroundRows] =
      await Promise.all([
        countsBy(Club, 'status', CLUB_STATUS),
        countsBy(Event, 'status', EVENT_STATUS),
        countsBy(CheckIn, 'result', CHECKIN_RESULT),
        AuditLog.countDocuments({ action: AUDIT_ACTIONS.EVENT_CLASH_BLOCKED }),
        AuditLog.countDocuments({ action: AUDIT_ACTIONS.APPROVAL_ESCALATED }),
        AuditLog.countDocuments({ action: AUDIT_ACTIONS.APPROVAL_EXPIRED }),
        AuditLog.countDocuments({ action: AUDIT_ACTIONS.ADMIN_OVERRIDE }),
        // Time from request to decision, for event approvals that were actually decided
        Approval.aggregate([
          {
            $match: {
              subjectType: 'event',
              decidedAt: { $ne: null },
              status: {
                $in: [APPROVAL_STATUS.APPROVED, APPROVAL_STATUS.REJECTED, APPROVAL_STATUS.CHANGES_REQUESTED]
              }
            }
          },
          {
            $group: {
              _id: '$stage',
              decided: { $sum: 1 },
              avgMs: { $avg: { $subtract: ['$decidedAt', '$createdAt'] } }
            }
          }
        ])
      ]);

    const turnaround = {};
    for (const stage of [APPROVAL_STAGE.FACULTY_EVENT, APPROVAL_STAGE.ADMIN_EVENT]) {
      const row = turnaroundRows.find((r) => r._id === stage);
      turnaround[stage] = {
        decided: row?.decided || 0,
        avgHours: row ? Math.round((row.avgMs / HOUR_MS) * 10) / 10 : null
      };
    }

    return {
      generatedAt: clockService.now(),
      clubsByStatus,
      eventsByStatus,
      clashesBlocked,
      approvalTurnaround: turnaround,
      escalations: { reminders, expired, adminOverrides },
      scanResults
    };
  }
};
