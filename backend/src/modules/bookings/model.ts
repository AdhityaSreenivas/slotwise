import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export type BookingStatus =
  'confirmed' | 'checked_in' | 'cancelled' | 'no_show' | 'admin_cancelled';
/** Statuses in which a booking holds its slots. */
export const LIVE_STATUSES: BookingStatus[] = ['confirmed', 'checked_in'];

export interface BookingFields {
  resourceId: Types.ObjectId;
  /** Null for a walk-in, who may have no account. */
  userId: Types.ObjectId | null;
  walkInName: string | null;
  start: Date;
  end: Date;
  status: BookingStatus;
  source: 'app' | 'walk_in';
  cancelReason: string | null;
  lateCancel: boolean;
  checkInOpensAt: Date;
  checkInClosesAt: Date;
  reminderSentAt: Date | null;
  createdAt: Date;
}
export type BookingDoc = HydratedDocument<BookingFields>;

const bookingSchema = new Schema<BookingFields>({
  resourceId: { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  walkInName: { type: String, default: null },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  status: {
    type: String,
    enum: ['confirmed', 'checked_in', 'cancelled', 'no_show', 'admin_cancelled'],
    default: 'confirmed',
  },
  source: { type: String, enum: ['app', 'walk_in'], required: true },
  cancelReason: { type: String, default: null },
  lateCancel: { type: Boolean, default: false },
  checkInOpensAt: { type: Date, required: true },
  checkInClosesAt: { type: Date, required: true },
  reminderSentAt: { type: Date, default: null },
  createdAt: { type: Date, required: true },
});
bookingSchema.index({ userId: 1, status: 1, end: 1 });
bookingSchema.index({ resourceId: 1, start: 1 });
bookingSchema.index({ start: 1 });
bookingSchema.index({ status: 1, checkInClosesAt: 1 });

export const Booking = model('Booking', bookingSchema);

/**
 * One document per occupied slot. Exactly one of the three owner ids is set:
 * a booking, an admin block, or a waitlist offer that is held for its 10 minutes.
 */
export interface SlotClaimFields {
  resourceId: Types.ObjectId;
  slotStart: Date;
  bookingId?: Types.ObjectId;
  blockId?: Types.ObjectId;
  waitlistEntryId?: Types.ObjectId;
}

const slotClaimSchema = new Schema<SlotClaimFields>({
  resourceId: { type: Schema.Types.ObjectId, required: true },
  slotStart: { type: Date, required: true },
  bookingId: Schema.Types.ObjectId,
  blockId: Schema.Types.ObjectId,
  waitlistEntryId: Schema.Types.ObjectId,
});
export const SLOT_CLAIM_INDEX = 'uniq_slot_claim';
// THE double-booking guard: the database itself refuses a second claim on a slot.
slotClaimSchema.index({ resourceId: 1, slotStart: 1 }, { unique: true, name: SLOT_CLAIM_INDEX });
slotClaimSchema.index({ bookingId: 1 }, { sparse: true });
slotClaimSchema.index({ blockId: 1 }, { sparse: true });
slotClaimSchema.index({ waitlistEntryId: 1 }, { sparse: true });

export const SlotClaim = model('SlotClaim', slotClaimSchema);
