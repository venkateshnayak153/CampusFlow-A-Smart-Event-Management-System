import { Router } from 'express';
import { getApprovalLink, sendApprovalOtp, decideApproval } from '../controllers/approval.controller.js';
import { approvalLinkLimiter } from '../middlewares/rateLimiter.js';

const router = Router();

// Public: the token in the URL is the credential
router.get('/link/:token', approvalLinkLimiter, getApprovalLink);
router.post('/link/:token/otp', approvalLinkLimiter, sendApprovalOtp);
router.post('/link/:token/decision', approvalLinkLimiter, decideApproval);

export default router;
