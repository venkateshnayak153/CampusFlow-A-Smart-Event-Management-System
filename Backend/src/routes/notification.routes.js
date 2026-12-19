import { Router } from 'express';
import { listNotifications, readNotification, readAllNotifications } from '../controllers/eventExtras.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);
router.get('/', listNotifications);
router.post('/read-all', readAllNotifications);
router.patch('/:id/read', readNotification);

export default router;
