// Fills the database with a reproducible simulated campus (brain.md Section 15).
//
//   npm run seed                      first run on an empty database
//   npm run seed -- --reset           wipe everything, then seed again
//   npm run seed -- --reset --seed=7  a different (but repeatable) campus
//   npm run seed -- --students=800    a larger campus
//
// The same seed always produces the same data. Never run this against production data.
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { simulationService } from '../src/services/simulation.service.js';

if (env.NODE_ENV === 'production') {
  console.error('Refusing to seed in production.');
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const found = args.find((a) => a.startsWith(`--${name}=`));
  return found ? Number(found.split('=')[1]) : undefined;
};

await connectDB();
try {
  const result = await simulationService.seedCampusData({
    reset: flag('reset'),
    ...(value('seed') !== undefined && { seed: value('seed') }),
    ...(value('students') !== undefined && { students: value('students') })
  });

  console.log('\nSeed complete.');
  console.log(`  users ${result.users} (students ${result.students}, faculty ${result.faculty}, admins ${result.admins}, volunteers ${result.volunteers})`);
  console.log(`  venues ${result.venues}, clubs ${result.clubs}, events ${result.events}`);
  console.log(`  registrations ${result.registrations}, approvals ${result.approvals}, check-ins ${result.checkIns}`);
  console.log(`  events by status: ${JSON.stringify(result.eventsByStatus)}`);
  console.log(`  injected clash proposals: ${result.injectedClashes.length}`);
  console.log(`\nSign in with any of these (password ${result.loginPassword}):`);
  result.demoAccounts.forEach((email) => console.log(`  ${email}`));
  console.log(`\nTook ${result.tookMs} ms`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
