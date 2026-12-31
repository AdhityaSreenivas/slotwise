import { describe, expect, it } from 'vitest';
import { sweep } from '../src/lib/sweep.js';
import { User } from '../src/modules/auth/model.js';
import { Booking, SlotClaim } from '../src/modules/bookings/model.js';
import { Notification } from '../src/modules/notifications/model.js';
import { WaitlistEntry } from '../src/modules/waitlist/model.js';
import { at, book, client, codeOf, makeResource, makeUser, travelTo } from './helpers.js';

const nothing = { noShows: 0, offersExpired: 0, offersMade: 0, remindersSent: 0 };

async function noShowSetup() {
  const api = client();
  const court = await makeResource();
  const [absent, waiter] = [await makeUser(), await makeUser()];
  const booking = await book(absent, court, 0, '17:00');
  const slot = { resourceId: court.id as string, start: at(0, '17:00'), end: at(0, '18:00') };
  const joined = await api.post('/waitlist', waiter, slot);
  const entryId = (joined.body as { entry: { id: string } }).entry.id;
  return { api, court, absent, waiter, booking, slot, entryId };
}

describe('no-shows', () => {
  it('changes everything once, also when sweeps run in parallel', async () => {
    const { absent, waiter, booking } = await noShowSetup();
    travelTo(0, '17:14');
    expect(await sweep(new Date())).toEqual(nothing);
    travelTo(0, '17:15');
    const now = new Date();
    const results = await Promise.all([sweep(now), sweep(now), sweep(now)]);
    const total = (key: keyof typeof nothing) => results.reduce((sum, item) => sum + item[key], 0);
    expect([total('noShows'), total('offersMade')]).toEqual([1, 1]);

    expect((await Booking.findById(booking.id))?.status).toBe('no_show');
    expect((await User.findById(absent.id))?.strikes).toHaveLength(1);
    expect(await Notification.countDocuments({ userId: absent.id, type: 'no_show' })).toBe(1);
    expect(await Notification.countDocuments({ userId: waiter.id, type: 'waitlist_offer' })).toBe(
      1,
    );
    // The claim of the booking is gone; the only one left holds the slot for the offer.
    expect(await SlotClaim.countDocuments({ bookingId: booking.id })).toBe(0);
    expect(await SlotClaim.countDocuments()).toBe(1);
    expect(await sweep(now)).toEqual(nothing);
  });

  it('gives the person who takes over the slot their own time to check in', async () => {
    const { api, waiter, entryId } = await noShowSetup();
    travelTo(0, '17:20');
    await sweep(new Date());
    travelTo(0, '17:25');
    const accepted = await api.post(`/waitlist/${entryId}/accept`, waiter);
    expect(accepted.status).toBe(201);
    const { booking } = accepted.body as { booking: { id: string; checkInClosesAt: string } };
    expect(booking.checkInClosesAt).toBe(at(0, '17:40'));
    expect(await sweep(new Date())).toEqual(nothing);
    const res = await api.post(`/bookings/${booking.id}/check-in`, waiter, { code: 'ABC234' });
    expect(res.status).toBe(200);
  });

  it('never marks someone who checked in, even when both happen at once', async () => {
    const { api, absent, booking } = await noShowSetup();
    travelTo(0, '17:14');
    const [checkIn] = await Promise.all([
      api.post(`/bookings/${booking.id}/check-in`, absent, { code: 'ABC234' }),
      sweep(new Date(at(0, '17:15'))),
    ]);
    const status = (await Booking.findById(booking.id))?.status;
    const strikes = (await User.findById(absent.id))?.strikes.length;
    expect([checkIn.status, status, strikes]).toEqual(
      checkIn.status === 200 ? [200, 'checked_in', 0] : [409, 'no_show', 1],
    );
  });

  it('catches up inside a request when the timer was asleep', async () => {
    const { api, absent, waiter } = await noShowSetup();
    travelTo(0, '17:30');
    const mine = await api.get('/bookings/me?when=past', absent);
    expect(mine.body).toMatchObject({ bookings: [{ status: 'no_show' }] });
    const entries = await api.get('/waitlist/me', waiter);
    expect(entries.body).toMatchObject({ entries: [{ status: 'offered' }] });
  });
});

describe('offers and reminders', () => {
  it('expires an offer once and hands it on, with parallel sweeps', async () => {
    const { api, absent, booking, slot, entryId } = await noShowSetup();
    const next = await makeUser();
    await api.post('/waitlist', next, slot);
    await api.post(`/bookings/${booking.id}/cancel`, absent);
    travelTo(0, '09:10');
    const now = new Date();
    const results = await Promise.all([sweep(now), sweep(now)]);
    expect(results.reduce((sum, item) => sum + item.offersExpired, 0)).toBe(1);
    expect(results.reduce((sum, item) => sum + item.offersMade, 0)).toBe(1);
    expect((await WaitlistEntry.findById(entryId))?.status).toBe('expired');
    expect((await WaitlistEntry.findOne({ userId: next.id }))?.status).toBe('offered');
  });

  it('skips a suspended person without blocking the line', async () => {
    const { api, absent, waiter, booking, slot } = await noShowSetup();
    const next = await makeUser();
    await api.post('/waitlist', next, slot);
    await User.updateOne({ _id: waiter.id }, { suspendedUntil: new Date(at(5, '09:00')) });
    await api.post(`/bookings/${booking.id}/cancel`, absent);
    expect((await WaitlistEntry.findOne({ userId: next.id }))?.status).toBe('offered');
  });

  it('reminds once, 30 minutes before the start', async () => {
    const user = await makeUser();
    await book(user, await makeResource(), 0, '17:00');
    travelTo(0, '16:29');
    expect((await sweep(new Date())).remindersSent).toBe(0);
    travelTo(0, '16:30');
    const now = new Date();
    const results = await Promise.all([sweep(now), sweep(now)]);
    expect(results.reduce((sum, item) => sum + item.remindersSent, 0)).toBe(1);
    expect(await Notification.countDocuments({ userId: user.id, type: 'reminder' })).toBe(1);
  });
});

describe('POST /internal/sweep', () => {
  it('needs the secret and reports the counts', async () => {
    const api = client();
    for (const secret of ['', 'wrong']) {
      const res = await api.post('/internal/sweep', null, undefined, { 'X-Cron-Secret': secret });
      expect([res.status, codeOf(res)]).toEqual([401, 'UNAUTHORIZED']);
    }
    const ok = await api.post('/internal/sweep', null, undefined, {
      'X-Cron-Secret': 'test-cron-secret-123',
    });
    expect([ok.status, ok.body]).toEqual([200, nothing]);
  });
});
