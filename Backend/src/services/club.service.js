import mongoose from 'mongoose';
import { Club } from '../models/Club.js';
import { User } from '../models/User.js';
import { Approval } from '../models/Approval.js';
import {
  CLUB_STATUS,
  APPROVAL_STAGE,
  APPROVAL_STATUS,
  APPROVAL_DECISION,
  APPROVER_TYPE,
  AUDIT_ACTIONS,
  ROLES
} from '../config/constants.js';
import { env } from '../config/env.js';
import { auditService } from './audit.service.js';
import { clockService } from './clock.service.js';
import { notificationService } from './notification.service.js';
import { notifierService } from './notifier.service.js';
import { CLUB_TRANSITIONS, assertValidTransition } from './transitions/stateTransitions.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const sameId = (a, b) => String(a) === String(b);

/** A club's faculty coordinators, the faculty member who created it, and admins can manage it. */
function canManage(club, user) {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role !== ROLES.FACULTY) return false;
  const email = String(user.email).toLowerCase();
  return sameId(club.createdBy, user._id) || club.facultyCoordinators.some((c) => c.email === email);
}

function assertCanManage(club, user, action) {
  if (!canManage(club, user)) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, `Only the club's faculty can ${action}.`);
  }
}

/** Looks up active users by email and checks each one has the expected role. */
async function resolveUsers(emails, role, label) {
  const wanted = [...new Set((emails || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
  const found = await User.find({ email: { $in: wanted }, isActive: true });
  const byEmail = new Map(found.map((u) => [u.email, u]));
  const problems = wanted.filter((e) => !byEmail.has(e) || byEmail.get(e).role !== role);
  if (problems.length) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      400,
      `No registered ${label} account for: ${problems.join(', ')}.`
    );
  }
  return wanted.map((e) => byEmail.get(e));
}

const asCoordinator = (u) => ({ name: u.name, email: u.email, verifiedAt: null });

/** In-app notice and email for students who have just been made organisers. Never throws. */
async function notifyNewOrganisers(club, students, assignedBy) {
  if (!students.length) return;
  const detail =
    club.status === CLUB_STATUS.ACTIVE
      ? 'You can now create and manage events for this club.'
      : 'The club is waiting for administrator verification. You can create events once it is approved.';

  await notificationService.notify(
    students.map((s) => s._id),
    {
      type: 'club_status',
      title: 'You were assigned to a club',
      message: `${assignedBy.name} made you an organiser of ${club.name}. ${detail}`
    }
  );

  for (const student of students) {
    try {
      await notifierService.sendEmail({
        to: student.email,
        subject: `You are now an organiser of ${club.name}`,
        text: [
          `Hello ${student.name},`,
          '',
          `${assignedBy.name} made you a student organiser of ${club.name}.`,
          detail,
          '',
          `Sign in to CampusFlow to get started: ${env.APP_BASE_URL}/organiser/events`
        ].join('\n'),
        templateName: 'club_organiser_added',
        entityType: 'club',
        entityId: club._id
      });
    } catch {
      // delivery failures are logged by the notifier
    }
  }
}

export const clubService = {
  /**
   * Faculty form a club: they pick the faculty coordinator(s) (themselves by default)
   * and the student organiser(s). The club still goes to the administrator for verification.
   */
  async submitClub({ name, description, department, facultyEmails, organiserEmails, creator, meta = {} }) {
    const coordinatorEmails = facultyEmails && facultyEmails.length ? facultyEmails : [creator.email];
    const faculty = await resolveUsers(coordinatorEmails, ROLES.FACULTY, 'faculty');
    const students = await resolveUsers(organiserEmails, ROLES.STUDENT, 'student');
    if (faculty.length < 1 || faculty.length > 2) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'A club needs 1 or 2 faculty coordinators.');
    }
    if (students.length < 1) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Assign at least one student organiser.');
    }

    let club;
    try {
      club = await Club.create({
        name,
        description,
        department,
        createdBy: creator._id,
        organisers: students.map((s) => s._id),
        facultyCoordinators: faculty.map(asCoordinator),
        status: CLUB_STATUS.SUBMITTED,
        submittedAt: clockService.now()
      });
    } catch (err) {
      if (err.code === 11000) {
        throw new AppError(ERROR_CODES.CONFLICT, 409, 'A club with this name already exists.');
      }
      throw err;
    }

    await auditService.log({
      actorType: 'user',
      actorId: creator._id,
      actorLabel: `User:${creator._id}`,
      action: AUDIT_ACTIONS.CLUB_SUBMITTED,
      entityType: 'club',
      entityId: club._id,
      after: club.toObject(),
      meta
    });

    await notifyNewOrganisers(club, students, creator);
    await notificationService.notifyAdmins({
      type: 'club_status',
      title: 'Club awaiting verification',
      message: `${creator.name} submitted ${club.name} for verification.`
    });
    await notificationService.notifyFaculty(
      club.facultyCoordinators,
      {
        type: 'club_status',
        title: 'You were assigned as a club coordinator',
        message: `${creator.name} made you a faculty coordinator of ${club.name}. It is waiting for administrator verification.`
      },
      { excludeUserId: creator._id }
    );

    return club;
  },

  async getMyClubs(user) {
    if (user.role === ROLES.FACULTY) {
      return Club.find({
        $or: [{ 'facultyCoordinators.email': String(user.email).toLowerCase() }, { createdBy: user._id }]
      })
        .populate('organisers', 'name email department')
        .sort({ updatedAt: -1 });
    }
    return Club.find({ organisers: user._id }).sort({ updatedAt: -1 });
  },

  async getActiveClubs() {
    return Club.find({ status: CLUB_STATUS.ACTIVE }).sort({ name: 1 });
  },

  async getClubById(clubId, currentUser = null) {
    const club = await Club.findById(clubId).populate('organisers', 'name email department');
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }

    if (club.status !== CLUB_STATUS.ACTIVE) {
      const isOrganiser = currentUser && club.organisers.some((org) => sameId(org._id, currentUser._id));
      const isStaff = currentUser && canManage(club, currentUser);
      if (!isOrganiser && !isStaff) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
      }
    }

    return club;
  },

  async editClub(clubId, updates, user, meta = {}) {
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }
    assertCanManage(club, user, 'edit the club');

    if (club.status !== CLUB_STATUS.REJECTED && club.status !== CLUB_STATUS.SUBMITTED) {
      throw new AppError(
        ERROR_CODES.INVALID_TRANSITION,
        409,
        'Club can only be edited while in rejected or submitted status.'
      );
    }

    const before = club.toObject();

    if (updates.name) club.name = updates.name;
    if (updates.description !== undefined) club.description = updates.description;
    if (updates.department !== undefined) club.department = updates.department;

    if (Array.isArray(updates.facultyEmails) && updates.facultyEmails.length) {
      const faculty = await resolveUsers(updates.facultyEmails, ROLES.FACULTY, 'faculty');
      if (faculty.length > 2) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'A club needs 1 or 2 faculty coordinators.');
      }
      club.facultyCoordinators = faculty.map(asCoordinator);
    }
    let newOrganisers = [];
    if (Array.isArray(updates.organiserEmails) && updates.organiserEmails.length) {
      const students = await resolveUsers(updates.organiserEmails, ROLES.STUDENT, 'student');
      newOrganisers = students.filter((s) => !club.organisers.some((org) => sameId(org, s._id)));
      club.organisers = students.map((s) => s._id);
    }

    try {
      await club.save();
    } catch (err) {
      if (err.code === 11000) {
        throw new AppError(ERROR_CODES.CONFLICT, 409, 'A club with this name already exists.');
      }
      throw err;
    }

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: `User:${user._id}`,
      action: AUDIT_ACTIONS.CLUB_UPDATED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta
    });

    await notifyNewOrganisers(club, newOrganisers, user);

    return club;
  },

  async resubmitClub(clubId, user, meta = {}) {
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }
    assertCanManage(club, user, 'resubmit the club');

    assertValidTransition(club.status, CLUB_STATUS.SUBMITTED, CLUB_TRANSITIONS, 'Club');

    const before = club.toObject();
    club.status = CLUB_STATUS.SUBMITTED;
    club.submittedAt = clockService.now();
    club.resubmitCount = (club.resubmitCount || 0) + 1;
    await club.save();

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: `User:${user._id}`,
      action: AUDIT_ACTIONS.CLUB_RESUBMITTED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta
    });

    await notificationService.notifyAdmins({
      type: 'club_status',
      title: 'Club awaiting verification',
      message: `${club.name} was resubmitted for verification.`
    });

    return club;
  },

  async addOrganiser(clubId, email, user, meta = {}) {
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }
    assertCanManage(club, user, 'add organisers');

    const [student] = await resolveUsers([email], ROLES.STUDENT, 'student');

    if (club.organisers.some((org) => sameId(org, student._id))) {
      throw new AppError(ERROR_CODES.CONFLICT, 409, 'User is already an organiser of this club.');
    }

    club.organisers.push(student._id);
    await club.save();

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: `User:${user._id}`,
      action: AUDIT_ACTIONS.CLUB_ORGANISER_ADDED,
      entityType: 'club',
      entityId: club._id,
      after: { addedUser: student._id },
      meta
    });

    await notifyNewOrganisers(club, [student], user);

    return club;
  },

  /** A club's faculty can take a student off the organiser list. The club always keeps at least one. */
  async removeOrganiser(clubId, organiserId, user, meta = {}) {
    if (!mongoose.isValidObjectId(organiserId)) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Invalid organiser id.');
    }
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }
    assertCanManage(club, user, 'remove organisers');

    if (!club.organisers.some((org) => sameId(org, organiserId))) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'That student is not an organiser of this club.');
    }
    if (club.organisers.length <= 1) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        409,
        'A club needs at least one student organiser. Add another organiser before removing this one.'
      );
    }

    club.organisers = club.organisers.filter((org) => !sameId(org, organiserId));
    await club.save();

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: `User:${user._id}`,
      action: AUDIT_ACTIONS.CLUB_ORGANISER_REMOVED,
      entityType: 'club',
      entityId: club._id,
      after: { removedUser: organiserId },
      meta
    });

    // Tell the student. Neither notice can undo the removal if it fails.
    const removed = await User.findById(organiserId);
    if (removed) {
      await notificationService.notify([removed._id], {
        type: 'club_status',
        title: 'Removed as organiser',
        message: `You are no longer an organiser of ${club.name}.`
      });
      try {
        await notifierService.sendEmail({
          to: removed.email,
          subject: `You are no longer an organiser of ${club.name}`,
          text: `Hello ${removed.name},\n\nYou have been removed as a student organiser of ${club.name}. You can no longer create or manage events for this club.\n\nIf you think this is a mistake, please contact the club's faculty coordinator.`,
          templateName: 'club_organiser_removed',
          entityType: 'club',
          entityId: club._id
        });
      } catch {
        // delivery failures are logged by the notifier
      }
    }

    return Club.findById(club._id).populate('organisers', 'name email department');
  },

  // Admin Queue and Actions
  async listClubsForAdmin({ status, page = 1, limit = 20 }) {
    const filter = {};
    if (status) {
      filter.status = status;
    } else {
      filter.status = { $in: [CLUB_STATUS.SUBMITTED, CLUB_STATUS.ADMIN_REVIEW] };
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * safeLimit;

    const [clubs, total] = await Promise.all([
      Club.find(filter)
        .populate('organisers', 'name email department')
        .sort({ submittedAt: 1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Club.countDocuments(filter)
    ]);

    return {
      clubs,
      meta: { page: parseInt(page, 10) || 1, limit: safeLimit, total }
    };
  },

  async openClubReview(clubId, adminId, meta = {}) {
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }

    assertValidTransition(club.status, CLUB_STATUS.ADMIN_REVIEW, CLUB_TRANSITIONS, 'Club');

    const before = club.toObject();
    club.status = CLUB_STATUS.ADMIN_REVIEW;
    await club.save();

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.CLUB_OPENED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta
    });

    return club;
  },

  async approveClub(clubId, adminId, meta = {}) {
    const club = await Club.findById(clubId).populate('organisers', 'email name');
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }

    assertValidTransition(club.status, CLUB_STATUS.ACTIVE, CLUB_TRANSITIONS, 'Club');

    const now = clockService.now();
    const before = club.toObject();

    club.status = CLUB_STATUS.ACTIVE;
    club.decision = {
      by: adminId,
      at: now,
      reason: 'Approved by administrator'
    };

    // Verify all faculty coordinators
    club.facultyCoordinators.forEach((coord) => {
      coord.verifiedAt = now;
    });

    await club.save();

    // Create Approval record
    await Approval.create({
      subjectType: 'club',
      subjectId: club._id,
      stage: APPROVAL_STAGE.ADMIN_CLUB,
      round: club.resubmitCount + 1,
      approverType: APPROVER_TYPE.ADMIN_USER,
      approverUserId: adminId,
      status: APPROVAL_STATUS.APPROVED,
      decision: APPROVAL_DECISION.APPROVE,
      decidedAt: now,
      decidedVia: 'console',
      decidedIp: meta.ip,
      decidedUserAgent: meta.userAgent
    });

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.CLUB_APPROVED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta
    });

    // Notify organisers
    const statusNotice = {
      type: 'club_status',
      title: 'Club status updated',
      message: `${club.name} is now ${club.status}.`
    };
    await notificationService.notify(club.organisers.map((o) => o._id), statusNotice);
    await notificationService.notifyFaculty(club.facultyCoordinators, statusNotice);
    for (const org of club.organisers) {
      await notifierService.sendEmail({
        to: org.email,
        subject: `Club Registration Approved: ${club.name}`,
        text: `Your club ${club.name} has been approved by the administration and is now active!`,
        templateName: 'club_approved',
        entityType: 'club',
        entityId: club._id
      });
    }

    return club;
  },

  async rejectClub(clubId, reason, adminId, meta = {}) {
    const club = await Club.findById(clubId).populate('organisers', 'email name');
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }

    assertValidTransition(club.status, CLUB_STATUS.REJECTED, CLUB_TRANSITIONS, 'Club');

    const now = clockService.now();
    const before = club.toObject();

    club.status = CLUB_STATUS.REJECTED;
    club.decision = {
      by: adminId,
      at: now,
      reason
    };

    await club.save();

    // Create Approval record
    await Approval.create({
      subjectType: 'club',
      subjectId: club._id,
      stage: APPROVAL_STAGE.ADMIN_CLUB,
      round: club.resubmitCount + 1,
      approverType: APPROVER_TYPE.ADMIN_USER,
      approverUserId: adminId,
      status: APPROVAL_STATUS.REJECTED,
      decision: APPROVAL_DECISION.REJECT,
      comment: reason,
      decidedAt: now,
      decidedVia: 'console',
      decidedIp: meta.ip,
      decidedUserAgent: meta.userAgent
    });

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.CLUB_REJECTED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta: { ...meta, reason }
    });

    // Notify organisers with reason
    const statusNotice = {
      type: 'club_status',
      title: 'Club status updated',
      message: `${club.name} is now ${club.status}.`
    };
    await notificationService.notify(club.organisers.map((o) => o._id), statusNotice);
    await notificationService.notifyFaculty(club.facultyCoordinators, statusNotice);
    for (const org of club.organisers) {
      await notifierService.sendEmail({
        to: org.email,
        subject: `Club Registration Rejected: ${club.name}`,
        text: `Your club submission for ${club.name} was rejected. Reason: ${reason}`,
        templateName: 'club_rejected',
        entityType: 'club',
        entityId: club._id
      });
    }

    return club;
  },

  async suspendClub(clubId, reason, adminId, meta = {}) {
    const club = await Club.findById(clubId).populate('organisers', 'email name');
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }

    assertValidTransition(club.status, CLUB_STATUS.SUSPENDED, CLUB_TRANSITIONS, 'Club');

    const now = clockService.now();
    const before = club.toObject();

    club.status = CLUB_STATUS.SUSPENDED;
    club.suspendedAt = now;
    club.suspendReason = reason;

    await club.save();

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.CLUB_SUSPENDED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta: { ...meta, reason }
    });

    // Notify organisers
    const statusNotice = {
      type: 'club_status',
      title: 'Club status updated',
      message: `${club.name} is now ${club.status}.`
    };
    await notificationService.notify(club.organisers.map((o) => o._id), statusNotice);
    await notificationService.notifyFaculty(club.facultyCoordinators, statusNotice);
    for (const org of club.organisers) {
      await notifierService.sendEmail({
        to: org.email,
        subject: `Club Suspended: ${club.name}`,
        text: `Your club ${club.name} has been suspended by the administration. Reason: ${reason}`,
        templateName: 'club_suspended',
        entityType: 'club',
        entityId: club._id
      });
    }

    return club;
  },

  async reinstateClub(clubId, adminId, meta = {}) {
    const club = await Club.findById(clubId).populate('organisers', 'email name');
    if (!club) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Club not found');
    }

    // admin_review -> active is also a legal move, so check the source state explicitly
    if (club.status !== CLUB_STATUS.SUSPENDED) {
      throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'Only suspended clubs can be reinstated.');
    }

    const before = club.toObject();
    club.status = CLUB_STATUS.ACTIVE;
    club.suspendedAt = null;
    club.suspendReason = null;

    await club.save();

    await auditService.log({
      actorType: 'user',
      actorId: adminId,
      actorLabel: `Admin:${adminId}`,
      action: AUDIT_ACTIONS.CLUB_REINSTATED,
      entityType: 'club',
      entityId: club._id,
      before,
      after: club.toObject(),
      meta
    });

    // Notify organisers
    const statusNotice = {
      type: 'club_status',
      title: 'Club status updated',
      message: `${club.name} is now ${club.status}.`
    };
    await notificationService.notify(club.organisers.map((o) => o._id), statusNotice);
    await notificationService.notifyFaculty(club.facultyCoordinators, statusNotice);
    for (const org of club.organisers) {
      await notifierService.sendEmail({
        to: org.email,
        subject: `Club Reinstated: ${club.name}`,
        text: `Your club ${club.name} has been reinstated and is active again.`,
        templateName: 'club_reinstated',
        entityType: 'club',
        entityId: club._id
      });
    }

    return club;
  }
};