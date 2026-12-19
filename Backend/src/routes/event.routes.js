import { Router } from 'express';
import {
  createDraft,
  dryRunClash,
  listEvents,
  getEventById,
  updateDraft,
  deleteDraft,
  updateVolunteers,
  submitEvent
} from '../controllers/event.controller.js';
import { eventApprovals, cancelEvent, uploadPoster } from '../controllers/eventExtras.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { validateCreateEvent, validateDryRunClash } from '../validations/event.validation.js';

const router = Router();

// Authenticate only when a token is sent, so public visitors still get through
function optionalAuth(req, res, next) {
  if (req.headers.authorization) {
    return authenticate(req, res, next);
  }
  next();
}

// Public: list published events
router.get('/', optionalAuth, listEvents);

// Event detail (published public; others require auth)
router.get('/:id', optionalAuth, getEventById);

// Organiser Event draft CRUD
router.post('/', authenticate, validate(validateCreateEvent), createDraft);
router.post('/:id/submit', authenticate, submitEvent);
router.patch('/:id', authenticate, updateDraft);
router.delete('/:id', authenticate, deleteDraft);
router.put('/:id/volunteers', authenticate, updateVolunteers);

router.post('/:id/cancel', authenticate, cancelEvent);
router.get('/:id/approvals', authenticate, eventApprovals);
router.post('/:id/poster', authenticate, uploadPoster);

// Clash dry-run
router.post('/check', authenticate, validate(validateDryRunClash), dryRunClash);

export default router;