import { Router } from 'express';
import { getClock, updateClock, runJob, simulateConcurrentRegistrations } from '../controllers/dev.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { ROLES } from '../config/constants.js';

// Development and evaluation tools. routes/index.js mounts this only outside production.
const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/clock', getClock);
router.post('/clock', updateClock);
router.post('/run-job/:name', runJob);
router.post('/simulate/concurrent-registrations', simulateConcurrentRegistrations);

export default router;
