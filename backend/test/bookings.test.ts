import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { User } from '../src/modules/auth/model.js';
import { Booking, SlotClaim } from '../src/modules/bookings/model.js';
import { Notification } from '../src/modules/notifications/model.js';
import {
  at,
  book,
  client,
  codeOf,
  makeResource,
  makeUser,
  travelTo,
  type BookingBody,
} from './helpers.js';

const slot = (resource: { id?: unknown }, day: number, from: string, to: string) => ({
  resourceId: resource.id as string,
  start: at(day, from),
  end: at(day, to),
});
const count = (codes: (string | undefined)[], code: string) =>
  codes.filter((item) => item === code).length;

describe('double booking', () => {
  it('lets exactly one of 20 parallel users win a slot', async () => {
    const api = client();
    const court = await makeResource();
    const users = await Promise.all(Array.from({ length: 20 }, () => makeUser()));
    const results = await Promise.all(
      users.map((user) => api.post('/bookings', user, slot(court, 1, '17:00', '18:00'))),
    );
    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    const lost = results.filter((res) => res.status === 409);
    expect(count(lost.map(codeOf), 'SLOT_TAKEN')).toBe(19);
    expect(await SlotClaim.countDocuments()).toBe(1);
    expect(await Booking.countDocuments()).toBe(1);
    // The losers leave nothing behind, not even a confirmation.
    expect(await Notification.countDocuments()).toBe(1);
  });

  it('refuses a 2-slot booking that overlaps a 1-slot booking, and takes neither slot', async () => {
    const court = await makeResource();
    await book(await makeUser(), court, 1, '18:00');
    const res = await client().post(
      '/bookings',
      await makeUser(),
      slot(court, 1, '17:00', '19:00'),
    );
    expect([res.status, codeOf(res)]).toEqual([409, 'SLOT_TAKEN']);
    expect(await SlotClaim.countDocuments()).toBe(1);
    await book(await makeUser(), court, 1, '17:00');
  });

  it('keeps one user inside the limits when they book many slots at once', async () => {
    const api = client();
    const user = await makeUser();
    const courts = await Promise.all(Array.from({ length: 6 }, () => makeResource()));
    const results = await Promise.all(
      courts.map((court, day) =>
        api.post('/bookings', user, slot(court, day + 1, '17:00', '18:00')),
      ),
    );
    expect(results.filter((res) => res.status === 201)).toHaveLength(2);
    expect(count(results.map(codeOf), 'RULE_VIOLATION')).toBe(4);
  });
});

describe('idempotency', () => {
  it('returns the first response again, also for a parallel double tap', async () => {
    const api = client();
    const user = await makeUser();
    const body = slot(await makeResource(), 1, '17:00', '18:00');
    const key = { 'Idempotency-Key': randomUUID() };
    const taps = await Promise.all([1, 2, 3].map(() => api.post('/bookings', user, body, key)));
    expect(taps.map((res) => res.status).sort()).toEqual([200, 200, 201]);
    const later = await api.post('/bookings', user, body, key);
    expect(later.status).toBe(200);
    for (const res of taps) expect(res.body).toEqual(later.body);
    expect(await Booking.countDocuments()).toBe(1);
  });

  it('keeps the keys of two users apart and refuses a key that is not a UUID', async () => {
    const api = client();
    const court = await makeResource();
    const key = { 'Idempotency-Key': randomUUID() };
    const one = await api.post(
      '/bookings',
      await makeUser(),
      slot(court, 1, '17:00', '18:00'),
      key,
    );
    const two = await api.post(
      '/bookings',
      await makeUser(),
      slot(court, 1, '18:00', '19:00'),
      key,
    );
    expect([one.status, two.status]).toEqual([201, 201]);
    const bad = await api.post('/bookings', await makeUser(), slot(court, 1, '19:00', '20:00'), {
      'Idempotency-Key': 'abc',
    });
    expect(codeOf(bad)).toBe('VALIDATION');
  });

  it('refuses a key that was already used for a different booking', async () => {
    const api = client();
    const user = await makeUser();
    const court = await makeResource();
    const key = { 'Idempotency-Key': randomUUID() };
    await api.post('/bookings', user, slot(court, 1, '17:00', '18:00'), key);
    const other = await api.post('/bookings', user, slot(court, 1, '18:00', '19:00'), key);
    expect([other.status, codeOf(other)]).toEqual([409, 'IDEMPOTENCY_KEY_REUSED']);
    expect(await Booking.countDocuments()).toBe(1);
  });

  it('does not store a failure, so the same key can be tried again', async () => {
    const api = client();
    const court = await makeResource();
    const first = await makeUser();
    const booking = await book(first, court, 1, '17:00');
    const user = await makeUser();
    const key = { 'Idempotency-Key': randomUUID() };
    const body = slot(court, 1, '17:00', '18:00');
    expect((await api.post('/bookings', user, body, key)).status).toBe(409);
    await api.post(`/bookings/${booking.id}/cancel`, first);
    expect((await api.post('/bookings', user, body, key)).status).toBe(201);
  });
});

