import type { ClientSession, Types } from 'mongoose';
import { inTransaction } from '../../db.js';
import { audit } from '../../lib/audit.js';
import { AppError, isDuplicateKey } from '../../lib/errors.js';
import { afterCursor, toPage } from '../../lib/pagination.js';
import { addDays, formatCampus, parseCampusDate } from '../../lib/time.js';
import type { UserDoc } from '../auth/model.js';
import { assertCheckInOpen, markCheckedIn } from '../bookings/check-in.js';
import { claimSlots, conflictError, releaseClaims, slotStarts } from '../bookings/claims.js';
import { insertBooking } from '../bookings/create.js';
import { Booking, LIVE_STATUSES, SLOT_CLAIM_INDEX, type BookingDoc } from '../bookings/model.js';
import { assertBookableRange } from '../bookings/rules.js';
import { serializeBooking, serializeBookings, type BookingJson } from '../bookings/serialize.js';
import { findBooking } from '../bookings/service.js';
import { notify } from '../notifications/service.js';
import { getResource } from '../resources/service.js';
import { offerFreeSlots } from '../waitlist/offers.js';
import type { BookingsQuery, WalkInInput } from './schema.js';

export async function listBookings(query: BookingsQuery) {
  const dayStart = query.date && parseCampusDate(query.date);
  const rows = await Booking.find({
    ...(dayStart && { start: { $gte: dayStart, $lt: addDays(dayStart, 1) } }),
    ...(query.resourceId && { resourceId: query.resourceId }),
    ...afterCursor(query),
  })
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const { items, nextCursor } = toPage(rows, query);
  return { bookings: await serializeBookings(items), nextCursor };
}

/** Same claims, so the same clash rules. The limits per account do not apply to a guest. */
export async function createWalkIn(
  actor: UserDoc,
  { resourceId, start, end, name, note }: WalkInInput,
  now: Date,
): Promise<BookingJson> {
  const resource = await getResource(resourceId);
  assertBookableRange(resource, start, end, now, { allowStarted: true });
  try {
    const booking = await inTransaction(async (session) => {
      const created = await insertBooking(session, {
        resource,
        start,
        end,
        now,
        by: { walkInName: name },
      });
      await claimSlots(session, resourceId, slotStarts(resource, start, end), {
        bookingId: created._id,
      });
      await audit(session, {
        actorId: actor._id,
        action: 'walk_in.create',
        targetType: 'Booking',
        targetId: created._id,
        after: { name, note: note ?? null, resourceId, start, end },
      });
      return created;
    });
    return await serializeBooking(booking);
  } catch (error) {
    if (!isDuplicateKey(error, SLOT_CLAIM_INDEX)) throw error;
    throw await conflictError(resourceId, start, end);
  }
}

/** By hand, for example when the printed code is missing. The time window still applies. */
export async function staffCheckIn(
  actor: UserDoc,
  id: Types.ObjectId,
  now: Date,
): Promise<BookingJson> {
  const booking = await findBooking(id);
  if (booking.status === 'checked_in') return serializeBooking(booking);
  assertCheckInOpen(booking, now);
  const checkedIn = await inTransaction(async (session) => {
    const updated = await markCheckedIn(id, now, session);
    await audit(session, {
      actorId: actor._id,
      action: 'booking.check_in',
      targetType: 'Booking',
      targetId: id,
      before: { status: 'confirmed' },
      after: { status: 'checked_in' },
    });
    return updated;
  });
  return serializeBooking(checkedIn);
}

/** Cancels without a strike and tells the user why. Null when the booking is already over. */
export async function cancelForUser(
  session: ClientSession,
  id: Types.ObjectId,
  resourceName: string,
  reason: string,
  now: Date,
): Promise<BookingDoc | null> {
  const booking = await Booking.findOneAndUpdate(
    { _id: id, status: { $in: LIVE_STATUSES }, end: { $gt: now } },
    { status: 'admin_cancelled', cancelReason: reason },
    { session, new: true },
  );
  if (!booking) return null;
  await releaseClaims(session, { bookingId: id });
  if (booking.userId) {
    await notify(session, {
      userId: booking.userId,
      type: 'booking_cancelled_by_admin',
      title: `${resourceName}: your booking was cancelled`,
      body: `${formatCampus(booking.start)}. Reason: ${reason}. You did not get a strike.`,
      link: `/bookings/${id.toHexString()}`,
    });
  }
  return booking;
}

export async function staffCancel(
  actor: UserDoc,
  id: Types.ObjectId,
  reason: string,
  now: Date,
): Promise<BookingJson> {
  const { resourceId } = await findBooking(id);
  const { name } = await getResource(resourceId);
  const booking = await inTransaction(async (session) => {
    const before = await Booking.findById(id, 'status', { session }).lean();
    const cancelled = await cancelForUser(session, id, name, reason, now);
    if (!cancelled) {
      throw new AppError(409, 'NOT_CANCELLABLE', 'This booking can no longer be cancelled.');
    }
    await audit(session, {
      actorId: actor._id,
      action: 'booking.cancel',
      targetType: 'Booking',
      targetId: id,
      reason,
      before: { status: before?.status },
      after: { status: 'admin_cancelled' },
    });
    return cancelled;
  });
  await offerFreeSlots(now, resourceId);
  return serializeBooking(booking);
}
