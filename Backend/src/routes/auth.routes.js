import { Router } from 'express';
import { register, login, getMe, changePassword, updateMe, forgotPassword, resetPassword } from '../controllers/auth.controller.js';
import { validate } from '../middlewares/validate.js';
import { authenticate } from '../middlewares/auth.js';
import { authLimiter } from '../middlewares/rateLimiter.js';
import { verifyOtp } from '../middlewares/verifyOtp.js';
import { validateRegister, validateLogin, validateChangePassword, validateForgotPassword, validateResetPassword } from '../validations/auth.validation.js';

const router = Router();

router.post('/register', authLimiter, validate(validateRegister), verifyOtp, register);
router.post('/login', authLimiter, validate(validateLogin), login);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);
router.post('/forgot-password', authLimiter, validate(validateForgotPassword), forgotPassword);
router.post('/reset-password', authLimiter, validate(validateResetPassword), resetPassword);
router.post('/change-password', authenticate, validate(validateChangePassword), changePassword);

export default router;
