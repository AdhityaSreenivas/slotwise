import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { config } from '../../config.js';
import { isDbUp } from '../../db.js';
import { AppError } from '../../lib/errors.js';
import { sweep } from '../../lib/sweep.js';

export const systemRoutes = Router();

systemRoutes.get('/health', async (_req, res) => {
  const up = await isDbUp();
  res.status(up ? 200 : 503).json({ ok: up, db: up ? 'up' : 'down' });
});

const digest = (value: string) => createHash('sha256').update(value).digest();

systemRoutes.post('/internal/sweep', async (req, res) => {
  const secret = req.get('X-Cron-Secret') ?? '';
  if (!timingSafeEqual(digest(secret), digest(config.cronSecret))) {
    throw new AppError(401, 'UNAUTHORIZED', 'The cron secret is missing or wrong.');
  }
  res.json(await sweep(new Date()));
});
