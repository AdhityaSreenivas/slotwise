import { describe, expect, it } from 'vitest';
import { AuditEntry } from '../src/lib/audit.js';
import { User } from '../src/modules/auth/model.js';
import { Booking, SlotClaim } from '../src/modules/bookings/model.js';
import { Notification } from '../src/modules/notifications/model.js';
import { WaitlistEntry } from '../src/modules/waitlist/model.js';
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

const range = (resource: { id?: unknown }, day: number, from: string, to: string) => ({
  resourceId: resource.id as string,
  start: at(day, from),
  end: at(day, to),
});
const reason = 'Floor repair';

describe('access', () => {
  it('keeps students out, and staff out of the admin routes', async () => {
    const api = client();
    const [student, staff] = [await makeUser(), await makeUser('staff')];
    const statuses = async (path: string) => [
      (await api.get(path)).status,
      (await api.get(path, student)).status,
      (await api.get(path, staff)).status,
    ];
    expect(await statuses('/admin/bookings')).toEqual([401, 403, 200]);
    for (const path of ['/admin/users', '/admin/audit', '/admin/stats?from=x&to=y']) {
      expect(await statuses(path)).toEqual([401, 403, 403]);
    }
    expect((await api.post('/admin/blocks', staff, {})).status).toBe(403);
  });
});

describe('blocks', () => {
  it('cancels clashing bookings without a strike, tells the users, and closes the slots', async () => {
    const api = client();
    const admin = await makeUser('admin');
    const court = await makeResource();
    const [hit, safe] = [await makeUser(), await makeUser()];
    const clash = await book(hit, court, 1, '17:00', '19:00');
    const kept = await book(safe, court, 1, '20:00');

    // 18:30 to 19:30 touches the slots at 18:00 and 19:00.
    const res = await api.post('/admin/blocks', admin, {
      ...range(court, 1, '18:30', '19:30'),
      reason,
    });
    expect(res.status).toBe(201);
    const { block } = res.body as { block: { id: string } };
    expect(res.body).toMatchObject({ cancelledBookingIds: [clash.id], block: { reason } });
    expect((await Booking.findById(clash.id))?.status).toBe('admin_cancelled');
    expect((await Booking.findById(kept.id))?.status).toBe('confirmed');
    expect((await User.findById(hit.id))?.strikes).toHaveLength(0);
    const told = { userId: hit.id, type: 'booking_cancelled_by_admin' };
    expect(await Notification.countDocuments(told)).toBe(1);

    const day = await api.get(`/resources/${court.id}/availability?date=2027-01-06`);
    const { slots } = day.body as { slots: { status: string }[] };
    expect(slots.slice(11, 15).map((slot) => slot.status)).toEqual([
      'free',
      'blocked',
      'blocked',
      'booked',
    ]);
    const refused = await api.post('/bookings', hit, range(court, 1, '18:00', '19:00'));
    expect([refused.status, codeOf(refused)]).toEqual([409, 'SLOT_BLOCKED']);

    const listed = await api.get('/admin/blocks', admin);
    expect(listed.body).toEqual({ blocks: [block] });
    expect((await api.delete(`/admin/blocks/${block.id}`, admin)).status).toBe(204);
    await book(hit, court, 1, '18:00');
    const actions = (await AuditEntry.find()).map((entry) => entry.action);
    expect(actions).toEqual(['block.create', 'block.delete']);
  });

  it('wins or loses cleanly against a booking made at the same moment', async () => {
    const api = client();
    const admin = await makeUser('admin');
    const court = await makeResource();
    const users = await Promise.all(Array.from({ length: 5 }, () => makeUser()));
    const body = range(court, 1, '17:00', '18:00');
    const [block] = await Promise.all([
      api.post('/admin/blocks', admin, { ...body, reason }),
      ...users.map((user) => api.post('/bookings', user, body)),
    ]);
    expect(block.status).toBe(201);
    expect(await Booking.countDocuments({ status: 'confirmed' })).toBe(0);
    expect(await SlotClaim.countDocuments({ blockId: { $exists: true } })).toBe(1);
  });

  it('puts an open offer back in line and offers the slot again when the block is lifted', async () => {
    const api = client();
    const admin = await makeUser('admin');
    const court = await makeResource();
    const [holder, waiter] = [await makeUser(), await makeUser()];
    const { id } = await book(holder, court, 1, '17:00');
    await api.post('/waitlist', waiter, range(court, 1, '17:00', '18:00'));
    await api.post(`/bookings/${id}/cancel`, holder);
    const status = async () => (await WaitlistEntry.findOne({ userId: waiter.id }))?.status;
    expect(await status()).toBe('offered');
    const res = await api.post('/admin/blocks', admin, {
      ...range(court, 0, '12:00', '13:00'),
      end: at(2, '12:00'),
      reason,
    });
    expect(await status()).toBe('waiting');
    const overlapping = await api.post('/admin/blocks', admin, {
      ...range(court, 1, '17:00', '18:00'),
      reason,
    });
    expect([overlapping.status, codeOf(overlapping)]).toEqual([409, 'SLOT_BLOCKED']);
    await api.delete(`/admin/blocks/${(res.body as { block: { id: string } }).block.id}`, admin);
    expect(await status()).toBe('offered');
  });
});

