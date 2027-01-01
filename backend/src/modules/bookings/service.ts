import type { Types } from 'mongoose';
import { inTransaction } from '../../db.js';
import { AppError, forbidden, isDuplicateKey, notFound } from '../../lib/errors.js';
import { runIdempotent, type Outcome } from '../../lib/idempotency.js';
import { afterCursor, toPage } from '../../lib/pagination.js';
import { policy } from '../../config.js';
import { minutesBetween } from '../../lib/time.js';
import { hasRole } from '../auth/middleware.js';
import type { UserDoc } from '../auth/model.js';
import { assertEmailVerified } from '../auth/verification.js';
import { addStrike } from '../auth/strikes.js';
import { effectiveRules } from '../resources/model.js';
import { getResource } from '../resources/service.js';
import { offerFreeSlots } from '../waitlist/offers.js';
import { assertCheckInCode, assertCheckInOpen, markCheckedIn } from './check-in.js';
import { claimSlots, conflictError, releaseClaims, slotStarts } from './claims.js';
import { insertBooking } from './create.js';
import { Booking, LIVE_STATUSES, SLOT_CLAIM_INDEX, type BookingDoc } from './model.js';
import { assertBookableRange, assertNotSuspended, assertUserLimits, lockUser } from './rules.js';
import type { MyBookingsQuery, SlotRange } from './schema.js';
import { serializeBooking, serializeBookings, type BookingJson } from './serialize.js';

export async function createBooking(
  userId: Types.ObjectId,
  { resourceId, start, end }: SlotRange,
  idempotencyKey: string | undefined,
  now: Date,
): Promise<Outcome<BookingJson>> {
  const request = ['book', resourceId, start.getTime(), end.getTime()].join(':');
  return runIdempotent(userId, idempotencyKey, request, async (remember) => {
    const resource = await getResource(resourceId);
    assertBookableRange(resource, start, end, now);
    try {
      return await inTransaction(async (session) => {
        const user = await lockUser(session, userId);
        assertEmailVerified(user);
        assertNotSuspended(user, now);
        await assertUserLimits(session, user, resource, start, end, now);
        const booking = await insertBooking(session, { resource, start, end, now, by: { user } });
        await claimSlots(session, resourceId, slotStarts(resource, start, end), {
          bookingId: booking._id,
        });
        const json = await serializeBooking(booking, session);
        await remember(session, json);
        return json;
      });
    } catch (error) {
      if (!isDuplicateKey(error, SLOT_CLAIM_INDEX)) throw error;
      throw await conflictError(resourceId, start, end, userId);
    }
  });
}

export async function listMyBookings(userId: Types.ObjectId, query: MyBookingsQuery, now: Date) {
  const live = { status: { $in: LIVE_STATUSES }, end: { $gt: now } };
  const when = { upcoming: live, past: { $nor: [live] } };
  const rows = await Booking.find({
    userId,
    ...(query.when && when[query.when]),
    ...afterCursor(query),
  })
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const { items, nextCursor } = toPage(rows, query);
  return { bookings: await serializeBookings(items), nextCursor };
}

export async function findBooking(id: Types.ObjectId): Promise<BookingDoc> {
  const booking = await Booking.findById(id);
  if (!booking) throw notFound('Booking');
  return booking;
}

const isOwner = (booking: BookingDoc, user: UserDoc) => booking.userId?.equals(user._id) ?? false;

export async function getBooking(id: Types.ObjectId, user: UserDoc): Promise<BookingJson> {
  const booking = await findBooking(id);
  if (!isOwner(booking, user) && !hasRole(user, 'staff')) throw forbidden();
  return serializeBooking(booking);
}

export const findOwnBooking = async (id: Types.ObjectId, user: UserDoc): Promise<BookingDoc> => {
  const booking = await findBooking(id);
  if (!isOwner(booking, user)) throw forbidden();
  return booking;
};

export async function cancelBooking(
  id: Types.ObjectId,
  user: UserDoc,
  reason: string | undefined,
  now: Date,
) {
  const { resourceId, start, createdAt } = await findOwnBooking(id, user);
  const { lateCancelMinutes } = effectiveRules(await getResource(resourceId));
  // A mistap on a slot that starts soon can be undone for a few minutes.
  const justBooked = minutesBetween(createdAt, now) < policy.cancelGraceMinutes;
  const strikeAdded = !justBooked && minutesBetween(now, start) < lateCancelMinutes;

  const booking = await inTransaction(async (session) => {
    const cancelled = await Booking.findOneAndUpdate(
      // Once the check-in window has closed this is a no-show, not a cancellation.
      { _id: id, status: 'confirmed', checkInClosesAt: { $gt: now } },
      { status: 'cancelled', cancelReason: reason ?? null, lateCancel: strikeAdded },
      { session, new: true },
    );
    if (!cancelled) {
      throw new AppError(409, 'NOT_CANCELLABLE', 'This booking can no longer be cancelled.');
    }
    await releaseClaims(session, { bookingId: id });
    if (strikeAdded) {
      await addStrike(session, user._id, { at: now, reason: 'late_cancel', bookingId: id });
    }
    return cancelled;
  });
  await offerFreeSlots(now, resourceId);
  return { booking: await serializeBooking(booking), strikeAdded };
}

export async function checkIn(
  id: Types.ObjectId,
  user: UserDoc,
  code: string,
  now: Date,
): Promise<BookingJson> {
  const booking = await findOwnBooking(id, user);
  if (booking.status === 'checked_in') return serializeBooking(booking); // A second tap is fine.
  assertCheckInOpen(booking, now);
  await assertCheckInCode(booking.resourceId, code);
  return serializeBooking(await markCheckedIn(id, now));
}
