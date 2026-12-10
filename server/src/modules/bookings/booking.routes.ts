import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { cancelBookingHandler, getBookingHandler, myBookingsHandler } from './booking.controller';

const router = Router();

router.use(requireAuth);
router.get('/me', myBookingsHandler);
router.get('/:bookingId', getBookingHandler);
router.post('/:bookingId/cancel', cancelBookingHandler);

export default router;
