import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { config } from '../config.js';
import { AppError } from './errors.js';

const tooMany: Options['handler'] = () => {
  throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Please wait and try again.');
};
const byIp: Options['keyGenerator'] = (req) => ipKeyGenerator(req.ip ?? '');

const common = { standardHeaders: 'draft-7', legacyHeaders: false, handler: tooMany } as const;

/**
 * Failed logins per account. Guessing one password from many addresses, or behind a proxy that
 * changes its address, still runs into this one.
 */
export const loginPerAccount = () =>
  rateLimit({
    ...common,
    ...config.rateLimits.loginPerAccount,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const email = (req.body as { email?: unknown } | undefined)?.email;
      return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : 'no-email';
    },
  });

/** Failed logins per address, for someone who tries one password on many accounts. */
export const loginPerIp = () =>
  rateLimit({
    ...common,
    ...config.rateLimits.loginPerIp,
    skipSuccessfulRequests: true,
    keyGenerator: byIp,
  });

/** New accounts per address. */
export const registerPerIp = () =>
  rateLimit({ ...common, ...config.rateLimits.registerPerIp, keyGenerator: byIp });

/** Per user, on everything that is not a read. */
export const writeLimiter = () =>
  rateLimit({
    ...common,
    ...config.rateLimits.writes,
    keyGenerator: (req, res) => req.user?._id.toHexString() ?? byIp(req, res),
    skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
  });
