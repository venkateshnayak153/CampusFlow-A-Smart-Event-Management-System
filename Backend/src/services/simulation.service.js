import crypto from 'crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { Club } from '../models/Club.js';
import { Venue } from '../models/Venue.js';
import { Event } from '../models/Event.js';
import { Registration } from '../models/Registration.js';
import { Approval } from '../models/Approval.js';
import { CheckIn } from '../models/CheckIn.js';
import { AuditLog } from '../models/AuditLog.js';
import { Notification } from '../models/Notification.js';
import { env } from '../config/env.js';
import {
  ROLES,
  CLUB_STATUS,
  EVENT_STATUS,
  EVENT_TYPES,
  APPROVAL_STAGE,
  APPROVAL_STATUS,
  APPROVAL_DECISION,
  APPROVER_TYPE,
  REGISTRATION_STATUS,
  REGISTRATION_CANCEL_REASON,
  CHECKIN_RESULT,
  TUNABLE
} from '../config/constants.js';
import { clockService } from './clock.service.js';
import { registrationService } from './registration.service.js';
import { notifierService } from './notifier.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';
import { logger } from '../utils/logger.js';

/**
 * Simulation module (brain.md Section 15, Milestone 6).
 *  - seedCampusData: reproducible campus (fixed random seed) with students, clubs, venues, events
 *    in every status, registrations with waitlists, approvals and check-ins.
 *  - simulateConcurrentRegistrations: fires many registrations at once and reports overbooking.
 * Development and evaluation only. Every entry point refuses to run in production.
 */

const MINUTE = 60000;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const IST_OFFSET_MS = 330 * MINUTE;
const DEFAULT_SEED = 2026;
const DEFAULT_PASSWORD = 'Demo@12345';
const ALL_GROUPS = TUNABLE.DEPARTMENTS.flatMap((department) => TUNABLE.YEARS.map((year) => ({ department, year })));

function assertNotProduction() {
  if (env.NODE_ENV === 'production') {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Simulation is disabled in production.');
  }
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

/** Mulberry32: tiny seeded generator so every run with the same seed produces the same campus. */
function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    shuffle(list) {
      const copy = [...list];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    sample(list, n) {
      return rng.shuffle(list).slice(0, n);
    }
  };
  return rng;
}

/** The UTC instant of 00:00 IST on the IST day that contains `date`. India has no DST. */
const istDayStart = (date) => new Date(Math.floor((date.getTime() + IST_OFFSET_MS) / DAY) * DAY - IST_OFFSET_MS);

const keyOf = (group) => `${group.department}-${group.year}`;
const newId = () => new mongoose.Types.ObjectId();
const fingerprint = (text) => crypto.createHash('sha256').update(text).digest('hex');

// ---------------------------------------------------------------------------------------------
// Slot bookkeeping (in memory, so the seeded base data is clash-free by construction)
// ---------------------------------------------------------------------------------------------

function createBooking() {
  const booked = [];
  return {
    /** Which kinds of clash the candidate would cause against everything booked so far. */
    conflicts({ venueId, clubId, audienceKeys, start, end }) {
      const types = new Set();
      const keys = new Set(audienceKeys);
      for (const b of booked) {
        if (!(b.start < end && b.end > start)) continue;
        if (String(b.venueId) === String(venueId)) types.add('venue');
        if (String(b.clubId) === String(clubId)) types.add('organiser');
        if (b.audienceKeys.some((k) => keys.has(k))) types.add('audience');
      }
      return types;
    },
    add(slot) {
      booked.push(slot);
    }
  };
}

/**
 * Finds a venue and time with no venue, organiser or audience clash.
 * `dayRange` is in IST days from today (negative = past).
 */
