import { Router } from 'express';
import { getTicket, scanTicket, listScans, getAttendance } from '../controllers/checkin.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { scanLimiter } from '../middlewares/rateLimiter.js';

const router = Router();

router.get('/registrations/:id/ticket', authenticate, getTicket);
router.post('/checkin/scan', scanLimiter, authenticate, scanTicket);
router.get('/events/:id/checkins', authenticate, listScans);
router.get('/events/:id/attendance', authenticate, getAttendance);

export default router;