describe('rules', () => {
  it.each([
    ['maxAdvanceDays', 8, '17:00', '18:00'],
    ['outsideHours', 1, '05:00', '06:00'],
    ['outsideHours', 1, '21:00', '23:00'],
    ['inPast', 0, '08:00', '09:00'],
    ['notOnSlotBoundary', 1, '17:30', '18:30'],
    ['notOnSlotBoundary', 1, '17:00', '17:30'],
    ['maxMinutesPerDay', 1, '17:00', '20:00'],
  ])('refuses %s (day %i, %s to %s)', async (rule, day, from, to) => {
    const court = await makeResource();
    const res = await client().post('/bookings', await makeUser(), slot(court, day, from, to));
    expect([res.status, codeOf(res)]).toEqual([422, 'RULE_VIOLATION']);
    expect(res.body).toMatchObject({ error: { details: { rule } } });
    expect(await SlotClaim.countDocuments()).toBe(0);
  });

  it('counts maxActivePerUser over all resources and lets a resource override it', async () => {
    const api = client();
    const user = await makeUser();
    const court = await makeResource();
    await book(user, court, 1, '17:00');
    await book(user, court, 2, '17:00');
    const third = await api.post('/bookings', user, slot(court, 3, '17:00', '18:00'));
    expect(third.body).toMatchObject({
      error: { details: { rule: 'maxActivePerUser', limit: 2 } },
    });
    await book(user, await makeResource({ rules: { maxActivePerUser: 3 } }), 3, '17:00');
  });

  it('adds up maxMinutesPerDay over courts but not over other types', async () => {
    const api = client();
    const user = await makeUser();
    const rules = { maxActivePerUser: 9 };
    await book(user, await makeResource({ rules }), 1, '08:00', '10:00');
    const other = await makeResource({ rules });
    const res = await api.post('/bookings', user, slot(other, 1, '17:00', '18:00'));
    expect(res.body).toMatchObject({ error: { details: { rule: 'maxMinutesPerDay', used: 120 } } });
    await book(user, await makeResource({ rules, type: 'room' }), 1, '17:00');
    await book(user, other, 2, '17:00');
  });

  it('refuses a second place at the same hour, also when both are booked at once', async () => {
    const api = client();
    const user = await makeUser();
    const [court, lab] = [await makeResource(), await makeResource({ name: 'Lab', type: 'room' })];
    const both = await Promise.all(
      [court, lab].map((place) => api.post('/bookings', user, slot(place, 1, '17:00', '18:00'))),
    );
    expect(both.map((res) => res.status).sort()).toEqual([201, 422]);
    const refused = both.find((res) => res.status === 422)!;
    expect(refused.body).toMatchObject({ error: { details: { rule: 'twoPlacesAtOnce' } } });
    expect((await api.post('/bookings', user, slot(lab, 1, '18:00', '19:00'))).status).toBe(201);
  });

  it('refuses a suspended user until the suspension ends', async () => {
    const court = await makeResource();
    const user = await makeUser('student', { suspendedUntil: new Date(at(2, '09:00')) });
    const res = await client().post('/bookings', user, slot(court, 1, '17:00', '18:00'));
    expect([res.status, codeOf(res)]).toEqual([403, 'SUSPENDED']);
    travelTo(2, '09:01');
    await book(user, court, 3, '17:00');
  });

  it('refuses bad input, unknown fields and a missing login', async () => {
    const api = client();
    const user = await makeUser();
    const good = slot(await makeResource(), 1, '17:00', '18:00');
    for (const body of [
      { ...good, userId: 'someone' },
      { ...good, start: 'tomorrow' },
      { ...good, end: good.start },
      { ...good, resourceId: { $ne: null } },
    ]) {
      const res = await api.post('/bookings', user, body);
      expect([res.status, codeOf(res)]).toEqual([400, 'VALIDATION']);
    }
    expect((await api.post('/bookings', null, good)).status).toBe(401);
  });
});

