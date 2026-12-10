import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes';
import adminRoutes from '../modules/events/admin.routes';
import eventRoutes from '../modules/events/event.routes';
import { sendSuccess } from '../utils/response';

const router = Router();

router.get('/health', (_req, res) => {
  sendSuccess(res, {
    status: 'ok',
    service: 'evently-api',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/events', eventRoutes);
router.use('/admin', adminRoutes);

export default router;
