import express from 'express';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/lib/errors.js';
import { authenticate, requireRole } from '../src/modules/auth/middleware.js';
import { User } from '../src/modules/auth/model.js';
import { client, codeOf, makeUser } from './helpers.js';
import request from 'supertest';

const person = { name: 'Asha', email: 'Asha@Campus.test', password: 'Demo@1234' };

describe('register and login', () => {
  it('registers a student, logs in and reads the profile', async () => {
    const api = client();
    const created = await api.post('/auth/register', null, person);
    expect(created.status).toBe(201);
    const { user, token } = created.body as { user: object; token: string };
    expect(user).toEqual({
      id: expect.any(String) as string,
      name: 'Asha',
      email: 'asha@campus.test',
      role: 'student',
      strikes: 0,
      suspendedUntil: null,
      emailVerified: true,
    });
    const login = await api.post('/auth/login', null, {
      email: 'asha@campus.test',
      password: person.password,
    });
    expect(login.status).toBe(200);
    const me = await api.get('/auth/me', null, undefined, { Authorization: `Bearer ${token}` });
    expect(me.body).toEqual({ user });
  });

  it('stores a bcrypt hash and never the password', async () => {
    await client().post('/auth/register', null, person);
    const user = await User.findOne().select('+passwordHash');
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$10\$/);
  });

  it.each(['asha@gmail.com', 'asha@campus.test.evil.com', 'asha@sub.campus.test'])(
    'refuses the domain of %s',
    async (email) => {
      const res = await client().post('/auth/register', null, { ...person, email });
      expect([res.status, codeOf(res)]).toEqual([403, 'EMAIL_DOMAIN_NOT_ALLOWED']);
    },
  );

  it('refuses a taken email, also when two people register at once', async () => {
    const api = client();
    const both = await Promise.all([
      api.post('/auth/register', null, person),
      api.post('/auth/register', null, { ...person, email: 'asha@campus.test' }),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await User.countDocuments()).toBe(1);
  });

  it('refuses a self-chosen role, a short password and a query object', async () => {
    const api = client();
    for (const bad of [
      { ...person, role: 'admin' },
      { ...person, password: 'short' },
      { ...person, email: { $ne: null } },
    ]) {
      const res = await api.post('/auth/register', null, bad);
      expect([res.status, codeOf(res)]).toEqual([400, 'VALIDATION']);
    }
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const api = client();
    await api.post('/auth/register', null, person);
    const wrong = await api.post('/auth/login', null, { email: person.email, password: 'nope' });
    const unknown = await api.post('/auth/login', null, { email: 'x@campus.test', password: 'n' });
    expect([wrong.status, codeOf(wrong)]).toEqual([401, 'INVALID_CREDENTIALS']);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('limits failed logins per account, also from changing addresses', async () => {
    const api = client();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const res = await api.post(
        '/auth/login',
        null,
        { email: i % 2 ? 'x@campus.test' : ' X@Campus.test ', password: 'n' },
        { 'X-Forwarded-For': `203.0.113.${i}` },
      );
      statuses.push(res.status);
    }
    expect(statuses).toEqual([...Array<number>(10).fill(401), 429]);
    // Another account on the same campus network is not affected.
    const other = await api.post('/auth/login', null, { email: 'y@campus.test', password: 'n' });
    expect(other.status).toBe(401);
  });

  it('does not count successful logins, so a shared network is not locked out', async () => {
    const api = client();
    await api.post('/auth/register', null, person);
    for (let i = 0; i < 12; i += 1) {
      const res = await api.post('/auth/login', null, {
        email: person.email,
        password: person.password,
      });
      expect(res.status).toBe(200);
    }
  });

  it('refuses a + address, which would be a second account on one mailbox', async () => {
    const res = await client().post('/auth/register', null, {
      ...person,
      email: 'asha+2@campus.test',
    });
    expect([res.status, codeOf(res)]).toEqual([400, 'VALIDATION']);
  });
});

describe('tokens and roles', () => {
  it('refuses a missing, broken or orphaned token', async () => {
    const api = client();
    const ghost = await makeUser();
    await User.deleteMany({});
    for (const res of [
      await api.get('/auth/me'),
      await api.get('/auth/me', null, undefined, { Authorization: 'Bearer abc.def.ghi' }),
      await api.get('/auth/me', ghost),
    ]) {
      expect([res.status, codeOf(res)]).toEqual([401, 'UNAUTHORIZED']);
    }
  });

  it('orders the roles student < staff < admin', async () => {
    const app = express();
    app.get('/staff', authenticate, requireRole('staff'), (_req, res) => void res.json({}));
    app.get('/admin', authenticate, requireRole('admin'), (_req, res) => void res.json({}));
    app.use(errorHandler);
    const expected = { student: [403, 403], staff: [200, 403], admin: [200, 200] } as const;
    for (const role of ['student', 'staff', 'admin'] as const) {
      const { token } = await makeUser(role);
      const get = (path: string) => request(app).get(path).set('Authorization', `Bearer ${token}`);
      expect([(await get('/staff')).status, (await get('/admin')).status]).toEqual(expected[role]);
    }
  });
});
