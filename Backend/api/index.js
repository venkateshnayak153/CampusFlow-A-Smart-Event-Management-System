// Vercel entry point. Local development still uses ../index.js (npm run dev).
import mongoose from 'mongoose';
import { app } from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { Registration } from '../src/models/Registration.js';
import { logger } from '../src/utils/logger.js';

let ready; // reused while the function instance stays warm

function init() {
  if (ready && mongoose.connection.readyState === 0) ready = undefined; // reconnect after a drop
  ready ??= connectDB()
    .then(() => Registration.syncIndexes().catch((err) => logger.warn({ err }, 'Could not sync Registration indexes')))
    .catch((err) => {
      ready = undefined; // try again on the next request
      throw err;
    });
  return ready;
}

export default async function handler(req, res) {
  try {
    await init();
  } catch {
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ ok: false, error: { code: 'INTERNAL', message: 'Database is unavailable' } }));
  }
  return app(req, res);
}
