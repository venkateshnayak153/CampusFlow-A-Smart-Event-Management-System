import { Router } from 'express';
import {
  registerForEvent,
  cancelRegistration,
  listMyRegistrations,
  listEventRegistrations
} from '../controllers/registration.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();

router.post('/events/:id/registrations', authenticate, registerForEvent);
router.get('/events/:id/registrations', authenticate, listEventRegistrations);
router.get('/me/registrations', authenticate, listMyRegistrations);
router.delete('/registrations/:id', authenticate, cancelRegistration);

export default router;
