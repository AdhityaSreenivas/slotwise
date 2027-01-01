import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { policy } from '../../config.js';
import { addDays } from '../../lib/time.js';

export type Role = 'student' | 'staff' | 'admin';

export interface Strike {
  at: Date;
  reason: 'no_show' | 'late_cancel';
  bookingId: Types.ObjectId;
}

/** The code mailed to a new account. It exists only until the address is confirmed. */
export interface EmailCode {
  hash: string;
  sentAt: Date;
  expiresAt: Date;
  triesLeft: number;
}

export interface UserFields {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  strikes: Strike[];
  suspendedUntil: Date | null;
  /** Null means confirmed, or that this server does not ask for it. */
  emailCode: EmailCode | null;
  /** Bumped by every booking so that two bookings by one user cannot commit side by side. */
  bookingSeq: number;
}
export type UserDoc = HydratedDocument<UserFields>;

const strikeSchema = new Schema<Strike>(
  {
    at: { type: Date, required: true },
    reason: { type: String, enum: ['no_show', 'late_cancel'], required: true },
    bookingId: { type: Schema.Types.ObjectId, required: true },
  },
  { _id: false },
);

const emailCodeSchema = new Schema<EmailCode>(
  {
    hash: { type: String, required: true },
    sentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    triesLeft: { type: Number, required: true },
  },
  { _id: false },
);

const userSchema = new Schema<UserFields>({
  name: { type: String, required: true },
  email: { type: String, required: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'staff', 'admin'], default: 'student' },
  strikes: { type: [strikeSchema], default: [] },
  suspendedUntil: { type: Date, default: null },
  emailCode: { type: emailCodeSchema, default: null },
  bookingSeq: { type: Number, default: 0 },
});
userSchema.index({ email: 1 }, { unique: true, name: 'uniq_email' });

export const User = model('User', userSchema);

export const countRecentStrikes = (strikes: Strike[], now: Date): number => {
  const since = addDays(now, -policy.strikeWindowDays);
  return strikes.filter((strike) => strike.at > since).length;
};

export const isSuspended = (user: Pick<UserFields, 'suspendedUntil'>, now: Date): boolean =>
  user.suspendedUntil !== null && user.suspendedUntil > now;

export const serializeUser = (user: UserDoc, now = new Date()) => ({
  id: user.id as string,
  name: user.name,
  email: user.email,
  role: user.role,
  strikes: countRecentStrikes(user.strikes, now),
  suspendedUntil: isSuspended(user, now) ? user.suspendedUntil!.toISOString() : null,
  emailVerified: !user.emailCode,
});
