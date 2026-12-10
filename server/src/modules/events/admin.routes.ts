import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../middleware/auth';
import { adminDashboardSummaryHandler, adminListEventsHandler } from './event.controller';

const router = Router();

router.use(requireAuth, requireAdmin);
router.get('/events', adminListEventsHandler);
router.get('/dashboard/summary', adminDashboardSummaryHandler);

export default router;
