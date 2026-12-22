import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import otpRoutes from './otp.routes.js';
import cronRoutes from './cron.routes.js';
import clubRoutes from './club.routes.js';
import venueRoutes from './venue.routes.js';
import eventRoutes from './event.routes.js';
import userRoutes from './user.routes.js';
import adminRoutes from './admin.routes.js';
import registrationRoutes from './registration.routes.js';
import checkinRoutes from './checkin.routes.js';
import notificationRoutes from './notification.routes.js';
import facultyRoutes from './faculty.routes.js';

const apiRouter = Router();

// Liveness & health
apiRouter.use(healthRoutes);

// Feature modules
apiRouter.use('/auth', authRoutes);
apiRouter.use('/auth/otp', otpRoutes);
apiRouter.use('/cron', cronRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/clubs', clubRoutes);
apiRouter.use('/venues', venueRoutes);
apiRouter.use('/events', eventRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/faculty', facultyRoutes);
apiRouter.use(registrationRoutes); // paths under /events, /me and /registrations
apiRouter.use(checkinRoutes); // tickets, scanning and attendance

export default apiRouter;