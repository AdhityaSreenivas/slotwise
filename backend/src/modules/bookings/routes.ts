import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { idempotencyKeySchema } from '../../lib/idempotency.js';
import { idParams } from '../../lib/pagination.js';
import { catchUp } from '../../lib/sweep.js';
import { currentUser, requireAuth } from '../auth/middleware.js';
import { cancelBody, checkInBody, myBookingsQuery, slotRange } from './schema.js';
import * as bookings from './service.js';

export const bookingRoutes = Router();
bookingRoutes.use(requireAuth, catchUp);

bookingRoutes.post('/', async (req, res) => {
  const { body, replayed } = await bookings.createBooking(
    currentUser(req)._id,
    parse(slotRange, req.body),
    parse(idempotencyKeySchema, req.get('Idempotency-Key')),
    new Date(),
  );
  res.status(replayed ? 200 : 201).json({ booking: body });
});

bookingRoutes.get('/me', async (req, res) => {
  const query = parse(myBookingsQuery, req.query);
  res.json(await bookings.listMyBookings(currentUser(req)._id, query, new Date()));
});

bookingRoutes.get('/:id', async (req, res) => {
  const { id } = parse(idParams, req.params);
  res.json({ booking: await bookings.getBooking(id, currentUser(req)) });
});

bookingRoutes.post('/:id/cancel', async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { reason } = parse(cancelBody, req.body ?? {});
  res.json(await bookings.cancelBooking(id, currentUser(req), reason, new Date()));
});

bookingRoutes.post('/:id/check-in', async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { code } = parse(checkInBody, req.body);
  res.json({ booking: await bookings.checkIn(id, currentUser(req), code, new Date()) });
});
