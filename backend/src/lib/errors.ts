import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';
import { logger } from './logger.js';

export type RuleName =
  | 'maxAdvanceDays'
  | 'maxActivePerUser'
  | 'maxMinutesPerDay'
  | 'outsideHours'
  | 'inPast'
  | 'twoPlacesAtOnce'
  | 'notOnSlotBoundary';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found.`);
export const forbidden = () =>
  new AppError(403, 'FORBIDDEN', 'You do not have permission to do this.');
export const unauthorized = () => new AppError(401, 'UNAUTHORIZED', 'Please log in first.');
export const ruleViolation = (
  rule: RuleName,
  message: string,
  details: Record<string, unknown> = {},
) => new AppError(422, 'RULE_VIOLATION', message, { rule, ...details });

/** Parses input with Zod and turns a failure into the contract's 400 VALIDATION. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new AppError(400, 'VALIDATION', 'Some of the input is not valid.', {
    issues: result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
  });
}

/** True for a unique index violation, optionally of one named index. */
export function isDuplicateKey(error: unknown, indexName?: string): boolean {
  if (!(error instanceof Error) || (error as { code?: unknown }).code !== 11000) return false;
  return !indexName || error.message.includes(indexName);
}

export const notFoundHandler: RequestHandler = () => {
  throw notFound('This route');
};

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  // Errors from the JSON body parser carry a type.
  const type = (error as { type?: unknown } | null)?.type;
  if (type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
  }
  if (typeof type === 'string' && /^(entity|encoding|charset|request)\./.test(type)) {
    return new AppError(400, 'VALIDATION', 'The request body is not valid JSON.');
  }
  if (error instanceof URIError) return new AppError(400, 'VALIDATION', 'The URL is not valid.');
  return null;
}

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  let known = toAppError(error);
  if (!known) {
    logger.error({ err: error as unknown, method: req.method, path: req.path }, 'unhandled error');
    known = new AppError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  }
  const { status, code, message, details } = known;
  res.status(status).json({ error: { code, message, details } });
};
