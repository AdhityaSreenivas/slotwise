import type { ClientSession } from 'mongoose';
import { Notification, type NotificationFields } from './model.js';

type NewNotification = Pick<NotificationFields, 'userId' | 'type' | 'title' | 'body'> & {
  link?: string;
};

/** Written in the transaction of the event it tells about, so it exists exactly when that does. */
export async function notify(session: ClientSession, input: NewNotification): Promise<void> {
  await Notification.create([{ ...input, link: input.link ?? null, createdAt: new Date() }], {
    session,
  });
}
