import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { authLimiter } from '../../lib/rate-limit.js';
import { currentUser } from './middleware.js';
import { serializeUser } from './model.js';
import { loginBody, registerBody } from './schema.js';
import * as auth from './service.js';

export function authRoutes(): Router {
  const router = Router();
  const limiter = authLimiter();

  router.post('/register', limiter, async (req, res) => {
    res.status(201).json(await auth.register(parse(registerBody, req.body)));
  });

  router.post('/login', limiter, async (req, res) => {
    res.json(await auth.login(parse(loginBody, req.body)));
  });

  router.get('/me', (req, res) => {
    res.json({ user: serializeUser(currentUser(req)) });
  });

  return router;
}
