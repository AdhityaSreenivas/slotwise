import type { ClientSession, Types } from 'mongoose';
import { policy } from '../../config.js';
import { addDays, formatCampus } from '../../lib/time.js';
import { notify } from '../notifications/service.js';
import { User, countRecentStrikes, type Strike } from './model.js';

const WHY: Record<Strike['reason'], string> = {
  no_show: 'you did not check in',
  late_cancel: 'you cancelled at the last minute',
};

/** Adds one strike, tells the user, and suspends them when they reach the limit. */
export async function addStrike(
  session: ClientSession,
  userId: Types.ObjectId,
  strike: Strike,
): Promise<void> {
  const now = strike.at;
  const user = await User.findByIdAndUpdate(
    userId,
    { $push: { strikes: strike } },
    { session, new: true },
  );
  if (!user) return;
  const count = countRecentStrikes(user.strikes, now);
  await notify(session, {
    userId,
    type: strike.reason === 'no_show' ? 'no_show' : 'strike',
    title: strike.reason === 'no_show' ? 'You missed your booking' : 'Late cancellation',
    body: `You got a strike because ${WHY[strike.reason]}. You have ${count} in the last ${policy.strikeWindowDays} days; ${policy.strikesToSuspend} suspend booking for ${policy.suspensionDays} days.`,
    link: `/bookings/${strike.bookingId.toHexString()}`,
  });
  if (count < policy.strikesToSuspend) return;

  const until = addDays(now, policy.suspensionDays);
  await User.updateOne({ _id: userId }, { suspendedUntil: until }, { session });
  await notify(session, {
    userId,
    type: 'suspended',
    title: 'Booking is suspended',
    body: `You reached ${policy.strikesToSuspend} strikes, so you cannot book until ${formatCampus(until)}. The office can clear strikes if there was a mistake.`,
  });
}
