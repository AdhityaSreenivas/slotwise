import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { idParams } from '../../lib/pagination.js';
import { catchUp } from '../../lib/sweep.js';
import { currentUser, requireRole } from '../auth/middleware.js';
import * as blocks from './blocks.js';
import * as bookings from './bookings.js';
import * as input from './schema.js';
import * as admin from './service.js';

export const adminRoutes = Router();
adminRoutes.use(requireRole('staff'), catchUp);
const adminOnly = requireRole('admin');

adminRoutes.get('/bookings', async (req, res) => {
  res.json(await bookings.listBookings(parse(input.bookingsQuery, req.query)));
});

adminRoutes.post('/walk-ins', async (req, res) => {
  const body = parse(input.walkInBody, req.body);
  res
    .status(201)
    .json({ booking: await bookings.createWalkIn(currentUser(req), body, new Date()) });
});

adminRoutes.post('/bookings/:id/check-in', async (req, res) => {
  const { id } = parse(idParams, req.params);
  res.json({ booking: await bookings.staffCheckIn(currentUser(req), id, new Date()) });
});

adminRoutes.post('/bookings/:id/cancel', async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { reason } = parse(input.reasonBody, req.body);
  res.json({ booking: await bookings.staffCancel(currentUser(req), id, reason, new Date()) });
});

adminRoutes.post('/resources/:id/rotate-code', async (req, res) => {
  const { id } = parse(idParams, req.params);
  res.json({ checkInCode: await admin.rotateCode(currentUser(req), id) });
});

adminRoutes.get('/blocks', adminOnly, async (_req, res) => {
  res.json({ blocks: await blocks.listBlocks(new Date()) });
});

adminRoutes.post('/blocks', adminOnly, async (req, res) => {
  const body = parse(input.blockBody, req.body);
  res.status(201).json(await blocks.createBlock(currentUser(req), body, new Date()));
});

adminRoutes.delete('/blocks/:id', adminOnly, async (req, res) => {
  await blocks.removeBlock(currentUser(req), parse(idParams, req.params).id, new Date());
  res.status(204).end();
});

adminRoutes.get('/users', adminOnly, async (req, res) => {
  res.json(await admin.listUsers(parse(input.usersQuery, req.query)));
});

adminRoutes.post('/users/:id/clear-strikes', adminOnly, async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { reason } = parse(input.reasonBody, req.body);
  res.json({ user: await admin.clearStrikes(currentUser(req), id, reason) });
});

adminRoutes.patch('/resources/:id', adminOnly, async (req, res) => {
  const { id } = parse(idParams, req.params);
  const patch = parse(input.resourcePatch, req.body);
  res.json({ resource: await admin.patchResource(currentUser(req), id, patch) });
});

adminRoutes.get('/audit', adminOnly, async (req, res) => {
  res.json(await admin.listAudit(parse(input.auditQuery, req.query)));
});

adminRoutes.get('/stats', adminOnly, async (req, res) => {
  res.json(await admin.getStats(parse(input.statsQuery, req.query)));
});
