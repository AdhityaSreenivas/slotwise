import type { ClientSession, Types } from 'mongoose';
import { AppError } from '../../lib/errors.js';
import { addMinutes } from '../../lib/time.js';
import type { ResourceDoc } from '../resources/model.js';
import { WaitlistEntry } from '../waitlist/model.js';
import { SlotClaim, type SlotClaimFields } from './model.js';

/** Who holds a claim: exactly one of a booking, an admin block or a waitlist offer. */
export type ClaimOwner =
  | Required<Pick<SlotClaimFields, 'bookingId'>>
  | Required<Pick<SlotClaimFields, 'blockId'>>
  | Required<Pick<SlotClaimFields, 'waitlistEntryId'>>;

export function slotStarts(resource: ResourceDoc, start: Date, end: Date): Date[] {
  const starts: Date[] = [];
  for (let at = start; at < end; at = addMinutes(at, resource.slotMinutes)) starts.push(at);
  return starts;
}

/**
 * Takes the slots, all or nothing. There is no "is it free?" check first: the unique index
 * decides, and the loser gets a duplicate key error that aborts its transaction.
 */
export async function claimSlots(
  session: ClientSession,
  resourceId: Types.ObjectId,
  starts: Date[],
  owner: ClaimOwner,
): Promise<void> {
  await SlotClaim.insertMany(
    starts.map((slotStart) => ({ resourceId, slotStart, ...owner })),
    { session },
  );
}

export async function releaseClaims(session: ClientSession, owner: ClaimOwner): Promise<void> {
  await SlotClaim.deleteMany(owner, { session });
}

/** Turns a lost race into the contract error that says what is in the way. */
export async function conflictError(
  resourceId: Types.ObjectId,
  start: Date,
  end: Date,
  userId?: Types.ObjectId,
): Promise<AppError> {
  const slotStart = { $gte: start, $lt: end };
  if (await SlotClaim.exists({ resourceId, slotStart, blockId: { $exists: true } })) {
    return new AppError(409, 'SLOT_BLOCKED', 'This slot is closed by the office.');
  }
  const ownOffer =
    userId &&
    (await WaitlistEntry.findOne({
      resourceId,
      userId,
      status: 'offered',
      start: { $lt: end },
      end: { $gt: start },
    }));
  if (ownOffer) {
    return new AppError(409, 'SLOT_TAKEN', 'This slot is held for you. Accept your offer.', {
      waitlistEntryId: ownOffer.id as string,
    });
  }
  return new AppError(409, 'SLOT_TAKEN', 'Someone booked this slot first.');
}
