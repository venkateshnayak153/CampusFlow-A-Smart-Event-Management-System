// Fictional sample data. Dates are relative to the moment of seeding so "upcoming" stays upcoming.
import { DEMO_PASSWORD, LIVE_EVENT_ID, demoId as id } from './accounts.js'
import { dateKey, toIso } from '../utils/format.js'
import { posterFor } from './posters.js'

const HOUR = 3600000
const DAY = 24 * HOUR

export function createSeed(now = Date.now()) {
  const iso = (t) => new Date(t).toISOString()
  const ago = (days) => iso(now - days * DAY)
  /** An IST wall-clock time `days` from today. */
  const at = (days, time) => toIso(dateKey(now + days * DAY), time)

  const person = (n, name, email, role, extra = {}) => ({
    _id: id(n), name, email, password: DEMO_PASSWORD, role, isActive: true, createdAt: ago(120), ...extra,
  })
  const student = id(0x101)
  const organiser = id(0x102)
  const faculty = id(0x103)
  const admin = id(0x104)
  const users = [
    person(0x101, 'Aarav Sharma', 'student@campusflow.demo', 'student', { department: 'CSE', year: 3, usn: 'DEMO23CS001' }),
    person(0x102, 'Priya Nair', 'organiser@campusflow.demo', 'student', { department: 'CSE', year: 3, usn: 'DEMO23CS014' }),
    person(0x103, 'Dr. Meera Kulkarni', 'faculty@campusflow.demo', 'faculty', { department: 'CSE' }),
    person(0x104, 'Rohan Desai', 'admin@campusflow.demo', 'admin'),
  ]
  const names = ['Ananya Rao', 'Vikram Patil', 'Sneha Iyer', 'Karan Mehta', 'Divya Shetty', 'Arjun Hegde', 'Neha Joshi', 'Rahul Naik',
    'Isha Verma', 'Aditya Bhat', 'Pooja Reddy', 'Siddharth Jain', 'Kavya Menon', 'Nikhil Gowda', 'Riya Kapoor', 'Manoj Pai',
    'Tanvi Deshpande', 'Varun Shenoy', 'Shreya Das', 'Akash Kamath', 'Lakshmi Prasad', 'Faizan Ali', 'Gauri Sawant', 'Joel Mathew']
  const departments = ['CSE', 'ECE', 'ISE', 'AIML', 'ME']
  names.forEach((name, i) => users.push(person(0x120 + i, name, `${name.toLowerCase().replace(/ /g, '.')}@campusflow.demo`, 'student', {
    department: departments[i % departments.length], year: (i % 4) + 1, usn: `DEMO23XX${String(i + 20).padStart(3, '0')}`,
  })))
  const crowd = users.slice(4).map((u) => u._id)

  const coordinator = { name: 'Dr. Meera Kulkarni', email: 'faculty@campusflow.demo', verified: true }
  const club = (n, name, description, status, organisers, extra = {}) => ({
    _id: id(n), name, description, status, organisers, facultyCoordinators: [coordinator], department: 'CSE',
    createdAt: ago(90), submittedAt: ago(90), resubmitCount: 0, ...extra,
  })
  const [coding, cultural, sports, ecell] = [id(0x201), id(0x202), id(0x203), id(0x204)]
  const clubs = [
    club(0x201, 'Coding Club', 'Hackathons, contests and peer-led programming sessions.', 'active', [organiser]),
    club(0x202, 'Cultural Committee', 'Music, dance, theatre and the annual fest.', 'active', [crowd[0]]),
    club(0x203, 'Sports Council', 'Inter-department tournaments and fitness events.', 'active', [crowd[1]]),
    club(0x204, 'Entrepreneurship Cell', 'Talks, mentoring and startup competitions.', 'active', [crowd[2]]),
    club(0x205, 'Robotics Society', 'Build robots and compete in design challenges.', 'submitted', [crowd[3]], { createdAt: ago(3), submittedAt: ago(3) }),
    club(0x206, 'Photography Circle', 'Photo walks, workshops and campus exhibitions.', 'admin_review', [crowd[4]], { createdAt: ago(6), submittedAt: ago(6) }),
  ]

  const venue = (n, name, building, capacity, facilities) => ({ _id: id(n), name, building, capacity, facilities, isActive: true })
  const venues = [
    venue(0x301, 'Main Auditorium', 'Admin Block', 600, ['Stage', 'Sound system', 'Projector']),
    venue(0x302, 'Seminar Hall A', 'Academic Block', 150, ['Projector', 'Wi-Fi']),
    venue(0x303, 'Computer Lab 3', 'CSE Block', 80, ['Computers', 'Wi-Fi']),
    venue(0x304, 'Sports Ground', 'North Campus', 800, ['Floodlights']),
  ]
  const [auditorium, hall, lab, ground] = venues.map((v) => v._id)

  const everyone = ['CSE', 'ECE', 'EEE', 'ME', 'CIV', 'AIML', 'ISE'].flatMap((department) => [1, 2, 3, 4].map((year) => ({ department, year })))
  const events = []
  const registrations = []
  let nextRegistration = 0x1001
  const addRegistration = (eventId, studentId, status, createdDaysAgo, extra = {}) => {
    registrations.push({ _id: id(extra.n || nextRegistration++), eventId, studentId, status, createdAt: ago(createdDaysAgo), checkedInAt: extra.checkedInAt || null })
  }
  const event = (n, o) => {
    const { day, from, to, confirmed = 0, waitlisted = 0, attended = 0, mine, startIso, endIso, ...rest } = o
    const record = {
      _id: id(n), createdBy: organiser, volunteers: [], audience: everyone, budget: 5000, externalGuests: false, guestDetails: '',
      eligibility: 'Open to all departments and years.', rules: 'Carry your college ID card.\nArrive 15 minutes before the start time.\nShow your QR ticket at the entrance.',
      requiredResources: 'Projector, Wi-Fi and two volunteers.', createdAt: ago(20), updatedAt: ago(20),
      start: startIso || at(day, from), end: endIso || at(day, to), ...rest,
    }
    record.audienceKeys = record.audience.map((a) => `${a.department}-${a.year}`)
    record.posterUrl = posterFor(record.title, record.type)
    // Seeded students fill the seats; `mine` is the demo student's own registration status.
    const open = ['published', 'completed'].includes(record.status)
    const others = confirmed - (mine === 'confirmed' ? 1 : 0)
    for (let i = 0; i < others; i += 1) {
      const came = i < attended
      addRegistration(record._id, crowd[i % crowd.length], 'confirmed', 1 + ((i * 7) % 12), came ? { checkedInAt: record.start } : {})
    }
    for (let i = 0; i < waitlisted; i += 1) addRegistration(record._id, crowd[(others + i) % crowd.length], 'waitlisted', 1)
    if (mine) addRegistration(record._id, student, mine, 2, record.status === 'completed' ? { checkedInAt: record.start } : {})
    record.seatsLeft = open ? record.seatLimit - confirmed : undefined
    events.push(record)
  }

  event(0x401, { clubId: coding, title: 'Technical Hackathon', type: 'competition', status: 'published', venueId: lab, day: 12, from: '09:00', to: '18:00', seatLimit: 60, expectedTurnout: 60, confirmed: 22, mine: 'confirmed',
    description: 'A one-day hackathon. Teams of up to four build a working prototype for a campus problem and demo it to a panel.' })
  event(0x402, { clubId: cultural, createdBy: crowd[0], title: 'Annual Cultural Fest', type: 'fest', status: 'published', venueId: auditorium, day: 20, from: '10:00', to: '19:00', seatLimit: 500, expectedTurnout: 450, confirmed: 24,
    description: 'A full day of music, dance, theatre and art from every department.' })
  event(0x403, { clubId: coding, title: 'AI and Machine Learning Workshop', type: 'workshop', status: 'published', venueId: hall, day: 4, from: '10:00', to: '13:00', seatLimit: 40, expectedTurnout: 40, confirmed: 18, mine: 'confirmed',
    description: 'A hands-on introduction to training and evaluating your first machine learning models. Bring a laptop.' })
  event(0x404, { clubId: coding, title: 'Coding Competition', type: 'competition', status: 'published', venueId: lab, day: 8, from: '14:00', to: '17:00', seatLimit: 20, expectedTurnout: 20, confirmed: 20, waitlisted: 3,
    description: 'An individual contest with algorithmic problems of increasing difficulty. All seats are taken, so new sign-ups join the waitlist.' })
  event(0x405, { clubId: ecell, createdBy: crowd[2], title: 'Entrepreneurship Seminar', type: 'seminar', status: 'published', venueId: hall, day: 15, from: '14:00', to: '16:30', seatLimit: 150, expectedTurnout: 120, confirmed: 14,
    description: 'Student founders and mentors share how an idea becomes a first product.' })
  event(0x406, { clubId: sports, createdBy: crowd[1], title: 'Sports Tournament', type: 'sports', status: 'published', venueId: ground, day: 26, from: '08:00', to: '17:00', seatLimit: 300, expectedTurnout: 250, confirmed: 19,
    description: 'Inter-department football, volleyball and athletics.' })

  event(LIVE_EVENT_ID && 0x410, { clubId: coding, title: 'Open Source Meetup (live demo)', type: 'other', status: 'published', venueId: hall, startIso: iso(now - HOUR / 2), endIso: iso(now + 5 * HOUR), seatLimit: 30, expectedTurnout: 30,
    description: 'A meetup in progress, provided so that you can try the QR scanner.' })
  addRegistration(id(0x410), crowd[5], 'confirmed', 2, { n: 0x1f01 })
  addRegistration(id(0x410), crowd[6], 'confirmed', 2, { n: 0x1f02, checkedInAt: iso(now - HOUR / 4) })
  events[events.length - 1].seatsLeft = 28

  event(0x407, { clubId: coding, title: 'Git and GitHub Bootcamp', type: 'workshop', status: 'completed', venueId: lab, day: -14, from: '10:00', to: '13:00', seatLimit: 30, expectedTurnout: 30, confirmed: 24, attended: 19, mine: 'confirmed', completedAt: ago(14),
    description: 'Version control basics through pairing exercises.' })
  event(0x408, { clubId: coding, title: 'Cloud Computing Talk', type: 'seminar', status: 'cancelled', venueId: hall, day: 6, from: '15:00', to: '16:00', seatLimit: 100, expectedTurnout: 60, cancelReason: 'The speaker is unavailable.',
    description: 'An overview of deploying student projects.' })
  registrations.push({ _id: id(0x1f10), eventId: id(0x408), studentId: student, status: 'cancelled', createdAt: ago(5), checkedInAt: null })

  event(0x409, { clubId: coding, title: 'Web Development Sprint', type: 'workshop', status: 'draft', venueId: lab, day: 30, from: '10:00', to: '16:00', seatLimit: 50, expectedTurnout: 45,
    description: 'Build and publish a portfolio site in a day.' })
  event(0x40a, { clubId: coding, title: 'Cybersecurity Awareness Session', type: 'seminar', status: 'faculty_review', venueId: hall, day: 18, from: '10:00', to: '12:00', seatLimit: 120, expectedTurnout: 100, updatedAt: ago(1),
    description: 'Practical habits for keeping accounts and devices safe.' })
  event(0x40b, { clubId: coding, title: 'Industry Tech Conclave', type: 'seminar', status: 'faculty_review', venueId: auditorium, day: 34, from: '09:30', to: '16:00', seatLimit: 400, expectedTurnout: 350, budget: 25000, externalGuests: true, guestDetails: 'Three invited industry speakers.', updatedAt: ago(2),
    description: 'Talks and a panel with invited engineers.' })
  event(0x40c, { clubId: coding, title: 'Overnight Gaming Marathon', type: 'other', status: 'rejected', venueId: lab, day: 24, from: '10:00', to: '20:00', seatLimit: 60, expectedTurnout: 60,
    lastFeedback: { comment: 'The lab cannot be reserved for non-academic gaming.', at: ago(4) }, description: 'A LAN gaming event.' })

  const approval = (n, eventId, status, createdDaysAgo, extra = {}) => ({
    _id: id(n), subjectType: 'event', subjectId: id(eventId), stage: 'faculty_event', approverEmail: coordinator.email,
    status, createdAt: ago(createdDaysAgo), decidedAt: null, comment: '', reminderCount: 0, token: `demo-approval-${n.toString(16)}`, ...extra,
  })
  const approvals = [
    approval(0x501, 0x40a, 'pending', 1),
    approval(0x502, 0x40b, 'pending', 2),
    approval(0x503, 0x401, 'approved', 18, { decidedAt: ago(16), comment: 'Well planned. Approved.' }),
    approval(0x504, 0x403, 'approved', 14, { decidedAt: ago(13) }),
    approval(0x505, 0x40c, 'rejected', 5, { decidedAt: ago(4), comment: 'The lab cannot be reserved for non-academic gaming.' }),
  ]

  const note = (n, userId, type, title, message, eventId, daysAgo, read = false) => ({
    id: id(n), userId, type, title, message, eventId: eventId ? id(eventId) : null, read, createdAt: ago(daysAgo),
  })
  const notifications = [
    note(0x601, student, 'registration_confirmed', 'Registration confirmed', 'You are registered for the Technical Hackathon.', 0x401, 0.1),
    note(0x602, student, 'ticket_ready', 'Your ticket is available', 'Open QR Tickets to view your workshop ticket.', 0x403, 0.3),
    note(0x603, student, 'event_reminder', 'Event reminder', 'The AI and Machine Learning Workshop is coming up.', 0x403, 1),
    note(0x604, student, 'event_cancelled', 'Event cancelled', 'Cloud Computing Talk has been cancelled.', 0x408, 3, true),
    note(0x605, organiser, 'event_rejected', 'Event rejected', 'Overnight Gaming Marathon was not approved.', 0x40c, 4),
    note(0x606, organiser, 'event_approved', 'Event approved', 'Technical Hackathon is now published.', 0x401, 16, true),
    note(0x607, faculty, 'event_reminder', 'Proposal awaiting review', 'Cybersecurity Awareness Session needs your decision.', 0x40a, 0.5),
    note(0x608, admin, 'event_reminder', 'Clubs awaiting verification', 'Two clubs are waiting for review.', null, 0.5),
  ]

  const log = (n, action, actorLabel, entityType, entityId, daysAgo, after) => ({
    _id: id(n), actorLabel, action, entityType, entityId, after: after || null, createdAt: ago(daysAgo),
  })
  const audit = [
    log(0x701, 'CLUB_SUBMITTED', 'karan.mehta@campusflow.demo', 'club', id(0x205), 3, { name: 'Robotics Society' }),
    log(0x702, 'APPROVAL_DECIDED', 'faculty@campusflow.demo', 'event', id(0x40c), 4, { title: 'Overnight Gaming Marathon', status: 'rejected' }),
    log(0x703, 'EVENT_PUBLISHED', 'faculty@campusflow.demo', 'event', id(0x401), 16, { title: 'Technical Hackathon', status: 'published' }),
    log(0x704, 'USER_LOGIN', 'admin@campusflow.demo', 'user', admin, 0.2),
  ]

  return { users, clubs, venues, events, registrations, approvals, notifications, audit, nextId: 0x10000, faculty }
}
