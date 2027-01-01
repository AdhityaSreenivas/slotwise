import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { idParams } from '../../lib/pagination.js';
import { currentUser, requireAuth } from '../auth/middleware.js';
import { listQuery } from './schema.js';
import * as notifications from './service.js';

export const notificationRoutes = Router();
notificationRoutes.use(requireAuth);

notificationRoutes.get('/', async (req, res) => {
  const query = parse(listQuery, req.query);
  res.json(await notifications.listNotifications(currentUser(req)._id, query));
});

notificationRoutes.post('/read-all', async (req, res) => {
  await notifications.markAllRead(currentUser(req)._id);
  res.status(204).end();
});

notificationRoutes.post('/:id/read', async (req, res) => {
  await notifications.markRead(parse(idParams, req.params).id, currentUser(req)._id);
  res.status(204).end();
});
