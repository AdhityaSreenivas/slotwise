import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { AppError, errorHandler, notFoundHandler } from './lib/errors.js';
import { logger } from './lib/logger.js';
import { writeLimiter } from './lib/rate-limit.js';
import { adminRoutes } from './modules/admin/routes.js';
import { authenticate } from './modules/auth/middleware.js';
import { authRoutes } from './modules/auth/routes.js';
import { bookingRoutes } from './modules/bookings/routes.js';
import { notificationRoutes } from './modules/notifications/routes.js';
import { resourceRoutes } from './modules/resources/routes.js';
import { systemRoutes } from './modules/system/routes.js';
import { waitlistRoutes } from './modules/waitlist/routes.js';

const corsMiddleware = cors({
  origin(origin, done) {
    // No Origin header: curl, the cron job or a health check, not a web page.
    if (!origin || config.corsOrigins.includes(origin)) return done(null, true);
    done(new AppError(403, 'ORIGIN_NOT_ALLOWED', 'This website may not call the API.'));
  },
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
  exposedHeaders: ['Retry-After'],
  maxAge: 600,
});

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', config.trustProxyHops); // So that req.ip is the visitor.
  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use(corsMiddleware);
  app.use(express.json({ limit: config.bodyLimit }));

  const api = express.Router();
  api.use(systemRoutes);
  api.use('/auth', authenticate, authRoutes());
  api.use(authenticate, writeLimiter());
  api.use('/resources', resourceRoutes);
  api.use('/bookings', bookingRoutes);
  api.use('/waitlist', waitlistRoutes);
  api.use('/notifications', notificationRoutes);
  api.use('/admin', adminRoutes);

  app.use('/api/v1', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
