import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { config } from '../config.js';
import { AppError } from './errors.js';

const tooMany: Options['handler'] = () => {
  throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Please wait and try again.');
};
const byIp: Options['keyGenerator'] = (req) => ipKeyGenerator(req.ip ?? '');

const common = { standardHeaders: 'draft-7', legacyHeaders: false, handler: tooMany } as const;

/** Per IP, on register and login together. */
export const authLimiter = () =>
  rateLimit({ ...common, ...config.rateLimits.auth, keyGenerator: byIp });

/** Per user, on everything that is not a read. */
export const writeLimiter = () =>
  rateLimit({
    ...common,
    ...config.rateLimits.writes,
    keyGenerator: (req, res) => req.user?._id.toHexString() ?? byIp(req, res),
    skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
  });
