import type { Request, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../../lib/errors.js';
import type { Role, UserDoc } from './model.js';
import { userFromToken } from './service.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserDoc;
  }
}

/**
 * Attaches the user when a valid token is sent. The user is read from the database each time, so
 * a role change or a suspension applies at once and not when the token expires.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (token) req.user = (await userFromToken(token)) ?? undefined;
  next();
};

export const currentUser = (req: Request): UserDoc => {
  if (!req.user) throw unauthorized();
  return req.user;
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  currentUser(req);
  next();
};

const RANK: Record<Role, number> = { student: 0, staff: 1, admin: 2 };
export const hasRole = (user: UserDoc, role: Role) => RANK[user.role] >= RANK[role];

/** Roles are ordered: student < staff < admin. */
export const requireRole =
  (role: Role): RequestHandler =>
  (req, _res, next) => {
    if (!hasRole(currentUser(req), role)) throw forbidden();
    next();
  };
