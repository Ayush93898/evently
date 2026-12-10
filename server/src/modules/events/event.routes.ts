import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../middleware/auth';
import {
  addSeatsHandler,
  archiveEventHandler,
  createEventHandler,
  getEventHandler,
  listEventsHandler,
  updateEventHandler,
} from './event.controller';

const router = Router();

// Register /search BEFORE /:id so Express never treats "search" as an event ID
router.get('/search', listEventsHandler);
router.get('/', listEventsHandler);
router.get('/:id', getEventHandler);

// Admin-protected event management endpoints
router.post('/', requireAuth, requireAdmin, createEventHandler);
router.put('/:id', requireAuth, requireAdmin, updateEventHandler);
router.post('/:id/add-seats', requireAuth, requireAdmin, addSeatsHandler);
router.delete('/:id', requireAuth, requireAdmin, archiveEventHandler);

export default router;
