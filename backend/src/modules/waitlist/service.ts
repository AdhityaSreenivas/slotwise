import type { Types } from 'mongoose';
import { inTransaction } from '../../db.js';
import { AppError, forbidden, isDuplicateKey, notFound } from '../../lib/errors.js';
import { runIdempotent, type Outcome } from '../../lib/idempotency.js';
import { afterCursor, toPage, type Page } from '../../lib/pagination.js';
import type { UserDoc } from '../auth/model.js';
import { assertEmailVerified } from '../auth/verification.js';
import { insertBooking } from '../bookings/create.js';
import { Booking, LIVE_STATUSES, SlotClaim } from '../bookings/model.js';
import {
  assertBookableRange,
  assertNotSuspended,
  assertUserLimits,
  lockUser,
} from '../bookings/rules.js';
import type { SlotRange } from '../bookings/schema.js';
import { serializeBooking, type BookingJson } from '../bookings/serialize.js';
import { Resource } from '../resources/model.js';
import { getResource } from '../resources/service.js';
import { ACTIVE_ENTRY, WAITLIST_INDEX, WaitlistEntry, type WaitlistDoc } from './model.js';
import { endOffer, offerFreeSlots } from './offers.js';

async function serializeEntry(entry: WaitlistDoc) {
  const resource = await Resource.findById(entry.resourceId, 'name').lean();
  const ahead = await WaitlistEntry.countDocuments({
    resourceId: entry.resourceId,
    status: { $in: ACTIVE_ENTRY },
    start: { $lt: entry.end },
    end: { $gt: entry.start },
    $or: [
      { createdAt: { $lt: entry.createdAt } },
      { createdAt: entry.createdAt, _id: { $lt: entry._id } },
    ],
  });
  return {
    id: entry._id.toHexString(),
    resourceId: entry.resourceId.toHexString(),
    resourceName: resource?.name ?? '',
    start: entry.start.toISOString(),
    end: entry.end.toISOString(),
    position: ACTIVE_ENTRY.includes(entry.status) ? ahead + 1 : 0,
    status: entry.status,
    offerExpiresAt: entry.offerExpiresAt?.toISOString() ?? null,
  };
}

export async function joinWaitlist(
  user: UserDoc,
  { resourceId, start, end }: SlotRange,
  now: Date,
) {
  assertEmailVerified(user);
  assertNotSuspended(user, now);
  const resource = await getResource(resourceId);
  assertBookableRange(resource, start, end, now);

  if (!(await SlotClaim.exists({ resourceId, slotStart: { $gte: start, $lt: end } }))) {
    throw new AppError(409, 'SLOT_FREE', 'This slot is free. Book it instead.');
  }
  const holdsIt = await Booking.exists({
    userId: user._id,
    resourceId,
    status: { $in: LIVE_STATUSES },
    start: { $lt: end },
    end: { $gt: start },
  });
  if (holdsIt) throw new AppError(409, 'ALREADY_WAITING', 'You already hold this slot.');
  try {
    const entry = await WaitlistEntry.create({
      resourceId,
      userId: user._id,
      start,
      end,
      createdAt: now,
    });
    return await serializeEntry(entry);
  } catch (error) {
    if (!isDuplicateKey(error, WAITLIST_INDEX)) throw error;
    throw new AppError(409, 'ALREADY_WAITING', 'You are already waiting for this slot.');
  }
}

export async function listMyEntries(userId: Types.ObjectId, page: Page) {
  const rows = await WaitlistEntry.find({ userId, ...afterCursor(page) })
    .sort({ _id: -1 })
    .limit(page.limit + 1);
  const { items, nextCursor } = toPage(rows, page);
  return { entries: await Promise.all(items.map(serializeEntry)), nextCursor };
}

async function findOwnEntry(id: Types.ObjectId, userId: Types.ObjectId): Promise<WaitlistDoc> {
  const entry = await WaitlistEntry.findById(id);
  if (!entry) throw notFound('Waitlist entry');
  if (!entry.userId.equals(userId)) throw forbidden();
  return entry;
}

function assertOfferOpen(entry: WaitlistDoc, now: Date): void {
  const ranOut = entry.status === 'offered' && entry.offerExpiresAt! <= now;
  if (entry.status === 'expired' || ranOut) {
    throw new AppError(410, 'OFFER_EXPIRED', 'This offer has run out.');
  }
  if (entry.status !== 'offered') {
    throw new AppError(409, 'NOT_OFFERED', 'There is no open offer for this entry.');
  }
}

export async function acceptOffer(
  id: Types.ObjectId,
  userId: Types.ObjectId,
  idempotencyKey: string | undefined,
  now: Date,
): Promise<Outcome<BookingJson>> {
  const { resourceId, start, end } = await findOwnEntry(id, userId);
  return runIdempotent(userId, idempotencyKey, `accept:${id.toHexString()}`, async (remember) => {
    const resource = await getResource(resourceId);
    return inTransaction(async (session) => {
      const user = await lockUser(session, userId);
      const entry = await WaitlistEntry.findById(id, null, { session });
      if (!entry) throw notFound('Waitlist entry');
      assertOfferOpen(entry, now);
      assertNotSuspended(user, now);
      assertBookableRange(resource, start, end, now, { allowStarted: true });
      await assertUserLimits(session, user, resource, start, end, now);

      await WaitlistEntry.updateOne({ _id: id }, { status: 'accepted' }, { session });
      const booking = await insertBooking(session, { resource, start, end, now, by: { user } });
      // The offer already holds the slots, so its claims move over to the booking.
      const moved = await SlotClaim.updateMany(
        { waitlistEntryId: id },
        { $set: { bookingId: booking._id }, $unset: { waitlistEntryId: 1 } },
        { session },
      );
      if (moved.modifiedCount === 0) throw new Error('An open offer held no claims');
      const json = await serializeBooking(booking, session);
      await remember(session, json);
      return json;
    });
  });
}

export async function leaveWaitlist(
  id: Types.ObjectId,
  userId: Types.ObjectId,
  now: Date,
): Promise<void> {
  const { resourceId } = await findOwnEntry(id, userId);
  const freed = await inTransaction(async (session) => {
    if (await endOffer(session, id, 'cancelled')) return true;
    await WaitlistEntry.updateOne(
      { _id: id, status: 'waiting' },
      { status: 'cancelled' },
      { session },
    );
    return false;
  });
  if (freed) await offerFreeSlots(now, resourceId);
}
