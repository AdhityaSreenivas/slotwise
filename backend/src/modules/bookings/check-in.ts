import type { ClientSession, Types } from 'mongoose';
import { AppError } from '../../lib/errors.js';
import { Resource } from '../resources/model.js';
import { Booking, type BookingDoc } from './model.js';

/** Says why a check-in is not possible right now, or returns quietly when it is. */
export function assertCheckInOpen(booking: BookingDoc, now: Date): void {
  if (booking.status !== 'confirmed' || now >= booking.checkInClosesAt) {
    throw new AppError(409, 'CHECKIN_CLOSED', 'Check-in is closed for this booking.');
  }
  if (now < booking.checkInOpensAt) {
    throw new AppError(409, 'CHECKIN_NOT_OPEN', 'Check-in is not open yet.', {
      checkInOpensAt: booking.checkInOpensAt.toISOString(),
    });
  }
}

export async function assertCheckInCode(resourceId: Types.ObjectId, code: string): Promise<void> {
  const resource = await Resource.findById(resourceId).select('+checkInCode');
  if (resource?.checkInCode !== code) {
    throw new AppError(400, 'CHECKIN_CODE_INVALID', 'That is not the code for this place.');
  }
}

/** The status condition decides a tie with the no-show sweep: only one of the two can match. */
export async function markCheckedIn(
  id: Types.ObjectId,
  now: Date,
  session?: ClientSession,
): Promise<BookingDoc> {
  const booking = await Booking.findOneAndUpdate(
    { _id: id, status: 'confirmed', checkInOpensAt: { $lte: now }, checkInClosesAt: { $gt: now } },
    { status: 'checked_in' },
    { new: true, session: session ?? null },
  );
  if (!booking) throw new AppError(409, 'CHECKIN_CLOSED', 'Check-in is closed for this booking.');
  return booking;
}
