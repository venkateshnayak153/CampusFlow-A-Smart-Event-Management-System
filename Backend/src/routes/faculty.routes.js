import { Router } from 'express';
import { facultyApprovals, facultyDecision } from '../controllers/eventExtras.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { ROLES } from '../config/constants.js';

const router = Router();
router.use(authenticate, authorize(ROLES.FACULTY));
router.get('/approvals', facultyApprovals);
router.post('/events/:id/approve', facultyDecision('approve'));
router.post('/events/:id/request-changes', facultyDecision('request_changes'));
router.post('/events/:id/reject', facultyDecision('reject'));

export default router;
