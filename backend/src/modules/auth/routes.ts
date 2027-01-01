import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { loginPerAccount, loginPerIp, registerPerIp, writeLimiter } from '../../lib/rate-limit.js';
import { currentUser } from './middleware.js';
import { serializeUser } from './model.js';
import { loginBody, registerBody, verifyBody } from './schema.js';
import * as auth from './service.js';
import { resendEmailCode, verifyEmail } from './verification.js';

export function authRoutes(): Router {
  const router = Router();

  router.post('/register', registerPerIp(), async (req, res) => {
    res.status(201).json(await auth.register(parse(registerBody, req.body)));
  });

  router.post('/login', loginPerIp(), loginPerAccount(), async (req, res) => {
    res.json(await auth.login(parse(loginBody, req.body)));
  });

  router.get('/me', (req, res) => {
    res.json({ user: serializeUser(currentUser(req)) });
  });

  const limitWrites = writeLimiter();
  router.post('/verify-email', limitWrites, async (req, res) => {
    const { code } = parse(verifyBody, req.body);
    res.json({ user: await verifyEmail(currentUser(req)._id, code, new Date()) });
  });

  router.post('/resend-code', limitWrites, async (req, res) => {
    await resendEmailCode(currentUser(req)._id, new Date());
    res.status(204).end();
  });

  return router;
}
