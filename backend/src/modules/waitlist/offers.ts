import type { ClientSession, Types } from 'mongoose';
import { policy } from '../../config.js';
import { inTransaction } from '../../db.js';
import { isDuplicateKey } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { addMinutes, formatCampus } from '../../lib/time.js';
import { User, isSuspended } from '../auth/model.js';
import { claimSlots, releaseClaims, slotStarts } from '../bookings/claims.js';
import { SLOT_CLAIM_INDEX, SlotClaim } from '../bookings/model.js';
import { notify } from '../notifications/service.js';
import { Resource, type ResourceDoc } from '../resources/model.js';
import { WaitlistEntry, type WaitlistDoc } from './model.js';

/**
 * Offers one entry its slot. The offer takes the claims itself, so the slot is really held for
 * these 10 minutes and two people can never hold an offer for the same slot.
 * Returns false when someone else got there first.
 */
async function offerEntry(entry: WaitlistDoc, resource: ResourceDoc, now: Date): Promise<boolean> {
  const expires = addMinutes(now, policy.offerMinutes);
  const offerExpiresAt = expires < entry.end ? expires : entry.end;
  try {
    return await inTransaction(async (session) => {
      const offered = await WaitlistEntry.findOneAndUpdate(
        { _id: entry._id, status: 'waiting' },
        { status: 'offered', offerExpiresAt },
        { session },
      );
      if (!offered) return false;
      await claimSlots(session, resource._id, slotStarts(resource, entry.start, entry.end), {
        waitlistEntryId: entry._id,
      });
      await notify(session, {
        userId: entry.userId,
        type: 'waitlist_offer',
        title: `${resource.name} is free for you`,
        body: `${formatCampus(entry.start)}. Accept by ${formatCampus(offerExpiresAt)}, or it goes to the next person.`,
        link: '/waitlist',
      });
      return true;
    });
  } catch (error) {
    if (isDuplicateKey(error, SLOT_CLAIM_INDEX)) return false;
    throw error;
  }
}

/**
 * Goes through the waiting entries, oldest first, and offers each one whose slots are all free.
 * It looks at the claims and not at an event, so an offer that was missed (a crash, a sleeping
 * server) is simply made by the next run.
 */
export async function offerFreeSlots(now: Date, resourceId?: Types.ObjectId): Promise<number> {
  const waiting = await WaitlistEntry.find({
    status: 'waiting',
    end: { $gt: now },
    ...(resourceId && { resourceId }),
  }).sort({ createdAt: 1, _id: 1 });

  let made = 0;
  for (const entry of waiting) {
    try {
      const slotStart = { $gte: entry.start, $lt: entry.end };
      if (await SlotClaim.exists({ resourceId: entry.resourceId, slotStart })) continue;
      const resource = await Resource.findById(entry.resourceId);
      if (!resource?.isActive) continue;
      const user = await User.findById(entry.userId);
      if (!user || isSuspended(user, now)) continue; // They could not accept it.
      if (await offerEntry(entry, resource, now)) made += 1;
    } catch (error) {
      logger.error({ err: error, entryId: entry.id as string }, 'could not make an offer');
    }
  }
  return made;
}

/** Ends an offer and frees its slots, if it is still open. */
export async function endOffer(
  session: ClientSession,
  id: Types.ObjectId,
  status: 'expired' | 'cancelled',
  condition: { offerExpiresAt?: { $lte: Date } } = {},
): Promise<boolean> {
  const ended = await WaitlistEntry.findOneAndUpdate(
    { _id: id, status: 'offered', ...condition },
    { status },
    { session },
  );
  if (!ended) return false;
  await releaseClaims(session, { waitlistEntryId: id });
  return true;
}

/** Expires offers nobody answered. Returns how many. Call offerFreeSlots next. */
export async function expireOffers(now: Date): Promise<number> {
  const due = { offerExpiresAt: { $lte: now } };
  let expired = 0;
  for (const { _id } of await WaitlistEntry.find({ status: 'offered', ...due }, '_id').lean()) {
    if (await inTransaction((session) => endOffer(session, _id, 'expired', due))) expired += 1;
  }
  // Nobody can be offered a slot that is over.
  await WaitlistEntry.updateMany({ status: 'waiting', end: { $lte: now } }, { status: 'expired' });
  return expired;
}
