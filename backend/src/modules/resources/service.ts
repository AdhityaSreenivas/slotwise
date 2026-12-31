import type { Types } from 'mongoose';
import { notFound } from '../../lib/errors.js';
import { afterCursor, toPage } from '../../lib/pagination.js';
import { addDays, addMinutes, parseCampusDate, parseClock } from '../../lib/time.js';
import { Booking, SlotClaim, type SlotClaimFields } from '../bookings/model.js';
import { ACTIVE_ENTRY, WaitlistEntry } from '../waitlist/model.js';
import { Resource, serializeResource, type ResourceDoc } from './model.js';
import type { ListQuery } from './schema.js';

type SlotStatus = 'free' | 'booked' | 'mine' | 'blocked' | 'past';

export async function listResources(query: ListQuery) {
  const rows = await Resource.find({
    ...(query.type && { type: query.type }),
    ...afterCursor(query),
  })
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const { items, nextCursor } = toPage(rows, query);
  return { resources: items.map(serializeResource), nextCursor };
}

export async function getResource(id: Types.ObjectId): Promise<ResourceDoc> {
  const resource = await Resource.findById(id);
  if (!resource) throw notFound('Resource');
  return resource;
}

export async function getAvailability(
  id: Types.ObjectId,
  date: string,
  userId: Types.ObjectId | undefined,
  now: Date,
) {
  const resource = await getResource(id);
  const dayStart = parseCampusDate(date);
  const dayEnd = addDays(dayStart, 1);

  const [claims, waiting] = await Promise.all([
    SlotClaim.find({ resourceId: id, slotStart: { $gte: dayStart, $lt: dayEnd } }).lean(),
    WaitlistEntry.find({
      resourceId: id,
      status: { $in: ACTIVE_ENTRY },
      start: { $lt: dayEnd },
      end: { $gt: dayStart },
    }).lean(),
  ]);
  const claimAt = new Map(claims.map((claim) => [claim.slotStart.getTime(), claim]));
  const mine = new Set<string>();
  if (userId) {
    const bookingIds = claims.flatMap((claim) => claim.bookingId ?? []);
    for (const { _id } of await Booking.find({ _id: { $in: bookingIds }, userId }, '_id').lean()) {
      mine.add(_id.toHexString());
    }
  }

  const statusOf = (start: Date, end: Date, claim: SlotClaimFields | undefined): SlotStatus => {
    // Your own slot stays visible while you are playing.
    if (end > now && claim?.bookingId && mine.has(claim.bookingId.toHexString())) return 'mine';
    if (start <= now) return 'past';
    if (claim?.blockId || !resource.isActive) return 'blocked';
    return claim ? 'booked' : 'free';
  };

  const slots = [];
  const closes = parseClock(resource.closeTime);
  for (
    let minute = parseClock(resource.openTime);
    minute + resource.slotMinutes <= closes;
    minute += resource.slotMinutes
  ) {
    const start = addMinutes(dayStart, minute);
    const end = addMinutes(start, resource.slotMinutes);
    slots.push({
      start: start.toISOString(),
      end: end.toISOString(),
      status: statusOf(start, end, claimAt.get(start.getTime())),
      waitlistCount: waiting.filter((entry) => entry.start < end && entry.end > start).length,
    });
  }
  return { resourceId: resource.id as string, date, slots };
}
