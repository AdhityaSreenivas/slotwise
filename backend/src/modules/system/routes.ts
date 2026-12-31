import { Router } from 'express';
import { isDbUp } from '../../db.js';

export const systemRoutes = Router();

systemRoutes.get('/health', async (_req, res) => {
  const up = await isDbUp();
  res.status(up ? 200 : 503).json({ ok: up, db: up ? 'up' : 'down' });
});
