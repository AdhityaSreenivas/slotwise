import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { AuditEntry } from '../src/lib/audit.js';
import { IdempotencyRecord } from '../src/lib/idempotency.js';
import { minuteOfCampusDay, campusDaysBetween, parseCampusDate } from '../src/lib/time.js';
import { SlotClaim } from '../src/modules/bookings/model.js';
import { WaitlistEntry } from '../src/modules/waitlist/model.js';

const id = () => new mongoose.Types.ObjectId();

describe('indexes', () => {
  it('refuses a second claim on the same slot', async () => {
    const claim = { resourceId: id(), slotStart: new Date() };
    await SlotClaim.init();
    await SlotClaim.create({ ...claim, bookingId: id() });
    await expect(SlotClaim.create({ ...claim, blockId: id() })).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('allows one active waitlist entry per user and slot, and any number of old ones', async () => {
    await WaitlistEntry.init();
    const now = new Date();
    const entry = { resourceId: id(), userId: id(), start: now, end: now, createdAt: now };
    await WaitlistEntry.create({ ...entry, status: 'expired' });
    await WaitlistEntry.create({ ...entry, status: 'expired' });
    await WaitlistEntry.create({ ...entry, status: 'waiting' });
    await expect(WaitlistEntry.create({ ...entry, status: 'offered' })).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('expires idempotency records after 24 hours', async () => {
    await IdempotencyRecord.init();
    await AuditEntry.init();
    const indexes = await IdempotencyRecord.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ expireAfterSeconds: 86_400 }));
  });
});

describe('campus time', () => {
  it('works in Asia/Kolkata across the UTC day line', () => {
    const lateEvening = new Date('2027-01-05T18:29:00.000Z'); // 23:59 on 5 January
    const midnight = new Date('2027-01-05T18:30:00.000Z'); // 00:00 on 6 January
    expect(minuteOfCampusDay(lateEvening)).toBe(23 * 60 + 59);
    expect(minuteOfCampusDay(midnight)).toBe(0);
    expect(campusDaysBetween(lateEvening, midnight)).toBe(1);
    expect(parseCampusDate('2027-01-06')).toEqual(midnight);
  });
});
