import type { Types } from 'mongoose';
import { policy } from '../../config.js';
import { inTransaction } from '../../db.js';
import { audit } from '../../lib/audit.js';
import { AppError, isDuplicateKey, notFound, ruleViolation } from '../../lib/errors.js';
import { addDays, addMinutes, minuteOfCampusDay } from '../../lib/time.js';
import type { UserDoc } from '../auth/model.js';
import { claimSlots, releaseClaims, slotStarts } from '../bookings/claims.js';
import { Booking, LIVE_STATUSES, SLOT_CLAIM_INDEX } from '../bookings/model.js';
import type { ResourceDoc } from '../resources/model.js';
import { getResource } from '../resources/service.js';
import { WaitlistEntry } from '../waitlist/model.js';
import { offerFreeSlots } from '../waitlist/offers.js';
import { cancelForUser } from './bookings.js';
import { Block, type BlockDoc } from './model.js';
import type { BlockInput } from './schema.js';

const serializeBlock = (block: BlockDoc) => ({
  id: block._id.toHexString(),
  resourceId: block.resourceId.toHexString(),
  start: block.start.toISOString(),
  end: block.end.toISOString(),
  reason: block.reason,
  createdBy: block.createdBy.toHexString(),
});

const slotStartAt = (resource: ResourceDoc, at: Date) =>
  addMinutes(at, -(minuteOfCampusDay(at) % resource.slotMinutes));

/**
 * Closes a range. It may start at any minute and span days: every slot it touches is claimed,
 * so no new booking can enter, and bookings that are in the way are cancelled without a strike.
 */
export async function createBlock(
  actor: UserDoc,
  { resourceId, start, end, reason }: BlockInput,
  now: Date,
) {
  if (end <= start) throw new AppError(400, 'VALIDATION', 'The end must be after the start.');
  if (end > addDays(start, policy.maxBlockDays)) {
    throw new AppError(400, 'VALIDATION', `Block at most ${policy.maxBlockDays} days at once.`);
  }
  if (end <= now) throw ruleViolation('inPast', 'This range is already over.');
  const resource = await getResource(resourceId);
  // Slots that are over stay as they were.
  const slots = slotStarts(resource, slotStartAt(resource, start > now ? start : now), end);
  const from = slots[0]!;
  const to = addMinutes(slots.at(-1)!, resource.slotMinutes);
  const clash = { resourceId, start: { $lt: to }, end: { $gt: from } };

  try {
    const result = await inTransaction(async (session) => {
      const cancelledBookingIds: string[] = [];
      const inTheWay = await Booking.find({ ...clash, status: { $in: LIVE_STATUSES } }, '_id', {
        session,
      }).lean();
      for (const { _id } of inTheWay) {
        if (await cancelForUser(session, _id, resource.name, reason, now)) {
          cancelledBookingIds.push(_id.toHexString());
        }
      }
      // People with an open offer go back to waiting: the block may be lifted again.
      const offers = await WaitlistEntry.find({ ...clash, status: 'offered' }, '_id', {
        session,
      }).lean();
      for (const { _id } of offers) {
        await WaitlistEntry.updateOne(
          { _id },
          { status: 'waiting', offerExpiresAt: null },
          { session },
        );
        await releaseClaims(session, { waitlistEntryId: _id });
      }

      const [block] = await Block.create(
        [{ resourceId, start, end, reason, createdBy: actor._id }],
        { session },
      );
      await claimSlots(session, resourceId, slots, { blockId: block!._id });
      await audit(session, {
        actorId: actor._id,
        action: 'block.create',
        targetType: 'Block',
        targetId: block!._id,
        reason,
        after: { resourceId, start, end, cancelledBookingIds },
      });
      return { block: serializeBlock(block!), cancelledBookingIds };
    });
    // A cancelled 2-slot booking may have freed a slot outside the block.
    await offerFreeSlots(now, resourceId);
    return result;
  } catch (error) {
    if (!isDuplicateKey(error, SLOT_CLAIM_INDEX)) throw error;
    throw new AppError(409, 'SLOT_BLOCKED', 'Part of this range is already blocked.');
  }
}

/** Blocks that are not over yet, the next one first. */
export async function listBlocks(now: Date) {
  const blocks = await Block.find({ end: { $gt: now } })
    .sort({ start: 1 })
    .limit(100);
  return blocks.map(serializeBlock);
}

export async function removeBlock(actor: UserDoc, id: Types.ObjectId, now: Date): Promise<void> {
  const resourceId = await inTransaction(async (session) => {
    const block = await Block.findOneAndDelete({ _id: id }, { session });
    if (!block) throw notFound('Block');
    await releaseClaims(session, { blockId: id });
    await audit(session, {
      actorId: actor._id,
      action: 'block.delete',
      targetType: 'Block',
      targetId: id,
      before: serializeBlock(block),
    });
    return block.resourceId;
  });
  await offerFreeSlots(now, resourceId);
}
