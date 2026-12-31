import { inTransaction } from '../../db.js';
import { logger } from '../../lib/logger.js';
import { addStrike } from '../auth/strikes.js';
import { releaseClaims } from './claims.js';
import { Booking } from './model.js';

/** Bookings whose check-in window closed without a check-in. Returns how many it changed. */
export async function markNoShows(now: Date): Promise<number> {
  const due = { status: 'confirmed' as const, checkInClosesAt: { $lte: now } };
  let marked = 0;
  for (const { _id } of await Booking.find(due, '_id').lean()) {
    try {
      const changed = await inTransaction(async (session) => {
        // The status condition makes this safe to run twice: the second run finds nothing.
        const booking = await Booking.findOneAndUpdate(
          { _id, ...due },
          { status: 'no_show' },
          { session, new: true },
        );
        if (!booking) return false;
        await releaseClaims(session, { bookingId: _id });
        if (booking.userId) {
          await addStrike(session, booking.userId, { at: now, reason: 'no_show', bookingId: _id });
        }
        return true;
      });
      if (changed) marked += 1;
    } catch (error) {
      logger.error({ err: error, bookingId: _id.toHexString() }, 'could not mark a no-show');
    }
  }
  return marked;
}
