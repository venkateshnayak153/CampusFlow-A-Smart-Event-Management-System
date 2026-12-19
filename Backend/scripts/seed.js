// Creates sample accounts, venues and one verified club so the app can be used straight away.
// Safe to run again: existing records are left alone. Never run this against production data.
import bcrypt from 'bcrypt';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Venue } from '../src/models/Venue.js';
import { Club } from '../src/models/Club.js';
import { env } from '../src/config/env.js';

if (env.NODE_ENV === 'production') {
  console.error('Refusing to seed in production.');
  process.exit(1);
}

const PASSWORD = 'Demo@12345';
const hash = await bcrypt.hash(PASSWORD, 12);

const people = [
  { name: 'Admin User', email: 'admin@git.edu', role: 'admin' },
  { name: 'Dr. Faculty Coordinator', email: 'faculty@git.edu', role: 'faculty', department: 'CSE' },
  { name: 'Student Organiser', email: 'organiser@students.git.edu', role: 'student', department: 'CSE', year: 3, usn: '2GI22CS001' },
  { name: 'Sample Student', email: 'student@students.git.edu', role: 'student', department: 'CSE', year: 3, usn: '2GI22CS002' }
];

const venues = [
  { name: 'Main Auditorium', building: 'Admin Block', capacity: 500, facilities: ['projector', 'sound system'] },
  { name: 'Seminar Hall 1', building: 'CSE Block', capacity: 120, facilities: ['projector'] },
  { name: 'Open Air Theatre', building: 'Campus Ground', capacity: 800, facilities: ['stage'] }
];

await connectDB();
try {
  const users = {};
  for (const p of people) {
    users[p.email] = (await User.findOne({ email: p.email })) || (await User.create({ ...p, passwordHash: hash }));
  }
  for (const v of venues) {
    if (!(await Venue.exists({ name: v.name }))) await Venue.create(v);
  }
  if (!(await Club.exists({ name: 'Coding Club' }))) {
    await Club.create({
      name: 'Coding Club',
      description: 'Workshops, hackathons and peer learning.',
      department: 'CSE',
      organisers: [users['organiser@students.git.edu']._id],
      facultyCoordinators: [{ name: 'Dr. Faculty Coordinator', email: 'faculty@git.edu', verifiedAt: new Date() }],
      status: 'active',
      decision: { by: users['admin@git.edu']._id, at: new Date(), reason: 'Seeded' }
    });
  }
  console.log('Seed complete. Sign in with any of these (password %s):', PASSWORD);
  people.forEach((p) => console.log(`  ${p.role.padEnd(8)} ${p.email}`));
} finally {
  await disconnectDB();
}