function allocateSlot({ rng, booking, now, clubId, audienceKeys, venues, minCapacity, durationMin, dayRange }) {
  const { START_HOUR, START_MINUTE, END_HOUR, END_MINUTE } = TUNABLE.WORKING_HOURS;
  const windowStart = START_HOUR * 60 + START_MINUTE;
  const windowEnd = END_HOUR * 60 + END_MINUTE;
  const latestStart = windowEnd - durationMin;
  if (latestStart < windowStart) return null;
  const steps = Math.floor((latestStart - windowStart) / TUNABLE.SLOT_STEP_MINUTES) + 1;
  const today = istDayStart(now);
  const candidates = venues.filter((v) => v.capacity >= minCapacity);

  for (let attempt = 0; attempt < 500; attempt += 1) {
    const dayStart = new Date(today.getTime() + rng.int(dayRange[0], dayRange[1]) * DAY);
    const startMin = windowStart + rng.int(0, steps - 1) * TUNABLE.SLOT_STEP_MINUTES;
    const start = new Date(dayStart.getTime() + startMin * MINUTE);
    const end = new Date(start.getTime() + durationMin * MINUTE);
    // Past events must be over, future events must not have begun
    if (dayRange[1] < 0 ? end >= now : start <= now) continue;

    for (const venue of rng.shuffle(candidates)) {
      const types = booking.conflicts({ venueId: venue._id, clubId, audienceKeys, start, end });
      if (types.size === 0) return { venue, start, end };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Static content
// ---------------------------------------------------------------------------------------------

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Sneha', 'Karthik', 'Divya', 'Manoj', 'Priya', 'Vikram', 'Meera',
  'Arjun', 'Kavya', 'Rahul', 'Pooja', 'Suresh', 'Nandini', 'Harsha', 'Ishita', 'Naveen', 'Shruti',
  'Varun', 'Tanvi', 'Deepak', 'Lakshmi', 'Prajwal', 'Anjali', 'Sachin', 'Rashmi', 'Mohan', 'Bhavana'
];
const LAST_NAMES = [
  'Hegde', 'Naik', 'Patil', 'Kulkarni', 'Shetty', 'Gowda', 'Reddy', 'Rao', 'Joshi', 'Bhat',
  'Desai', 'Kamath', 'Pai', 'Nayak', 'Sharma', 'Iyer', 'Menon', 'Kini', 'Acharya', 'Shenoy'
];
const FACULTY_LIST = [
  ['Dr. Faculty Coordinator', 'faculty@git.edu', 'CSE'],
  ['Dr. Sunita Rao', 'faculty2@git.edu', 'ECE'],
  ['Prof. Anil Kulkarni', 'faculty3@git.edu', 'EEE'],
  ['Dr. Meena Patil', 'faculty4@git.edu', 'ME'],
  ['Prof. Ramesh Hegde', 'faculty5@git.edu', 'CIV'],
  ['Dr. Kavita Shetty', 'faculty6@git.edu', 'AIML'],
  ['Prof. Girish Naik', 'faculty7@git.edu', 'ISE'],
  ['Dr. Latha Bhat', 'faculty8@git.edu', 'CSE'],
  ['Prof. Sanjay Desai', 'faculty9@git.edu', 'ECE'],
  ['Dr. Usha Kamath', 'faculty10@git.edu', 'AIML']
];
const VENUE_LIST = [
  ['Main Auditorium', 'Admin Block', 500, ['projector', 'sound system']],
  ['Open Air Theatre', 'Campus Ground', 800, ['stage']],
  ['Indoor Stadium', 'Sports Complex', 400, ['scoreboard']],
  ['Mini Auditorium', 'Library Block', 250, ['projector', 'sound system']],
  ['ECE Conference Hall', 'ECE Block', 150, ['projector']],
  ['Seminar Hall 1', 'CSE Block', 120, ['projector']],
  ['Seminar Hall 2', 'CSE Block', 100, ['projector']],
  ['CSE Seminar Room', 'CSE Block', 80, ['whiteboard']],
  ['Library Hall', 'Library Block', 60, ['whiteboard']]
];
const CLUB_SPECS = [
  { name: 'Coding Club', department: 'CSE', status: CLUB_STATUS.ACTIVE, description: 'Workshops, hackathons and peer learning.', fixedOrganiser: 'organiser@students.git.edu', fixedCoordinator: 'faculty@git.edu' },
  { name: 'Robotics Club', department: 'ECE', status: CLUB_STATUS.ACTIVE, description: 'Build, race and break robots.' },
  { name: 'Cultural Committee', status: CLUB_STATUS.ACTIVE, description: 'Fests, music and dance nights.' },
  { name: 'Sports Council', status: CLUB_STATUS.ACTIVE, description: 'Inter-department tournaments.' },
  { name: 'AI & ML Society', department: 'AIML', status: CLUB_STATUS.ACTIVE, description: 'Study jams and talks on machine learning.' },
  { name: 'Photography Club', status: CLUB_STATUS.ACTIVE, description: 'Photo walks and exhibitions.' },
  { name: 'Entrepreneurship Cell', status: CLUB_STATUS.ACTIVE, description: 'Pitch days and startup talks.' },
  { name: 'Literary Society', status: CLUB_STATUS.ACTIVE, description: 'Debates, quizzes and open mics.' },
  { name: 'Drone Club', department: 'ME', status: CLUB_STATUS.SUBMITTED, description: 'Aerial robotics and flying demos.' },
  { name: 'Green Campus Initiative', status: CLUB_STATUS.ADMIN_REVIEW, description: 'Sustainability drives on campus.' },
  { name: 'Gaming Guild', status: CLUB_STATUS.REJECTED, description: 'Esports and game jams.', reason: 'Faculty coordinator details could not be verified.' },
  { name: 'Film Society', status: CLUB_STATUS.SUSPENDED, description: 'Screenings and short-film contests.', reason: 'Unresolved complaints about the previous event.' }
];
const EVENT_TITLES = [
  'Hack Night', 'Robo Race', 'Intro to React Workshop', 'Cultural Fest Prelims', 'Guest Lecture: AI in Industry',
  'Inter-department Cricket', 'Photography Walk', 'Quiz League', 'Resume Workshop', 'Open Mic Evening',
  'Cloud Study Jam', 'Debate Championship', 'Circuit Design Contest', 'Startup Pitch Day', 'Blood Donation Camp',
  'Dance Showdown', 'Chess Open', 'Data Science Bootcamp', 'Drone Demo Day', 'Short Film Screening',
  'Linux Install Fest', 'Placement Talk', 'Football League', 'Tech Quiz'
];

// ---------------------------------------------------------------------------------------------
// Seeding
// ---------------------------------------------------------------------------------------------

async function wipeAll() {
  await Promise.all([
    Notification.deleteMany({}),
    CheckIn.deleteMany({}),
    Registration.deleteMany({}),
    Approval.deleteMany({}),
    Event.deleteMany({}),
    Club.deleteMany({}),
    Venue.deleteMany({}),
    User.deleteMany({})
  ]);
  // The audit log refuses deletes through Mongoose on purpose, so a dev reset uses the raw collection
  await AuditLog.collection.deleteMany({});
}

function buildUsers({ rng, passwordHash, studentCount, volunteerCount, now }) {
  const base = { passwordHash, isActive: true, createdAt: now, updatedAt: now };
  const counters = new Map();
  const usnFor = (department, year) => {
    const code = { CSE: 'CS', ECE: 'EC', EEE: 'EE', ME: 'ME', CIV: 'CV', AIML: 'AI', ISE: 'IS' }[department] || 'XX';
    const k = `${department}-${year}`;
    // CSE year 3 starts after 001 and 002, which belong to the two demo students
    const n = (counters.get(k) ?? (department === 'CSE' && year === 3 ? 2 : 0)) + 1;
    counters.set(k, n);
    return `2GI${25 - year}${code}${String(n).padStart(3, '0')}`;
  };

  const users = [
    { ...base, name: 'Admin User', email: 'admin@git.edu', role: ROLES.ADMIN },
    { ...base, name: 'Deputy Admin', email: 'admin2@git.edu', role: ROLES.ADMIN },
    ...FACULTY_LIST.map(([name, email, department]) => ({ ...base, name, email, role: ROLES.FACULTY, department })),
    { ...base, name: 'Student Organiser', email: 'organiser@students.git.edu', role: ROLES.STUDENT, department: 'CSE', year: 3, usn: '2GI22CS001' },
    { ...base, name: 'Sample Student', email: 'student@students.git.edu', role: ROLES.STUDENT, department: 'CSE', year: 3, usn: '2GI22CS002' }
  ];

  const used = new Set(users.map((u) => u.email));
  const makeStudent = (index, role) => {
    const group = rng.pick(ALL_GROUPS);
    const first = rng.pick(FIRST_NAMES);
    const last = rng.pick(LAST_NAMES);
    const email = `${first}.${last}${index}@students.git.edu`.toLowerCase();
    if (used.has(email)) throw new Error(`Duplicate generated email ${email}`);
    used.add(email);
    return {
      ...base,
      name: `${first} ${last}`,
      email,
      role,
      department: group.department,
      year: group.year,
      usn: usnFor(group.department, group.year)
    };
  };

  for (let i = 0; i < studentCount; i += 1) users.push(makeStudent(i + 1, ROLES.STUDENT));
  // Volunteer numbers start high so their emails can never collide with a student's
  for (let i = 0; i < volunteerCount; i += 1) users.push(makeStudent(100000 + i, ROLES.VOLUNTEER));
  return users;
}

function buildClubs({ rng, byEmail, students, faculty, admin, now }) {
  const active = [];
  const docs = CLUB_SPECS.map((spec) => {
    const organisers = spec.fixedOrganiser
      ? [byEmail.get(spec.fixedOrganiser)]
      : rng.sample(students, rng.int(1, 2));
    const coordinators = spec.fixedCoordinator
      ? [byEmail.get(spec.fixedCoordinator)]
      : rng.sample(faculty, rng.int(1, 2));
    const verified = [CLUB_STATUS.ACTIVE, CLUB_STATUS.SUSPENDED].includes(spec.status);
    const decided = [CLUB_STATUS.ACTIVE, CLUB_STATUS.REJECTED, CLUB_STATUS.SUSPENDED].includes(spec.status);
    const submittedAt = new Date(now.getTime() - rng.int(20, 90) * DAY);

    const doc = {
      _id: newId(),
      name: spec.name,
      description: spec.description,
      department: spec.department,
      createdBy: organisers[0]._id,
      organisers: organisers.map((o) => o._id),
      facultyCoordinators: coordinators.map((c) => ({
        name: c.name,
        email: c.email,
        verifiedAt: verified ? new Date(submittedAt.getTime() + 2 * DAY) : null
      })),
      status: spec.status,
      submittedAt,
      createdAt: submittedAt,
      updatedAt: submittedAt
    };
    if (decided) {
      doc.decision = {
        by: admin._id,
        at: new Date(submittedAt.getTime() + 2 * DAY),
        reason: spec.reason || 'Verified by the administration.'
      };
    }
    if (spec.status === CLUB_STATUS.SUSPENDED) {
      doc.suspendedAt = new Date(now.getTime() - 5 * DAY);
      doc.suspendReason = spec.reason;
    }
    if (spec.status === CLUB_STATUS.ACTIVE) active.push(doc);
    return doc;
  });
  return { docs, active };
}

/** Coordinator 1 decides first and wins; any other coordinator's request is superseded. */
function approvedFaculty({ event, club, rng, byEmail }) {
  return club.facultyCoordinators.map((c, i) => {
    const decidedAt = new Date(event.holdsSlotSince.getTime() + rng.int(3, 40) * HOUR);
    const first = i === 0;
    return {
      subjectType: 'event',
      subjectId: event._id,
      stage: APPROVAL_STAGE.FACULTY_EVENT,
      round: event.approvalRound,
      approverType: APPROVER_TYPE.FACULTY_EMAIL,
      approverEmail: c.email,
      approverUserId: byEmail.get(c.email)?._id,
      status: first ? APPROVAL_STATUS.APPROVED : APPROVAL_STATUS.SUPERSEDED,
      ...(first && { decision: APPROVAL_DECISION.APPROVE, comment: 'Approved.', decidedAt, decidedVia: 'console' }),
      createdAt: event.holdsSlotSince,
      updatedAt: first ? decidedAt : event.holdsSlotSince
    };
  });
}

function adminApproval({ event, admin, rng, status }) {
  const createdAt = new Date(event.holdsSlotSince.getTime() + 41 * HOUR);
  const doc = {
    subjectType: 'event',
    subjectId: event._id,
    stage: APPROVAL_STAGE.ADMIN_EVENT,
    round: event.approvalRound,
    approverType: APPROVER_TYPE.ADMIN_USER,
    status,
    createdAt,
    updatedAt: createdAt
  };
  if (status === APPROVAL_STATUS.APPROVED) {
    doc.approverUserId = admin._id;
    doc.approverEmail = admin.email;
    doc.decision = APPROVAL_DECISION.APPROVE;
    doc.comment = 'Approved.';
    doc.decidedAt = new Date(createdAt.getTime() + rng.int(2, 30) * HOUR);
    doc.decidedVia = 'console';
    doc.updatedAt = doc.decidedAt;
  }
  return doc;
}

function buildRegistrationsFor({ event, students, volunteerIds, rng, now, full, completed }) {
  const keys = new Set(event.audienceKeys);
  const eligible = rng.shuffle(students.filter((s) => keys.has(`${s.department}-${s.year}`)));

  const wanted = full
    ? event.seatLimit + rng.int(4, 12)
    : Math.round(event.seatLimit * (0.3 + rng.next() * 0.55));
  const registrants = eligible.slice(0, Math.min(wanted, eligible.length));
  const cancelledStudents = eligible.slice(registrants.length, registrants.length + rng.int(1, 3));

  const opens = event.registrationOpensAt.getTime();
  const closes = Math.min(event.start.getTime(), now.getTime());
  const registeredAt = () => new Date(opens + Math.floor(rng.next() * Math.max(closes - opens, 1)));

  const times = registrants.map(registeredAt).sort((a, b) => a - b);
  const registrations = [];
  const checkins = [];
  let confirmedCount = 0;

  registrants.forEach((student, i) => {
    const at = times[i];
    const confirmed = i < event.seatLimit;
    const reg = {
      _id: newId(),
      eventId: event._id,
      studentId: student._id,
      status: confirmed ? REGISTRATION_STATUS.CONFIRMED : REGISTRATION_STATUS.WAITLISTED,
      createdAt: at,
      updatedAt: at
    };
    if (confirmed) {
      confirmedCount += 1;
      reg.ticket = { ticketId: crypto.randomBytes(16).toString('hex'), issuedAt: at };
      if (completed) reg.ticketNotifiedAt = new Date(event.start.getTime() - 23 * HOUR);
    } else {
      reg.waitlistedAt = at;
    }
    registrations.push(reg);
  });

  for (const student of cancelledStudents) {
    const at = registeredAt();
    registrations.push({
      _id: newId(),
      eventId: event._id,
      studentId: student._id,
      status: REGISTRATION_STATUS.CANCELLED,
      cancelledAt: new Date(at.getTime() + 2 * HOUR),
      cancelReason: REGISTRATION_CANCEL_REASON.STUDENT,
      createdAt: at,
      updatedAt: at
    });
  }

  if (completed) {
    const scanners = volunteerIds.length ? volunteerIds : [event.createdBy];
    const confirmed = registrations.filter((r) => r.status === REGISTRATION_STATUS.CONFIRMED);
    const attended = confirmed.filter(() => rng.chance(0.82));

    for (const reg of attended) {
      const scannedAt = new Date(event.start.getTime() + rng.int(-25, 25) * MINUTE);
      const scannedBy = rng.pick(scanners);
      reg.checkedInAt = scannedAt;
      reg.checkedInBy = scannedBy;
      checkins.push({
        eventId: event._id,
        registrationId: reg._id,
        studentId: reg.studentId,
        scannedBy,
        scannedAt,
        result: CHECKIN_RESULT.OK,
        payloadFingerprint: fingerprint(`${reg.ticket.ticketId}:ok`)
      });
    }
    // A few rejected scans so the evaluation counts have something to show
    for (const reg of attended.slice(0, 2)) {
      checkins.push({
        eventId: event._id,
        registrationId: reg._id,
        studentId: reg.studentId,
        scannedBy: rng.pick(scanners),
        scannedAt: new Date(reg.checkedInAt.getTime() + 3 * MINUTE),
        result: CHECKIN_RESULT.ALREADY_USED,
        payloadFingerprint: fingerprint(`${reg.ticket.ticketId}:ok`)
      });
    }
    if (confirmed[0]) {
      checkins.push({
        eventId: event._id,
        registrationId: confirmed[0]._id,
        studentId: confirmed[0].studentId,
        scannedBy: rng.pick(scanners),
        scannedAt: new Date(event.start.getTime() - 3 * HOUR),
        result: CHECKIN_RESULT.OUTSIDE_WINDOW,
        payloadFingerprint: fingerprint(`${confirmed[0].ticket.ticketId}:early`)
      });
    }
    checkins.push({
      eventId: event._id,
      registrationId: null,
      studentId: null,
      scannedBy: rng.pick(scanners),
      scannedAt: new Date(event.start.getTime() + 5 * MINUTE),
      result: CHECKIN_RESULT.INVALID_SIGNATURE,
      payloadFingerprint: fingerprint(`forged:${event._id}`)
    });
  }

  return { registrations, checkins, confirmedCount };
}

/** Eight draft proposals, two per clash type, each built to trigger exactly that clash. */
function buildClashTests({ rng, booking, events, clubs, venues, now, createdByClub }) {
  const published = events.filter(
    (e) => e.status === EVENT_STATUS.PUBLISHED && e.start > new Date(now.getTime() + 2 * DAY)
  );
  const tests = [];
  const exactly = (types, type) => types.size === 1 && types.has(type);
  const smallestVenue = [...venues].sort((a, b) => a.capacity - b.capacity)[0];

  const attempt = (type, source) => {
    const duration = source.end - source.start;
    const otherClubs = clubs.filter((c) => String(c._id) !== String(source.clubId));
    const otherVenues = venues.filter((v) => String(v._id) !== String(source.venueId) && v.capacity >= source.seatLimit);
    if (otherClubs.length === 0 || otherVenues.length === 0) return null;
    const same = { start: source.start, end: source.end };

    for (let i = 0; i < 300; i += 1) {
      const group = rng.pick(ALL_GROUPS);
      let candidate;
      if (type === 'venue') {
        candidate = { ...same, venueId: source.venueId, clubId: rng.pick(otherClubs)._id, audienceKeys: [keyOf(group)] };
      } else if (type === 'organiser') {
        candidate = { ...same, venueId: rng.pick(otherVenues)._id, clubId: source.clubId, audienceKeys: [keyOf(group)] };
      } else if (type === 'audience') {
        candidate = {
          ...same,
          venueId: rng.pick(otherVenues)._id,
          clubId: rng.pick(otherClubs)._id,
          audienceKeys: [rng.pick(source.audienceKeys)]
        };
      } else {
        // capacity: a free slot in the smallest venue, with more seats than the room holds
        const clubId = rng.pick(clubs)._id;
        const slot = allocateSlot({
          rng, booking, now, clubId, audienceKeys: [keyOf(group)], venues: [smallestVenue],
          minCapacity: 0, durationMin: Math.max(60, Math.round(duration / MINUTE)), dayRange: [2, 50]
        });
        if (!slot) continue;
        candidate = {
          venueId: slot.venue._id,
          clubId,
          audienceKeys: [keyOf(group)],
          start: slot.start,
          end: slot.end,
          oversize: slot.venue.capacity + 40
        };
      }
      const types = booking.conflicts(candidate);
      if (type === 'capacity' ? types.size === 0 : exactly(types, type)) return candidate;
    }
    return null;
  };

  for (const type of ['venue', 'organiser', 'audience', 'capacity']) {
    let made = 0;
    for (const source of rng.shuffle(published)) {
      if (made === 2) break;
      const c = attempt(type, source);
      if (!c) continue;
      const seatLimit = c.oversize || Math.min(source.seatLimit, 50);
      tests.push({
        _id: newId(),
        clubId: c.clubId,
        createdBy: createdByClub.get(String(c.clubId)),
        title: `[Clash test: ${type}] ${source.title}`,
        description: `Injected proposal for the clash evaluation. It should be caught as a ${type} clash.`,
        type: rng.pick(EVENT_TYPES),
        venueId: c.venueId,
        start: c.start,
        end: c.end,
        audience: c.audienceKeys.map((k) => ({ department: k.split('-')[0], year: Number(k.split('-')[1]) })),
        audienceKeys: c.audienceKeys,
        expectedTurnout: seatLimit,
        seatLimit,
        budget: 0,
        status: EVENT_STATUS.DRAFT,
        approvalRound: 1,
        expectedClash: type
      });
      made += 1;
    }
  }
  return tests;
}

export const simulationService = {
  /**
   * Generates simulated campus data (brain.md Section 15). The same `seed` gives the same campus.
   * Bulk data is written straight to the models for speed. It is valid by construction: every
   * event is placed with the venue, organiser and audience rules the clash engine enforces, and
   * seat counters are derived from the registrations that are written.
   */
  async seedCampusData({ reset = false, seed = DEFAULT_SEED, students: studentCount = 500 } = {}) {
    assertNotProduction();
    if (!Number.isInteger(seed) || seed < 0) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'seed must be a non-negative integer.');
    }
    if (!Number.isInteger(studentCount) || studentCount < 50 || studentCount > 5000) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'students must be between 50 and 5000.');
    }

    if (reset) {
      await wipeAll();
    } else if ((await User.countDocuments()) > 0) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        409,
        'The database already has data. Run the seed again with reset set to true to replace it.'
      );
    }

    const started = performance.now();
    const rng = makeRng(seed);
    const now = clockService.now();
    const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 12);

    // People
    const users = await User.insertMany(buildUsers({ rng, passwordHash, studentCount, volunteerCount: 12, now }));
    const byEmail = new Map(users.map((u) => [u.email, u]));
    const admin = byEmail.get('admin@git.edu');
    const faculty = users.filter((u) => u.role === ROLES.FACULTY);
    const students = users.filter((u) => u.role === ROLES.STUDENT);
    const volunteers = users.filter((u) => u.role === ROLES.VOLUNTEER);

    // Venues and clubs
    const venues = await Venue.insertMany(
      VENUE_LIST.map(([name, building, capacity, facilities]) => ({ name, building, capacity, facilities, isActive: true }))
    );
    const { docs: clubDocs, active: activeClubs } = buildClubs({ rng, byEmail, students, faculty, admin, now });
    const clubs = await Club.insertMany(clubDocs);
    const clubById = new Map(clubs.map((c) => [String(c._id), c]));
    const createdByClub = new Map(clubs.map((c) => [String(c._id), c.createdBy]));

    // Events
    const plan = [
      ...Array(10).fill(EVENT_STATUS.COMPLETED),
      ...Array(14).fill(EVENT_STATUS.PUBLISHED),
      ...Array(6).fill(EVENT_STATUS.FACULTY_REVIEW),
      ...Array(4).fill(EVENT_STATUS.ADMIN_REVIEW),
      ...Array(4).fill(EVENT_STATUS.DRAFT),
      ...Array(3).fill(EVENT_STATUS.REJECTED),
      ...Array(2).fill(EVENT_STATUS.CANCELLED)
    ];
    const dayRanges = {
      [EVENT_STATUS.COMPLETED]: [-45, -1],
      [EVENT_STATUS.PUBLISHED]: [1, 50],
      [EVENT_STATUS.FACULTY_REVIEW]: [3, 40],
      [EVENT_STATUS.ADMIN_REVIEW]: [3, 40],
      [EVENT_STATUS.DRAFT]: [1, 60],
      [EVENT_STATUS.REJECTED]: [1, 40],
      [EVENT_STATUS.CANCELLED]: [1, 40]
    };

    const booking = createBooking();
    const eventDocs = [];
    const approvalDocs = [];
    const registrationDocs = [];
    const checkinDocs = [];
    const used = { fullPublished: 0, fullCompleted: 0, adminPublished: 0, overdueReview: 0 };
    const volunteerPool = volunteers.map((v) => v._id);

    for (let i = 0; i < plan.length; i += 1) {
      const status = plan[i];
      const club = activeClubs[i % activeClubs.length];
      const clubDoc = clubById.get(String(club._id));

      // A few events are deliberately full (so they build a waitlist) or need the admin step
      let full = false;
      if (status === EVENT_STATUS.PUBLISHED && used.fullPublished < 3) {
        used.fullPublished += 1;
        full = true;
      } else if (status === EVENT_STATUS.COMPLETED && used.fullCompleted < 2) {
        used.fullCompleted += 1;
        full = true;
      }
      let needsAdmin = status === EVENT_STATUS.ADMIN_REVIEW;
      if (status === EVENT_STATUS.PUBLISHED && used.adminPublished < 3) {
        used.adminPublished += 1;
        needsAdmin = true;
      }
      const externalGuests = needsAdmin && rng.chance(0.4);
      const budget = needsAdmin && !externalGuests ? rng.int(12, 45) * 1000 : rng.int(0, 9) * 1000;

      const audienceGroups = rng.sample(ALL_GROUPS, full ? 4 : rng.int(1, 3));
      const audienceKeys = audienceGroups.map(keyOf);
      const seatLimit = full ? rng.int(18, 30) : rng.pick([40, 60, 80, 100, 120, 150, 200]);
      const durationMin = rng.pick([60, 90, 120, 180, 240]);

      const slot = allocateSlot({
        rng, booking, now, clubId: club._id, audienceKeys, venues, minCapacity: seatLimit, durationMin,
        dayRange: dayRanges[status]
      });
      if (!slot) throw new Error(`Could not place a ${status} event without a clash. Try a different seed.`);
      booking.add({ venueId: slot.venue._id, clubId: club._id, audienceKeys, start: slot.start, end: slot.end });

      // When the event entered a slot-holding status
      let holdsSlotSince = null;
      if (status === EVENT_STATUS.FACULTY_REVIEW) {
        // Two proposals have waited past the escalation window, so the escalation job has work to do
        const overdue = used.overdueReview < 2;
        if (overdue) used.overdueReview += 1;
        holdsSlotSince = new Date(now.getTime() - (overdue ? rng.int(50, 60) : rng.int(2, 40)) * HOUR);
      } else if (status === EVENT_STATUS.ADMIN_REVIEW) {
        holdsSlotSince = new Date(now.getTime() - rng.int(60, 150) * HOUR);
      } else if (status === EVENT_STATUS.COMPLETED) {
        holdsSlotSince = new Date(slot.start.getTime() - rng.int(10, 25) * DAY);
      } else if (status !== EVENT_STATUS.DRAFT) {
        holdsSlotSince = new Date(Math.min(now.getTime() - 3 * DAY, slot.start.getTime() - 5 * DAY) - rng.int(0, 10) * DAY);
      }
      const submitted = status !== EVENT_STATUS.DRAFT;

      const baseTitle = EVENT_TITLES[i % EVENT_TITLES.length];
      const event = {
        _id: newId(),
        clubId: club._id,
        createdBy: club.organisers[0],
        title: i >= EVENT_TITLES.length ? `${baseTitle} - Round 2` : baseTitle,
        description: `${baseTitle} organised by ${club.name}.`,
        type: rng.pick(EVENT_TYPES),
        venueId: slot.venue._id,
        start: slot.start,
        end: slot.end,
        audience: audienceGroups,
        audienceKeys,
        expectedTurnout: Math.round(seatLimit * 0.9),
        seatLimit,
        budget,
        externalGuests,
        ...(externalGuests && { guestDetails: 'Industry speaker from a partner company.' }),
        status,
        requiresAdminApproval: needsAdmin,
        holdsSlotSince,
        approvalRound: submitted ? 2 : 1,
        volunteers: rng.sample(volunteerPool, 2),
        createdAt: new Date((holdsSlotSince || now).getTime() - 2 * DAY),
        updatedAt: holdsSlotSince || now
      };

      const everPublished = [EVENT_STATUS.PUBLISHED, EVENT_STATUS.COMPLETED, EVENT_STATUS.CANCELLED].includes(status);
      if (everPublished) {
        const facultyDocs = approvedFaculty({ event, club: clubDoc, rng, byEmail });
        approvalDocs.push(...facultyDocs);
        let publishedAt = facultyDocs[0].decidedAt;
        if (needsAdmin) {
          const adminDoc = adminApproval({ event, admin, rng, status: APPROVAL_STATUS.APPROVED });
          approvalDocs.push(adminDoc);
          publishedAt = adminDoc.decidedAt;
        }
        event.publishedAt = publishedAt;
        event.registrationOpensAt = publishedAt;
        event.registrationClosesAt = slot.start;
      }

      if (status === EVENT_STATUS.FACULTY_REVIEW) {
        const ageHours = (now - holdsSlotSince) / HOUR;
        const reminderCount = ageHours > TUNABLE.ESCALATION_HOURS - 3 ? 0 : Math.floor(ageHours / TUNABLE.ESCALATION_HOURS);
        for (const co of clubDoc.facultyCoordinators) {
          approvalDocs.push({
            subjectType: 'event',
            subjectId: event._id,
            stage: APPROVAL_STAGE.FACULTY_EVENT,
            round: event.approvalRound,
            approverType: APPROVER_TYPE.FACULTY_EMAIL,
            approverEmail: co.email,
            approverUserId: byEmail.get(co.email)?._id,
            status: APPROVAL_STATUS.PENDING,
            reminderCount,
            createdAt: holdsSlotSince,
            updatedAt: holdsSlotSince
          });
        }
      }

      if (status === EVENT_STATUS.ADMIN_REVIEW) {
        approvalDocs.push(...approvedFaculty({ event, club: clubDoc, rng, byEmail }));
        approvalDocs.push(adminApproval({ event, admin, rng, status: APPROVAL_STATUS.PENDING }));
      }

      if (status === EVENT_STATUS.REJECTED) {
        const co = clubDoc.facultyCoordinators[0];
        const coordinatorUser = byEmail.get(co.email);
        const decidedAt = new Date(holdsSlotSince.getTime() + rng.int(5, 40) * HOUR);
        const comment = 'The budget and schedule need more detail.';
        approvalDocs.push({
          subjectType: 'event',
          subjectId: event._id,
          stage: APPROVAL_STAGE.FACULTY_EVENT,
          round: event.approvalRound,
          approverType: APPROVER_TYPE.FACULTY_EMAIL,
          approverEmail: co.email,
          approverUserId: coordinatorUser?._id,
          status: APPROVAL_STATUS.REJECTED,
          decision: APPROVAL_DECISION.REJECT,
          comment,
          decidedAt,
          decidedVia: 'console',
          createdAt: holdsSlotSince,
          updatedAt: decidedAt
        });
        event.lastFeedback = { by: coordinatorUser?._id, comment, at: decidedAt };
      }

      if (status === EVENT_STATUS.PUBLISHED || status === EVENT_STATUS.COMPLETED) {
        const { registrations, checkins, confirmedCount } = buildRegistrationsFor({
          event, students, volunteerIds: event.volunteers, rng, now, full, completed: status === EVENT_STATUS.COMPLETED
        });
        registrationDocs.push(...registrations);
        checkinDocs.push(...checkins);
        event.seatsLeft = event.seatLimit - confirmedCount;
        if (status === EVENT_STATUS.COMPLETED) {
          event.completedAt = new Date(slot.end.getTime() + rng.int(1, 14) * MINUTE);
        }
      }

      if (status === EVENT_STATUS.CANCELLED) {
        event.cancelledAt = new Date(now.getTime() - rng.int(1, 5) * DAY);
        event.cancelReason = 'Venue unavailable due to maintenance.';
        event.seatsLeft = event.seatLimit;
        const eligible = students.filter((s) => audienceKeys.includes(`${s.department}-${s.year}`));
        for (const s of rng.sample(eligible, Math.min(eligible.length, rng.int(6, 12)))) {
          registrationDocs.push({
            _id: newId(),
            eventId: event._id,
            studentId: s._id,
            status: REGISTRATION_STATUS.CANCELLED,
            cancelledAt: event.cancelledAt,
            cancelReason: REGISTRATION_CANCEL_REASON.EVENT_CANCELLED,
            createdAt: event.publishedAt,
            updatedAt: event.cancelledAt
          });
        }
      }

      eventDocs.push(event);
    }

    // Injected clashes for the clash evaluation. Drafts never hold a slot, so they cannot break the base data.
    const clashTests = buildClashTests({ rng, booking, events: eventDocs, clubs: activeClubs, venues, now, createdByClub });
    const injectedClashes = clashTests.map((t) => ({ eventId: t._id, title: t.title, expected: t.expectedClash }));
    for (const t of clashTests) delete t.expectedClash;
    eventDocs.push(...clashTests);

    await Event.insertMany(eventDocs);
    await Approval.insertMany(approvalDocs);
    await Registration.insertMany(registrationDocs);
    await CheckIn.insertMany(checkinDocs);

    const summary = {
      seed,
      users: users.length,
      students: students.length,
      faculty: faculty.length,
      admins: users.filter((u) => u.role === ROLES.ADMIN).length,
      volunteers: volunteers.length,
      venues: venues.length,
      clubs: clubs.length,
      events: eventDocs.length,
      eventsByStatus: eventDocs.reduce((acc, e) => ({ ...acc, [e.status]: (acc[e.status] || 0) + 1 }), {}),
      registrations: registrationDocs.length,
      approvals: approvalDocs.length,
      checkIns: checkinDocs.length,
      injectedClashes,
      loginPassword: DEFAULT_PASSWORD,
      demoAccounts: ['admin@git.edu', 'faculty@git.edu', 'organiser@students.git.edu', 'student@students.git.edu'],
      tookMs: Math.round(performance.now() - started),
      ...(reset && { note: 'All data was replaced. Sign in again, because your old session belongs to a deleted account.' })
    };
    logger.info({ ...summary, injectedClashes: injectedClashes.length }, 'Campus simulation seeded');
    return summary;
  },

  /**
   * Fires `requests` registrations at one published event with up to `concurrency` in flight,
   * then checks that no seat was sold twice (brain.md 14.3, "No overbooking at 100 requests").
   * Uses throwaway students and, unless `keep` is true, removes everything it created afterwards.
   * Emails are suppressed for the run so simulated addresses are never mailed.
   */
  async simulateConcurrentRegistrations({ eventId, requests = 100, concurrency = 100, runs = 1, doubleClick = false, keep = false }) {
    assertNotProduction();
    const event = await Event.findById(eventId);
    if (!event) throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    if (event.status !== EVENT_STATUS.PUBLISHED) {
      throw new AppError(ERROR_CODES.EVENT_NOT_OPEN, 409, 'The event must be published to simulate registrations.');
    }
    const [department, yearText] = event.audienceKeys[0].split('-');
    const year = Number(yearText);

    const originalSend = notifierService.sendEmail;
    let emailsSuppressed = 0;
    notifierService.sendEmail = async () => {
      emailsSuppressed += 1;
      return { success: true, simulated: true };
    };

    const results = [];
    try {
      for (let run = 1; run <= runs; run += 1) {
        const runTag = crypto.randomBytes(4).toString('hex');
        const before = await Event.findById(event._id).select('seatsLeft seatLimit');
        const simUsers = await User.insertMany(
          Array.from({ length: requests }, (_, i) => ({
            name: `Sim Student ${i + 1}`,
            email: `sim-${runTag}-${i + 1}@students.git.edu`,
            passwordHash: '!simulated-account-cannot-log-in',
            role: ROLES.STUDENT,
            department,
            year
          }))
        );
        const simIds = simUsers.map((u) => u._id);

        const outcomes = { confirmed: 0, waitlisted: 0 };
        const rejected = {};
        const jobs = simUsers.flatMap((u) => (doubleClick ? [u, u] : [u]));
        let cursor = 0;

        const t0 = performance.now();
        const worker = async () => {
          while (cursor < jobs.length) {
            const user = jobs[cursor];
            cursor += 1;
            try {
              const r = await registrationService.registerForEvent(event._id, user, {});
              outcomes[r.outcome] += 1;
            } catch (err) {
              const code = err.code || err.message;
              rejected[code] = (rejected[code] || 0) + 1;
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
        const ms = Math.round(performance.now() - t0);

        const after = await Event.findById(event._id).select('seatsLeft seatLimit');
        const confirmedTotal = await Registration.countDocuments({ eventId: event._id, status: REGISTRATION_STATUS.CONFIRMED });
        const duplicates = await Registration.aggregate([
          {
            $match: {
              eventId: event._id,
              studentId: { $in: simIds },
              status: { $in: [REGISTRATION_STATUS.CONFIRMED, REGISTRATION_STATUS.WAITLISTED] }
            }
          },
          { $group: { _id: '$studentId', n: { $sum: 1 } } },
          { $match: { n: { $gt: 1 } } }
        ]);

        const expectedConfirmed = Math.min(requests, Math.max(before.seatsLeft, 0));
        results.push({
          run,
          requests: jobs.length,
          confirmed: outcomes.confirmed,
          waitlisted: outcomes.waitlisted,
          rejected,
          seatsLeftBefore: before.seatsLeft,
          seatsLeftAfter: after.seatsLeft,
          overbooked: Math.max(0, confirmedTotal - after.seatLimit),
          seatsLeftNegative: after.seatsLeft < 0,
          counterConsistent: after.seatsLeft === after.seatLimit - confirmedTotal,
          studentsWithDuplicateRegistrations: duplicates.length,
          matchesExpectedConfirmed: outcomes.confirmed === expectedConfirmed,
          ms
        });

        if (!keep) {
          await Registration.deleteMany({ studentId: { $in: simIds } });
          await Notification.deleteMany({ userId: { $in: simIds } });
          await User.deleteMany({ _id: { $in: simIds } });
          const remaining = await Registration.countDocuments({ eventId: event._id, status: REGISTRATION_STATUS.CONFIRMED });
          await Event.updateOne({ _id: event._id }, { $set: { seatsLeft: after.seatLimit - remaining } });
        }
      }
    } finally {
      notifierService.sendEmail = originalSend;
    }

    return {
      eventId: event._id,
      seatLimit: event.seatLimit,
      requestsPerRun: requests,
      concurrency,
      runs,
      doubleClick,
      cleanedUp: !keep,
      emailsSuppressed,
      results,
      summary: {
        overbookedTotal: results.reduce((sum, r) => sum + r.overbooked, 0),
        anySeatsLeftNegative: results.some((r) => r.seatsLeftNegative),
        allCountersConsistent: results.every((r) => r.counterConsistent),
        allMatchExpectation: results.every((r) => r.matchesExpectedConfirmed),
        anyDuplicateRegistration: results.some((r) => r.studentsWithDuplicateRegistrations > 0)
      },
      note: 'Seat allocation is serialised inside this server process, so this verifies one running instance. Audit entries from the run stay, because the audit log is append-only.'
    };
  }
};
