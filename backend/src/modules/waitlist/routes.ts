import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { idempotencyKeySchema } from '../../lib/idempotency.js';
import { idParams, pageQuery } from '../../lib/pagination.js';
import { catchUp } from '../../lib/sweep.js';
import { currentUser, requireAuth } from '../auth/middleware.js';
import { slotRange } from '../bookings/schema.js';
import * as waitlist from './service.js';

export const waitlistRoutes = Router();
waitlistRoutes.use(requireAuth, catchUp);

waitlistRoutes.post('/', async (req, res) => {
  const entry = await waitlist.joinWaitlist(
    currentUser(req),
    parse(slotRange, req.body),
    new Date(),
  );
  res.status(201).json({ entry });
});

waitlistRoutes.get('/me', async (req, res) => {
  res.json(await waitlist.listMyEntries(currentUser(req)._id, parse(pageQuery(), req.query)));
});

waitlistRoutes.post('/:id/accept', async (req, res) => {
  const { body, replayed } = await waitlist.acceptOffer(
    parse(idParams, req.params).id,
    currentUser(req)._id,
    parse(idempotencyKeySchema, req.get('Idempotency-Key')),
    new Date(),
  );
  res.status(replayed ? 200 : 201).json({ booking: body });
});

waitlistRoutes.delete('/:id', async (req, res) => {
  await waitlist.leaveWaitlist(parse(idParams, req.params).id, currentUser(req)._id, new Date());
  res.status(204).end();
});