describe('walk-ins', () => {
  it('follows the same clash rules as the app, in both directions', async () => {
    const api = client();
    const staff = await makeUser('staff');
    const court = await makeResource();
    await book(await makeUser(), court, 1, '17:00');
    const walkIn = (from: string, to: string) =>
      api.post('/admin/walk-ins', staff, { ...range(court, 1, from, to), name: 'Ravi (paper)' });
    const clash = await walkIn('16:00', '18:00');
    expect([clash.status, codeOf(clash)]).toEqual([409, 'SLOT_TAKEN']);
    const ok = await walkIn('18:00', '19:00');
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({
      booking: { userId: null, userName: 'Ravi (paper)', source: 'walk_in', status: 'confirmed' },
    });
    const app = await api.post('/bookings', await makeUser(), range(court, 1, '18:00', '19:00'));
    expect(codeOf(app)).toBe('SLOT_TAKEN');
    const outside = await walkIn('22:00', '23:00');
    expect(codeOf(outside)).toBe('RULE_VIOLATION');
    expect(await AuditEntry.countDocuments({ action: 'walk_in.create' })).toBe(1);
  });

  it('can use a slot that has already begun, and counts as present', async () => {
    const api = client();
    const staff = await makeUser('staff');
    const court = await makeResource();
    travelTo(0, '17:20');
    const body = { ...range(court, 0, '17:00', '18:00'), name: 'Ravi' };
    const res = await api.post('/admin/walk-ins', staff, body);
    expect((res.body as BookingBody).booking.status).toBe('checked_in');
    const over = await api.post('/admin/walk-ins', staff, {
      ...range(court, 0, '16:00', '17:00'),
      name: 'Ravi',
    });
    expect(over.body).toMatchObject({ error: { details: { rule: 'inPast' } } });
  });
});

describe('bookings at the desk', () => {
  it('checks someone in by hand inside the window, once in the audit log', async () => {
    const api = client();
    const staff = await makeUser('staff');
    const { id } = await book(await makeUser(), await makeResource(), 0, '17:00');
    const early = await api.post(`/admin/bookings/${id}/check-in`, staff);
    expect(codeOf(early)).toBe('CHECKIN_NOT_OPEN');
    travelTo(0, '17:05');
    const ok = await api.post(`/admin/bookings/${id}/check-in`, staff);
    expect((ok.body as BookingBody).booking.status).toBe('checked_in');
    expect((await api.post(`/admin/bookings/${id}/check-in`, staff)).status).toBe(200);
    expect(await AuditEntry.countDocuments({ action: 'booking.check_in' })).toBe(1);
  });

  it('cancels with a reason, without a strike, and lists a day', async () => {
    const api = client();
    const staff = await makeUser('staff');
    const user = await makeUser();
    const court = await makeResource();
    const { id } = await book(user, court, 0, '10:00');
    const other = await book(await makeUser(), court, 1, '10:00');
    const day = await api.get(`/admin/bookings?date=2027-01-05&resourceId=${court.id}`, staff);
    expect((day.body as { bookings: { id: string }[] }).bookings.map((item) => item.id)).toEqual([
      id,
    ]);

    expect((await api.post(`/admin/bookings/${id}/cancel`, staff, {})).status).toBe(400);
    travelTo(0, '09:55');
    const res = await api.post(`/admin/bookings/${id}/cancel`, staff, { reason });
    expect((res.body as BookingBody).booking.status).toBe('admin_cancelled');
    expect((await User.findById(user.id))?.strikes).toHaveLength(0);
    const again = await api.post(`/admin/bookings/${id}/cancel`, staff, { reason });
    expect([again.status, codeOf(again)]).toEqual([409, 'NOT_CANCELLABLE']);
    expect((await Booking.findById(other.id))?.status).toBe('confirmed');
  });
});

