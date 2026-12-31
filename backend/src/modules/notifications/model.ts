import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'booking_confirmed',
  'reminder',
  'waitlist_offer',
  'booking_cancelled_by_admin',
  'no_show',
  'strike',
  'suspended',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationFields {
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  link: string | null;
  /** Waiting to be emailed by the next sweep. */
  emailPending: boolean;
  createdAt: Date;
}
export type NotificationDoc = HydratedDocument<NotificationFields>;

const notificationSchema = new Schema<NotificationFields>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true },
  body: { type: String, required: true },
  read: { type: Boolean, default: false },
  link: { type: String, default: null },
  emailPending: { type: Boolean, default: false },
  createdAt: { type: Date, required: true },
});
notificationSchema.index({ userId: 1, read: 1, _id: -1 });
notificationSchema.index({ emailPending: 1 }, { partialFilterExpression: { emailPending: true } });

export const Notification = model('Notification', notificationSchema);
