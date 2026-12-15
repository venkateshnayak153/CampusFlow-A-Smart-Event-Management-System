import crypto from 'crypto';
import QRCode from 'qrcode';
import { Registration } from '../models/Registration.js';
import { Event } from '../models/Event.js';
import { env } from '../config/env.js';
import { TUNABLE, REGISTRATION_STATUS, EVENT_STATUS, AUDIT_ACTIONS } from '../config/constants.js';
import { clockService } from './clock.service.js';
import { auditService } from './audit.service.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

export const ticketService = {
  /**
   * The owner's QR ticket, hidden until TICKET_RELEASE_HOURS before the start.
   * The image is built on request and never stored.
   */
  async getTicket(registrationId, user, meta = {}) {
    const registration = await Registration.findById(registrationId);
    if (!registration || String(registration.studentId) !== String(user._id)) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Registration not found');
    }

    const event = await Event.findById(registration.eventId).populate('venueId', 'name building');
    if (
      registration.status !== REGISTRATION_STATUS.CONFIRMED ||
      !registration.ticket?.ticketId ||
      event?.status !== EVENT_STATUS.PUBLISHED
    ) {
      throw new AppError(ERROR_CODES.INVALID_TRANSITION, 409, 'There is no ticket for this registration.');
    }

    const releaseAt = new Date(event.start.getTime() - TUNABLE.TICKET_RELEASE_HOURS * 3600000);
    if (clockService.now() < releaseAt) {
      throw new AppError(
        ERROR_CODES.TICKET_NOT_RELEASED,
        403,
        `Your ticket is available ${TUNABLE.TICKET_RELEASE_HOURS} hours before the event.`,
        { releaseAt }
      );
    }

    const qrText = this.generateSignedQrText({
      ticketId: registration.ticket.ticketId,
      registrationId: registration._id,
      eventId: event._id
    });

    await auditService.log({
      actorType: 'user',
      actorId: user._id,
      actorLabel: `User:${user._id}`,
      action: AUDIT_ACTIONS.TICKET_VIEWED,
      entityType: 'registration',
      entityId: registration._id,
      meta
    });

    return { qrText, qrPngDataUrl: await this.renderQrDataUrl(qrText), event };
  },

  /**
   * Generates HMAC-signed payload for a confirmed registration (Section 8.5)
   * payload = "CF1." + ticketId + "." + registrationId + "." + eventId
   * signature = base64url( HMAC_SHA256( QR_HMAC_SECRET, payload ) )
   * qrText = payload + "." + signature
   */
  generateSignedQrText({ ticketId, registrationId, eventId }) {
    const payload = `CF1.${ticketId}.${registrationId}.${eventId}`;
    const hmac = crypto
      .createHmac('sha256', env.QR_HMAC_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${hmac}`;
  },

  /**
   * Verify signature using constant-time comparison
   */
  verifySignedQrText(qrText) {
    const parts = qrText.split('.');
    if (parts.length !== 5 || parts[0] !== 'CF1') {
      return { valid: false, reason: 'MALFORMED' };
    }

    const [prefix, ticketId, registrationId, eventId, signature] = parts;
    const payload = `${prefix}.${ticketId}.${registrationId}.${eventId}`;
    const expectedSignature = crypto
      .createHmac('sha256', env.QR_HMAC_SECRET)
      .update(payload)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSignature);

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false, reason: 'INVALID_SIGNATURE' };
    }

    return {
      valid: true,
      ticketId,
      registrationId,
      eventId
    };
  },

  /**
   * Render QR code as Data URL
   */
  async renderQrDataUrl(qrText) {
    return QRCode.toDataURL(qrText, { errorCorrectionLevel: 'M' });
  }
};