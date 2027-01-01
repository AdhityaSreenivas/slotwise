import type { ClientSession } from 'mongoose';
import { policy } from '../../config.js';
import { addMinutes, formatCampus } from '../../lib/time.js';
import type { UserDoc } from '../auth/model.js';
import { notify } from '../notifications/service.js';
import type { ResourceDoc } from '../resources/model.js';
import { Booking, type BookingDoc } from './model.js';

export interface BookingRequest {
  resource: ResourceDoc;
  start: Date;
  end: Date;
  now: Date;
  by: { user: UserDoc } | { walkInName: string };
}

/** Check-in normally closes 15 minutes after the start. */
function checkInWindow(start: Date, end: Date, now: Date) {
  // Someone who takes a slot that has already begun gets the same time to arrive.
  const from = start > now ? start : now;
  const closes = addMinutes(from, policy.checkInClosesAfterMinutes);
  return {
    checkInOpensAt: addMinutes(start, -policy.checkInOpensBeforeMinutes),
    checkInClosesAt: closes < end ? closes : end,
  };
}

/** Saves the booking and its confirmation. The caller takes the claims in the same transaction. */
export async function insertBooking(
  session: ClientSession,
  { resource, start, end, now, by }: BookingRequest,
): Promise<BookingDoc> {
  const user = 'user' in by ? by.user : null;
  const reminderIsDue = addMinutes(start, -policy.reminderBeforeMinutes) <= now;
  const [booking] = await Booking.create(
    [
      {
        resourceId: resource._id,
        userId: user?._id ?? null,
        walkInName: 'walkInName' in by ? by.walkInName : null,
        source: user ? 'app' : 'walk_in',
        // A walk-in for a slot in progress is standing at the desk.
        status: !user && start <= now ? 'checked_in' : 'confirmed',
        start,
        end,
        ...checkInWindow(start, end, now),
        // Booked less than 30 minutes ahead: the confirmation already is the reminder.
        reminderSentAt: reminderIsDue ? now : null,
        createdAt: now,
      },
    ],
    { session },
  );
  if (user) {
    await notify(session, {
      userId: user._id,
      type: 'booking_confirmed',
      title: `${resource.name} is booked`,
      body: `${formatCampus(start)}. Check in with the code at the ${resource.type} by ${formatCampus(booking!.checkInClosesAt)}, or the slot goes to someone else.`,
      link: `/bookings/${booking!._id.toHexString()}`,
    });
  }
  return booking!;
}