describe('reading bookings', () => {
  it('shows a booking to its owner and to staff only', async () => {
    const api = client();
    const owner = await makeUser();
    const { id } = await book(owner, await makeResource(), 1, '17:00');
    const mine = await api.get(`/bookings/${id}`, owner);
    expect((mine.body as BookingBody).booking).toEqual({
      id,
      resourceId: expect.any(String) as string,
      resourceName: 'Badminton Court 1',
      userId: owner.id,
      userName: owner.user.name,
      start: at(1, '17:00'),
      end: at(1, '18:00'),
      status: 'confirmed',
      source: 'app',
      checkInOpensAt: at(1, '16:50'),
      checkInClosesAt: at(1, '17:15'),
      createdAt: at(0, '09:00'),
    });
    expect((await api.get(`/bookings/${id}`, await makeUser('staff'))).status).toBe(200);
    expect((await api.get(`/bookings/${id}`, await makeUser())).status).toBe(403);
  });

  it('splits my bookings into upcoming and past, and marks my slot as mine', async () => {
    const api = client();
    const user = await makeUser();
    const court = await makeResource();
    const gone = await book(user, court, 1, '17:00');
    await api.post(`/bookings/${gone.id}/cancel`, user);
    const kept = await book(user, court, 2, '17:00');
    const ids = async (when: string) =>
      (
        (await api.get(`/bookings/me?when=${when}`, user)).body as { bookings: { id: string }[] }
      ).bookings.map((item) => item.id);
    expect(await ids('upcoming')).toEqual([kept.id]);
    expect(await ids('past')).toEqual([gone.id]);

    const path = `/resources/${court.id}/availability?date=2027-01-07`;
    const statusFor = async (viewer: typeof user | null) =>
      ((await api.get(path, viewer)).body as { slots: { status: string }[] }).slots[11]?.status;
    expect(await statusFor(user)).toBe('mine');
    expect(await statusFor(null)).toBe('booked');
  });
});

describe('cancelling', () => {
  it('frees the slot without a strike when it is early enough', async () => {
    const api = client();
    const user = await makeUser();
    const court = await makeResource();
    const { id } = await book(user, court, 0, '17:00');
    travelTo(0, '16:00');
    const res = await api.post(`/bookings/${id}/cancel`, user, { reason: 'Exam' });
    expect(res.body).toMatchObject({ booking: { status: 'cancelled' }, strikeAdded: false });
    expect((await User.findById(user.id))?.strikes).toHaveLength(0);
    await book(await makeUser(), court, 0, '17:00');
    const again = await api.post(`/bookings/${id}/cancel`, user);
    expect([again.status, codeOf(again)]).toEqual([409, 'NOT_CANCELLABLE']);
  });

  it('adds a strike for a late cancel, and the third strike suspends', async () => {
    const api = client();
    const old = { reason: 'no_show' as const, bookingId: (await makeUser())._id };
    const user = await makeUser('student', {
      strikes: [
        { ...old, at: new Date(at(-31, '09:00')) }, // Too old to count.
        { ...old, at: new Date(at(-2, '09:00')) },
      ],
    });
    const court = await makeResource();
    const first = await book(user, court, 0, '17:00');
    travelTo(0, '16:01');
    const late = await api.post(`/bookings/${first.id}/cancel`, user);
    expect(late.body).toMatchObject({ strikeAdded: true });
    const profile = async () => (await api.get('/auth/me', user)).body as object;
    expect(await profile()).toMatchObject({ user: { strikes: 2, suspendedUntil: null } });

    const second = await book(user, court, 0, '17:00');
    travelTo(0, '16:06'); // Past the five minutes in which a mistap is forgiven.
    await api.post(`/bookings/${second.id}/cancel`, user);
    expect(await profile()).toMatchObject({
      user: { strikes: 3, suspendedUntil: at(7, '16:06') },
    });
    const types = (await Notification.find({ userId: user.id })).map((item) => item.type);
    expect(count(types, 'strike')).toBe(2);
    expect(count(types, 'suspended')).toBe(1);
  });

  it('forgives a mistap: no strike in the first five minutes, even close to the start', async () => {
    const api = client();
    const user = await makeUser();
    const court = await makeResource();
    const quick = await book(user, court, 0, '10:00');
    travelTo(0, '09:04');
    const undone = await api.post(`/bookings/${quick.id}/cancel`, user);
    expect(undone.body).toMatchObject({ strikeAdded: false });
    const kept = await book(user, court, 0, '10:00');
    travelTo(0, '09:09');
    const late = await api.post(`/bookings/${kept.id}/cancel`, user);
    expect(late.body).toMatchObject({ strikeAdded: true });
  });

  it('cancels once when tapped twice at the same moment', async () => {
    const api = client();
    const user = await makeUser();
    const { id } = await book(user, await makeResource(), 0, '10:00');
    travelTo(0, '09:30');
    const both = await Promise.all([1, 2].map(() => api.post(`/bookings/${id}/cancel`, user)));
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await User.findById(user.id))?.strikes).toHaveLength(1);
  });

  it('is only for the owner', async () => {
    const { id } = await book(await makeUser(), await makeResource(), 1, '17:00');
    const res = await client().post(`/bookings/${id}/cancel`, await makeUser('admin'));
    expect([res.status, codeOf(res)]).toEqual([403, 'FORBIDDEN']);
  });
});
