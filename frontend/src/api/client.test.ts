import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { handlers, resetMock } from '../mocks/handlers';
import { HOT_RESOURCE, hotStart } from '../mocks/db';
import { api, ApiError, BASE, messageFor, setToken } from './client';
import * as s from './schemas';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
beforeEach(() => resetMock());

const book = (start: string, key: string, resourceId = 'r1') =>
  api('/bookings', z.object({ booking: s.booking }), {
    method: 'POST',
    idempotencyKey: key,
    body: { resourceId, start, end: new Date(Date.parse(start) + 3_600_000).toISOString() },
  });

describe('api client against the mock', () => {
  it('uses the API.md base path', () => expect(BASE).toMatch(/\/api\/v1$/));
  it('returns the same booking for the same idempotency key', async () => {
    setToken('mock-u1'); // holds one upcoming booking, so one more is allowed;
    const start = new Date(Date.parse(hotStart()) - 3_600_000).toISOString();
    const a = await book(start, 'k1', 'r3');
    const b = await book(start, 'k1', 'r3');
    expect(b.booking.id).toBe(a.booking.id);
  });
  it('maps the hot slot to a friendly conflict', async () => {
    setToken('mock-u1');
    const error = await book(hotStart(), 'k2', HOT_RESOURCE).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(messageFor(error)).toBe('Someone booked this first.');
  });
  it('refuses a suspended account', async () => {
    setToken('mock-u5');
    await expect(book(hotStart(), 'k3', 'r3')).rejects.toMatchObject({ code: 'SUSPENDED' });
  });
});
