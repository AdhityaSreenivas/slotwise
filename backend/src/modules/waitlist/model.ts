import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export type WaitlistStatus = 'waiting' | 'offered' | 'accepted' | 'expired' | 'cancelled';
export const ACTIVE_ENTRY: WaitlistStatus[] = ['waiting', 'offered'];

export interface WaitlistFields {
  resourceId: Types.ObjectId;
  userId: Types.ObjectId;
  start: Date;
  end: Date;
  status: WaitlistStatus;
  offerExpiresAt: Date | null;
  createdAt: Date;
}
export type WaitlistDoc = HydratedDocument<WaitlistFields>;

const waitlistSchema = new Schema<WaitlistFields>({
  resourceId: { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  status: {
    type: String,
    enum: ['waiting', 'offered', 'accepted', 'expired', 'cancelled'],
    default: 'waiting',
  },
  offerExpiresAt: { type: Date, default: null },
  createdAt: { type: Date, required: true },
});
export const WAITLIST_INDEX = 'uniq_active_waitlist';
waitlistSchema.index(
  { resourceId: 1, start: 1, userId: 1 },
  {
    unique: true,
    name: WAITLIST_INDEX,
    partialFilterExpression: { status: { $in: ACTIVE_ENTRY } },
  },
);
waitlistSchema.index({ status: 1, createdAt: 1 });
waitlistSchema.index({ userId: 1 });

export const WaitlistEntry = model('WaitlistEntry', waitlistSchema);
