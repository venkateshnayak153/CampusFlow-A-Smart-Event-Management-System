import { Router } from 'express';
import { sendOtp } from '../controllers/otp.controller.js';
import { validate } from '../middlewares/validate.js';
import { authLimiter } from '../middlewares/rateLimiter.js';
// Same rule as forgot-password: the body just needs a valid email
import { validateForgotPassword as validateEmail } from '../validations/auth.validation.js';

const router = Router();

router.post('/send', authLimiter, validate(validateEmail), sendOtp);

export default router;
