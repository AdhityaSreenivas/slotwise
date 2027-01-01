import type { ClientSession } from 'mongoose';
import { AppError, ruleViolation } from '../../lib/errors.js';
import {
  addDays,
  addMinutes,
  campusDayStart,
  campusDaysBetween,
  formatCampus,
  minuteOfCampusDay,
  minutesBetween,
  parseClock,
} from '../../lib/time.js';
import { User, isSuspended, type UserDoc } from '../auth/model.js';
import type { Types } from 'mongoose';
import { Resource, effectiveRules, type ResourceDoc } from '../resources/model.js';
import { Booking, LIVE_STATUSES } from './model.js';

/** Rules about the slot itself. They hold for students, walk-ins and the waitlist alike. */
export function assertBookableRange(
  resource: ResourceDoc,
  start: Date,
  end: Date,
  now: Date,
  { allowStarted = false } = {},
): void {
  const { slotMinutes, openTime, closeTime } = resource;
  if (end <= start) throw new AppError(400, 'VALIDATION', 'The end must be after the start.');
  if (!resource.isActive) {
    throw new AppError(409, 'SLOT_BLOCKED', `${resource.name} is closed at the moment.`);
  }

  const from = minuteOfCampusDay(start);
  const to = from + minutesBetween(start, end);
  if (from % slotMinutes !== 0 || to % slotMinutes !== 0) {
    throw ruleViolation('notOnSlotBoundary', `Slots here are ${slotMinutes} minutes long.`, {
      slotMinutes,
    });
  }
  // At the desk, or after a no-show, a slot that has begun can still be used until it ends.
  const tooLate = allowStarted ? addMinutes(start, slotMinutes) <= now : start <= now;
  if (tooLate) throw ruleViolation('inPast', 'This slot has already started.');
  if (from < parseClock(openTime) || to > parseClock(closeTime)) {
    throw ruleViolation('outsideHours', `Open from ${openTime} to ${closeTime}.`, {
      openTime,
      closeTime,
    });
  }
  const { maxAdvanceDays } = effectiveRules(resource);
  if (campusDaysBetween(now, start) > maxAdvanceDays) {
    throw ruleViolation('maxAdvanceDays', `Book at most ${maxAdvanceDays} days ahead.`, {
      limit: maxAdvanceDays,
    });
  }
}

export function assertNotSuspended(user: UserDoc, now: Date): void {
  if (!isSuspended(user, now)) return;
  throw new AppError(
    403,
    'SUSPENDED',
    `You cannot book until ${formatCampus(user.suspendedUntil!)}.`,
    { suspendedUntil: user.suspendedUntil!.toISOString() },
  );
}

/**
 * Writes to the user document first, so that parallel bookings by one user conflict and run one
 * after another. Without it each could count the old total and together pass the limits.
 */
export async function lockUser(session: ClientSession, userId: Types.ObjectId): Promise<UserDoc> {
  const user = await User.findByIdAndUpdate(
    userId,
    { $inc: { bookingSeq: 1 } },
    { session, new: true },
  );
  if (!user) throw new AppError(401, 'UNAUTHORIZED', 'This account no longer exists.');
  return user;
}

/** Rules about how much one person holds. Call after lockUser in the same transaction. */
export async function assertUserLimits(
  session: ClientSession,
  user: UserDoc,
  resource: ResourceDoc,
  start: Date,
  end: Date,
  now: Date,
): Promise<void> {
  const { maxActivePerUser, maxMinutesPerDay } = effectiveRules(resource);
  const mine = { userId: user._id, status: { $in: LIVE_STATUSES } };

  const active = await Booking.countDocuments({ ...mine, end: { $gt: now } }, { session });
  if (active >= maxActivePerUser) {
    throw ruleViolation(
      'maxActivePerUser',
      `You can hold ${maxActivePerUser} bookings at a time.`,
      {
        limit: maxActivePerUser,
      },
    );
  }

  // Holding two courts at one hour keeps a place from someone else. The same resource is left to
  // the slot claims, which answer SLOT_TAKEN.
  const elsewhere = await Booking.exists({
    ...mine,
    resourceId: { $ne: resource._id },
    start: { $lt: end },
    end: { $gt: start },
  }).session(session);
  if (elsewhere) {
    throw ruleViolation('twoPlacesAtOnce', 'You already have a booking at this time.');
  }

  const dayStart = campusDayStart(start);
  const sameType = await Resource.find({ type: resource.type }, '_id', { session }).lean();
  const sameDay = await Booking.find(
    {
      ...mine,
      resourceId: { $in: sameType.map(({ _id }) => _id) },
      start: { $gte: dayStart, $lt: addDays(dayStart, 1) },
    },
    'start end',
    { session },
  ).lean();
  const used = sameDay.reduce((sum, item) => sum + minutesBetween(item.start, item.end), 0);
  if (used + minutesBetween(start, end) > maxMinutesPerDay) {
    throw ruleViolation(
      'maxMinutesPerDay',
      `You can book ${maxMinutesPerDay} minutes per day on this type of resource.`,
      { limit: maxMinutesPerDay, used },
    );
  }
}
