import type { Types } from 'mongoose';
import { inTransaction } from '../../db.js';
import { AuditEntry, audit } from '../../lib/audit.js';
import { AppError, notFound } from '../../lib/errors.js';
import { afterCursor, toPage, type Page } from '../../lib/pagination.js';
import { addDays, minutesBetween, parseCampusDate, parseClock } from '../../lib/time.js';
import { User, serializeUser, type UserDoc } from '../auth/model.js';
import { Booking, LIVE_STATUSES } from '../bookings/model.js';
import { Resource, newCheckInCode, serializeResource } from '../resources/model.js';
import { WaitlistEntry } from '../waitlist/model.js';
import type { ResourcePatch, StatsQuery, UsersQuery } from './schema.js';

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function listUsers(query: UsersQuery) {
  const match = query.q && { $regex: escapeRegex(query.q), $options: 'i' };
  const rows = await User.find({
    ...(match && { $or: [{ name: match }, { email: match }] }),
    ...afterCursor(query),
  })
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const { items, nextCursor } = toPage(rows, query);
  return { users: items.map((user) => serializeUser(user)), nextCursor };
}

export async function clearStrikes(actor: UserDoc, id: Types.ObjectId, reason: string) {
  const user = await inTransaction(async (session) => {
    const before = await User.findOneAndUpdate(
      { _id: id },
      { strikes: [], suspendedUntil: null },
      { session, new: false },
    );
    if (!before) throw notFound('User');
    await audit(session, {
      actorId: actor._id,
      action: 'user.clear_strikes',
      targetType: 'User',
      targetId: id,
      reason,
      before: { strikes: before.toObject().strikes, suspendedUntil: before.suspendedUntil },
      after: { strikes: [], suspendedUntil: null },
    });
    return User.findById(id, null, { session });
  });
  return serializeUser(user!);
}

export async function patchResource(actor: UserDoc, id: Types.ObjectId, patch: ResourcePatch) {
  return inTransaction(async (session) => {
    const resource = await Resource.findById(id, null, { session });
    if (!resource) throw notFound('Resource');
    const before = serializeResource(resource);
    const { rules, ...fields } = patch;
    resource.set(fields);
    for (const [rule, value] of Object.entries(rules ?? {})) resource.set(`rules.${rule}`, value);

    // Hours off the slot grid would shift the slots under bookings that already exist, and two
    // overlapping bookings could then have different slot starts.
    const [opens, closes] = [parseClock(resource.openTime), parseClock(resource.closeTime)];
    const { slotMinutes } = resource;
    if (opens >= closes || opens % slotMinutes !== 0 || closes % slotMinutes !== 0) {
      throw new AppError(
        400,
        'VALIDATION',
        `Opening hours must be in steps of ${slotMinutes} minutes, and open before they close.`,
      );
    }
    await resource.save({ session });
    const after = serializeResource(resource);
    await audit(session, {
      actorId: actor._id,
      action: 'resource.update',
      targetType: 'Resource',
      targetId: id,
      before,
      after,
    });
    return after;
  });
}

export async function rotateCode(actor: UserDoc, id: Types.ObjectId): Promise<string> {
  const checkInCode = newCheckInCode();
  await inTransaction(async (session) => {
    const { matchedCount } = await Resource.updateOne({ _id: id }, { checkInCode }, { session });
    if (matchedCount === 0) throw notFound('Resource');
    // The code itself stays out of the audit log.
    await audit(session, {
      actorId: actor._id,
      action: 'resource.rotate_code',
      targetType: 'Resource',
      targetId: id,
    });
  });
  return checkInCode;
}

export async function listAudit(page: Page) {
  const rows = await AuditEntry.find(afterCursor(page))
    .sort({ _id: -1 })
    .limit(page.limit + 1);
  const { items, nextCursor } = toPage(rows, page);
  const actors = await User.find(
    { _id: { $in: items.map((item) => item.actorId) } },
    'name',
  ).lean();
  const names = new Map(actors.map((actor) => [actor._id.toHexString(), actor.name]));
  return {
    entries: items.map((item) => ({
      id: item._id.toHexString(),
      actorId: item.actorId.toHexString(),
      actorName: names.get(item.actorId.toHexString()) ?? '',
      action: item.action,
      targetType: item.targetType,
      targetId: item.targetId.toHexString(),
      reason: item.reason,
      createdAt: item.createdAt.toISOString(),
    })),
    nextCursor,
  };
}

const ratio = (part: number, whole: number) =>
  whole === 0 ? 0 : Math.round((part / whole) * 1000) / 1000;

/** Counts by the start of the slot. Rates are fractions from 0 to 1. Both dates are included. */
export async function getStats({ from, to }: StatsQuery) {
  const start = { $gte: parseCampusDate(from), $lt: addDays(parseCampusDate(to), 1) };
  const [bookings, waitlistFills, resources] = await Promise.all([
    Booking.find({ start }, 'status start end lateCancel').lean(),
    WaitlistEntry.countDocuments({ start, status: 'accepted' }),
    Resource.find({ isActive: true }, 'openTime closeTime').lean(),
  ]);
  const withStatus = (status: string) => bookings.filter((item) => item.status === status).length;
  const noShows = withStatus('no_show');
  const usedMinutes = bookings
    .filter((item) => LIVE_STATUSES.includes(item.status))
    .reduce((sum, item) => sum + minutesBetween(item.start, item.end), 0);
  const days = minutesBetween(start.$gte, start.$lt) / 1440;
  const openMinutes = resources.reduce(
    (sum, item) => sum + (parseClock(item.closeTime) - parseClock(item.openTime)) * days,
    0,
  );
  return {
    bookings: bookings.length,
    noShowRate: ratio(noShows, noShows + withStatus('checked_in')),
    utilisation: ratio(usedMinutes, openMinutes),
    waitlistFills,
    lateCancels: bookings.filter((item) => item.lateCancel).length,
  };
}
