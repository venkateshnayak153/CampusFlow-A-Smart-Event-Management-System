import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { EVENT_STATUS, ROLES, AUDIT_ACTIONS } from '../config/constants.js';
import { env } from '../config/env.js';
import { auditService } from './audit.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const POSTER_DIR = path.resolve(here, '../../uploads/posters');

/** The file's own bytes decide its type; the browser-supplied mimetype is not trusted. */
function sniff(buf) {
  if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

export const posterService = {
  async save(eventId, file, user, meta = {}) {
    if (!file) throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Attach an image in the "poster" field.');
    const ext = sniff(file.buffer);
    if (!ext) throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Posters must be PNG, JPEG or WebP images.');

    const event = await Event.findById(eventId);
    if (!event) throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Event not found');
    const club = await Club.findById(event.clubId);
    const isOrganiser = (club?.organisers || []).some((o) => String(o) === String(user._id));
    if (user.role !== ROLES.ADMIN && !isOrganiser) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'You are not an organiser of this club.');
    }
    if ([EVENT_STATUS.COMPLETED, EVENT_STATUS.CANCELLED, EVENT_STATUS.REJECTED].includes(event.status)) {
      throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'This event can no longer be changed.');
    }

    await fs.mkdir(POSTER_DIR, { recursive: true });
    const name = `${event._id}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    await fs.writeFile(path.join(POSTER_DIR, name), file.buffer);

    const previous = event.posterUrl && path.basename(event.posterUrl);
    event.posterUrl = `${env.PUBLIC_API_URL}/uploads/posters/${name}`;
    await event.save();
    if (previous && previous !== name) await fs.rm(path.join(POSTER_DIR, previous), { force: true });

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: user.email,
      action: AUDIT_ACTIONS.EVENT_UPDATED,
      entityType: 'event',
      entityId: event._id,
      after: { posterUrl: event.posterUrl },
      meta
    });
    return event;
  }
};
