import { policy } from '../../config.js';
import { inTransaction } from '../../db.js';
import { logger } from '../../lib/logger.js';
import { addMinutes, formatCampus } from '../../lib/time.js';
import { Booking } from '../bookings/model.js';
import { Resource } from '../resources/model.js';
import { notify } from './service.js';

/** One reminder per booking, from 30 minutes before the start. */
export async function sendReminders(now: Date): Promise<number> {
  const due = {
    status: 'confirmed' as const,
    userId: { $ne: null },
    reminderSentAt: null,
    start: { $gt: now, $lte: addMinutes(now, policy.reminderBeforeMinutes) },
  };
  let sent = 0;
  for (const { _id, resourceId } of await Booking.find(due, 'resourceId').lean()) {
    try {
      const resource = await Resource.findById(resourceId, 'name').lean();
      const changed = await inTransaction(async (session) => {
        const booking = await Booking.findOneAndUpdate(
          { _id, ...due },
          { reminderSentAt: now },
          { session, new: true },
        );
        if (!booking?.userId) return false;
        await notify(session, {
          userId: booking.userId,
          type: 'reminder',
          title: `${resource?.name ?? 'Your booking'} starts soon`,
          body: `${formatCampus(booking.start)}. Check in by ${formatCampus(booking.checkInClosesAt)}, or cancel if you cannot come.`,
          link: `/bookings/${_id.toHexString()}`,
        });
        return true;
      });
      if (changed) sent += 1;
    } catch (error) {
      logger.error({ err: error, bookingId: _id.toHexString() }, 'could not send a reminder');
    }
  }
  return sent;
}
