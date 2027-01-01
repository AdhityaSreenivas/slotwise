import type { ClientSession } from 'mongoose';
import { User } from '../auth/model.js';
import { Resource } from '../resources/model.js';
import type { BookingDoc } from './model.js';

/** Adds the resource and user names with two queries, however many bookings there are. */
export async function serializeBookings(bookings: BookingDoc[], session?: ClientSession) {
  const options = { session: session ?? null };
  const resources = await Resource.find(
    { _id: { $in: bookings.map((booking) => booking.resourceId) } },
    'name',
    options,
  ).lean();
  const users = await User.find(
    { _id: { $in: bookings.flatMap((booking) => booking.userId ?? []) } },
    'name',
    options,
  ).lean();
  const names = new Map([...resources, ...users].map((doc) => [doc._id.toHexString(), doc.name]));

  return bookings.map((booking) => ({
    id: booking._id.toHexString(),
    resourceId: booking.resourceId.toHexString(),
    resourceName: names.get(booking.resourceId.toHexString()) ?? '',
    userId: booking.userId?.toHexString() ?? null,
    userName: booking.walkInName ?? names.get(booking.userId?.toHexString() ?? '') ?? '',
    start: booking.start.toISOString(),
    end: booking.end.toISOString(),
    status: booking.status,
    source: booking.source,
    checkInOpensAt: booking.checkInOpensAt.toISOString(),
    checkInClosesAt: booking.checkInClosesAt.toISOString(),
    createdAt: booking.createdAt.toISOString(),
  }));
}
export type BookingJson = Awaited<ReturnType<typeof serializeBookings>>[number];

export async function serializeBooking(
  booking: BookingDoc,
  session?: ClientSession,
): Promise<BookingJson> {
  const [json] = await serializeBookings([booking], session);
  return json!;
}
