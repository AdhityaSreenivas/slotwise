import type { RequestHandler } from 'express';
import { markNoShows } from '../modules/bookings/no-shows.js';
import { sendReminders } from '../modules/notifications/reminders.js';
import { sendPendingEmails } from '../modules/notifications/service.js';
import { expireOffers, offerFreeSlots } from '../modules/waitlist/offers.js';
import { logger } from './logger.js';
import { mailEnabled } from './mailer.js';

export interface SweepResult {
  noShows: number;
  offersExpired: number;
  offersMade: number;
  remindersSent: number;
}

/**
 * All time-based work. Every item changes state through findOneAndUpdate with a condition on its
 * old state, inside a transaction, so any number of sweeps can run at once and each item still
 * changes only once. No-shows and expiries come first because they free the slots to offer.
 */
export async function sweep(now: Date): Promise<SweepResult> {
  const noShows = await markNoShows(now);
  const offersExpired = await expireOffers(now);
  const offersMade = await offerFreeSlots(now);
  const remindersSent = await sendReminders(now);
  if (mailEnabled) {
    // Not awaited: a slow mail server must not slow down the request that ran this sweep.
    void sendPendingEmails().catch((error: unknown) => {
      logger.error({ err: error }, 'could not read pending emails');
    });
  }
  return { noShows, offersExpired, offersMade, remindersSent };
}

let running: Promise<void> | null = null;

/** Requests that arrive during a sweep share it. A failed sweep never fails the request. */
export function sweepShared(): Promise<void> {
  running ??= sweep(new Date())
    .then((result) => {
      if (Object.values(result).some(Boolean)) logger.info(result, 'sweep');
    })
    .catch((error: unknown) => logger.error({ err: error }, 'sweep failed'))
    .finally(() => {
      running = null;
    });
  return running;
}

/** The free host sleeps and its timer with it, so requests catch up before they are answered. */
export const catchUp: RequestHandler = async (_req, _res, next) => {
  await sweepShared();
  next();
};
