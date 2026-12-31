import request from 'supertest';
import type { Express } from 'express';
import { vi } from 'vitest';
import { createApp } from '../src/app.js';
import { User, type Role, type UserFields } from '../src/modules/auth/model.js';
import { signToken } from '../src/modules/auth/service.js';
import { Resource, type ResourceDoc, type ResourceFields } from '../src/modules/resources/model.js';

let counter = 0;

/** Creates a user straight in the database: bcrypt and the login rate limit have own tests. */
export async function makeUser(role: Role = 'student', fields: Partial<UserFields> = {}) {
  counter += 1;
  const user = await User.create({
    name: `${role} ${counter}`,
    email: `${role}${counter}@campus.test`,
    passwordHash: 'not-a-hash',
    role,
    ...fields,
  });
  return { id: user.id as string, _id: user._id, token: signToken(user.id as string), user };
}
export type TestUser = Awaited<ReturnType<typeof makeUser>>;

type Method = 'get' | 'post' | 'patch' | 'delete';

export function client(app: Express = createApp()) {
  const call =
    (method: Method) =>
    (path: string, user?: TestUser | null, body?: object, headers: Record<string, string> = {}) => {
      const req = request(app)[method](`/api/v1${path}`).set(headers);
      if (user) req.set('Authorization', `Bearer ${user.token}`);
      return body ? req.send(body) : req;
    };
  return { get: call('get'), post: call('post'), patch: call('patch'), delete: call('delete') };
}

/** supertest bodies are untyped; this reads the error code of a response. */
export const codeOf = (res: request.Response) =>
  (res.body as { error?: { code?: string } }).error?.code;

/** A court with 60 minute slots, open 06:00 to 22:00. */
export const makeResource = (fields: Partial<ResourceFields> = {}) =>
  Resource.create({
    name: 'Badminton Court 1',
    type: 'court',
    location: 'Sports Complex',
    slotMinutes: 60,
    openTime: '06:00',
    closeTime: '22:00',
    checkInCode: 'ABC234',
    ...fields,
  });

/** Campus time to ISO: at(1, '17:00') is 5 pm tomorrow. Day 0 is 5 January 2027, see setup.ts. */
export const at = (day: number, time: string) =>
  new Date(Date.parse(`2027-01-05T${time}:00+05:30`) + day * 86_400_000).toISOString();

/** Moves the clock of the server under test. */
export const travelTo = (day: number, time: string) => vi.setSystemTime(new Date(at(day, time)));

export interface BookingBody {
  booking: { id: string; status: string; start: string; userName: string; checkInClosesAt: string };
  strikeAdded?: boolean;
}

/** Books and fails loudly when that did not work. Times are campus times, one slot by default. */
export async function book(
  user: TestUser,
  resource: ResourceDoc,
  day: number,
  from: string,
  to?: string,
) {
  const start = at(day, from);
  const end = to
    ? at(day, to)
    : new Date(Date.parse(start) + resource.slotMinutes * 60_000).toISOString();
  const res = await client().post('/bookings', user, {
    resourceId: resource.id as string,
    start,
    end,
  });
  if (res.status !== 201) throw new Error(`booking failed: ${JSON.stringify(res.body)}`);
  return (res.body as BookingBody).booking;
}