describe('users, resources and reports', () => {
  it('clears strikes with a reason and an audit entry that keeps what was there', async () => {
    const api = client();
    const admin = await makeUser('admin');
    const strike = { at: new Date(), reason: 'no_show' as const, bookingId: admin._id };
    const user = await makeUser('student', {
      strikes: [strike, strike, strike],
      suspendedUntil: new Date(at(7, '09:00')),
    });
    const found = await api.get(`/admin/users?q=${encodeURIComponent(user.user.email)}`, admin);
    expect(found.body).toMatchObject({ users: [{ id: user.id, strikes: 3 }] });
    const everyone = await api.get('/admin/users?q=.*', admin); // Text, not a pattern.
    expect(everyone.body).toMatchObject({ users: [] });

    const path = `/admin/users/${user.id}/clear-strikes`;
    expect((await api.post(path, admin, {})).status).toBe(400);
    const res = await api.post(path, admin, { reason: 'Hospital visit' });
    expect(res.body).toMatchObject({ user: { strikes: 0, suspendedUntil: null } });
    await book(user, await makeResource(), 1, '17:00');
    const entry = await AuditEntry.findOne({ action: 'user.clear_strikes' }).lean();
    expect(entry).toMatchObject({ reason: 'Hospital visit' });
    expect((entry?.before as { strikes: object[] }).strikes).toHaveLength(3);
    const log = await api.get('/admin/audit', admin);
    expect(log.body).toMatchObject({
      entries: [{ actorName: admin.user.name, targetId: user.id, reason: 'Hospital visit' }],
    });
  });

  it('changes rules and hours, but only hours that keep the slot grid', async () => {
    const api = client();
    const admin = await makeUser('admin');
    const court = await makeResource();
    const patch = (body: object) => api.patch(`/admin/resources/${court.id}`, admin, body);
    const res = await patch({
      rules: { maxActivePerUser: 4 },
      openTime: '07:00',
      closeTime: '24:00',
    });
    expect(res.body).toMatchObject({
      resource: { openTime: '07:00', rules: { maxActivePerUser: 4, maxAdvanceDays: 7 } },
    });
    for (const bad of [
      {},
      { openTime: '06:30' },
      { openTime: '23:00', closeTime: '08:00' },
      { checkInCode: 'AAAAAA' },
      { rules: { maxActivePerUser: 0 } },
    ]) {
      expect([bad, (await patch(bad)).status]).toEqual([bad, 400]);
    }
    expect(await AuditEntry.countDocuments()).toBe(1);

    await patch({ isActive: false });
    const closed = await api.post('/bookings', await makeUser(), range(court, 1, '17:00', '18:00'));
    expect(codeOf(closed)).toBe('SLOT_BLOCKED');
  });

  it('rotates the check-in code, and the old one stops working', async () => {
    const api = client();
    const court = await makeResource();
    const user = await makeUser();
    const { id } = await book(user, court, 0, '17:00');
    const res = await api.post(`/admin/resources/${court.id}/rotate-code`, await makeUser('staff'));
    const { checkInCode } = res.body as { checkInCode: string };
    expect(checkInCode).toMatch(/^[A-Z2-9]{6}$/);
    travelTo(0, '17:00');
    const tryCode = (code: string) => api.post(`/bookings/${id}/check-in`, user, { code });
    expect((await tryCode('ABC234')).status).toBe(400);
    expect((await tryCode(checkInCode)).status).toBe(200);
    expect(JSON.stringify(await AuditEntry.find().lean())).not.toContain(checkInCode);
  });

  it('counts the stats of a period', async () => {
    const api = client();
    const admin = await makeUser('admin');
    const court = await makeResource();
    const [good, absent, late] = [await makeUser(), await makeUser(), await makeUser()];
    const attended = await book(good, court, 0, '10:00');
    await book(absent, court, 0, '11:00');
    const dropped = await book(late, court, 0, '12:00');
    travelTo(0, '10:00');
    await api.post(`/bookings/${attended.id}/check-in`, good, { code: 'ABC234' });
    travelTo(0, '11:30');
    await api.post(`/bookings/${dropped.id}/cancel`, late);
    const res = await api.get('/admin/stats?from=2027-01-05&to=2027-01-05', admin);
    expect(res.body).toEqual({
      bookings: 3,
      noShowRate: 0.5,
      utilisation: 0.063, // 60 of 960 open minutes.
      waitlistFills: 0,
      lateCancels: 1,
    });
    expect((await api.get('/admin/stats?from=2027-01-06&to=2027-01-05', admin)).status).toBe(400);
  });
});
