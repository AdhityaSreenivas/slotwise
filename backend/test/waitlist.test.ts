import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Booking, SlotClaim } from '../src/modules/bookings/model.js';
import { Notification } from '../src/modules/notifications/model.js';
import { expireOffers, offerFreeSlots } from '../src/modules/waitlist/offers.js';
import {
  at,
  book,
  client,
  codeOf,
  makeResource,
  makeUser,
  travelTo,
  type TestUser,
} from './helpers.js';

interface Entry {
  id: string;
  status: string;
  position: number;
  offerExpiresAt: string | null;
}

/** A court booked by `holder` at 17:00 today, with `waiters` in line for it. */
async function line(waiters: number) {
  const api = client();
  const court = await makeResource();
  const holder = await makeUser();
  const booking = await book(holder, court, 0, '17:00');
  const slot = { resourceId: court.id as string, start: at(0, '17:00'), end: at(0, '18:00') };
  const people: (TestUser & { entry: Entry })[] = [];
  for (let i = 0; i < waiters; i += 1) {
    const user = await makeUser();
    const res = await api.post('/waitlist', user, slot);
    expect(res.status).toBe(201);
    people.push({ ...user, entry: (res.body as { entry: Entry }).entry });
  }
  const entryOf = async (user: TestUser) =>
    ((await api.get('/waitlist/me', user)).body as { entries: Entry[] }).entries[0]!;
  const accept = (user: (typeof people)[number], headers = {}) =>
    api.post(`/waitlist/${user.entry.id}/accept`, user, {}, headers);
  const free = () => api.post(`/bookings/${booking.id}/cancel`, holder);
  return { api, court, slot, holder, people, entryOf, accept, free };
}

describe('joining', () => {
  it('queues people in order and shows the count on the slot', async () => {
    const { api, court, people, entryOf } = await line(2);
    expect(people.map(({ entry }) => entry.position)).toEqual([1, 2]);
    expect(await entryOf(people[0]!)).toMatchObject({ status: 'waiting', offerExpiresAt: null });
    const day = await api.get(`/resources/${court.id}/availability?date=2027-01-05`);
    const { slots } = day.body as { slots: { waitlistCount: number }[] };
    expect(slots[11]?.waitlistCount).toBe(2);
  });

  it('refuses a free slot, a second entry, the holder and a suspended user', async () => {
    const { api, slot, holder, people } = await line(1);
    const free = { ...slot, start: at(0, '18:00'), end: at(0, '19:00') };
    const banned = await makeUser('student', { suspendedUntil: new Date(at(3, '09:00')) });
    const results = [
      await api.post('/waitlist', people[0], free),
      await api.post('/waitlist', people[0], slot),
      await api.post('/waitlist', holder, slot),
      await api.post('/waitlist', banned, slot),
    ];
    expect(results.map((res) => [res.status, codeOf(res)])).toEqual([
      [409, 'SLOT_FREE'],
      [409, 'ALREADY_WAITING'],
      [409, 'ALREADY_WAITING'],
      [403, 'SUSPENDED'],
    ]);
  });
});

describe('offers', () => {
  it('offers a freed slot to the first in line, holds it, and books it on accept', async () => {
    const { api, slot, people, entryOf, accept, free } = await line(2);
    const [first, second] = people as [(typeof people)[0], (typeof people)[0]];
    await free();
    expect(await entryOf(first)).toMatchObject({
      status: 'offered',
      offerExpiresAt: at(0, '09:10'),
    });
    expect(await entryOf(second)).toMatchObject({ status: 'waiting' });
    expect(await Notification.countDocuments({ userId: first.id, type: 'waitlist_offer' })).toBe(1);

    // Nobody can grab the slot while the offer is open.
    const sniper = await api.post('/bookings', await makeUser(), slot);
    expect(codeOf(sniper)).toBe('SLOT_TAKEN');
    const early = await accept(second);
    expect([early.status, codeOf(early)]).toEqual([409, 'NOT_OFFERED']);

    const key = { 'Idempotency-Key': randomUUID() };
    const taps = await Promise.all([accept(first, key), accept(first, key)]);
    expect(taps.map((res) => res.status).sort()).toEqual([200, 201]);
    expect(taps[0].body).toEqual(taps[1].body);
    expect(taps[0].body).toMatchObject({ booking: { status: 'confirmed', userId: first.id } });
    expect(await Booking.countDocuments({ status: 'confirmed' })).toBe(1);
    expect(await SlotClaim.countDocuments({ bookingId: { $exists: true } })).toBe(1);
    expect((await entryOf(first)).status).toBe('accepted');
  });

  it('passes an unanswered offer to the next person; accepting late gives 410', async () => {
    const { people, entryOf, accept, free } = await line(2);
    const [first, second] = people as [(typeof people)[0], (typeof people)[0]];
    await free();
    travelTo(0, '09:10');
    const late = await accept(first);
    expect([late.status, codeOf(late)]).toEqual([410, 'OFFER_EXPIRED']);
    expect(await expireOffers(new Date())).toBe(1);
    expect(await offerFreeSlots(new Date())).toBe(1);
    expect((await entryOf(first)).status).toBe('expired');
    expect(await entryOf(second)).toMatchObject({
      status: 'offered',
      offerExpiresAt: at(0, '09:20'),
    });
    expect((await accept(first)).status).toBe(410);
    expect((await accept(second)).status).toBe(201);
  });

  it('passes the offer on when the first person leaves the line', async () => {
    const { api, people, entryOf, free } = await line(2);
    const [first, second] = people as [(typeof people)[0], (typeof people)[0]];
    await free();
    expect((await api.delete(`/waitlist/${first.entry.id}`, second)).status).toBe(403);
    expect((await api.delete(`/waitlist/${first.entry.id}`, first)).status).toBe(204);
    expect((await entryOf(first)).status).toBe('cancelled');
    expect((await entryOf(second)).status).toBe('offered');
  });

  it('applies the personal limits when an offer is accepted', async () => {
    const { people, accept, free } = await line(1);
    const user = people[0]!;
    const other = await makeResource({ type: 'room' });
    await book(user, other, 1, '10:00');
    await book(user, other, 2, '10:00');
    await free();
    const res = await accept(user);
    expect(res.body).toMatchObject({ error: { details: { rule: 'maxActivePerUser' } } });
    expect(await SlotClaim.countDocuments({ waitlistEntryId: { $exists: true } })).toBe(1);
  });
});
