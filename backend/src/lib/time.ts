import { z } from 'zod';

/**
 * Campus time is Asia/Kolkata: a fixed +05:30 with no daylight saving, so plain arithmetic is
 * exact. Everything is stored in UTC.
 */
const CAMPUS_OFFSET_MS = 5.5 * 60 * 60_000;
export const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * MINUTE_MS);
export const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
export const minutesBetween = (start: Date, end: Date) =>
  (end.getTime() - start.getTime()) / MINUTE_MS;

/** Whole campus days since the epoch. */
const dayNumber = (date: Date) => Math.floor((date.getTime() + CAMPUS_OFFSET_MS) / DAY_MS);
export const campusDaysBetween = (from: Date, to: Date) => dayNumber(to) - dayNumber(from);
/** Midnight on campus, on the day of this moment. */
export const campusDayStart = (date: Date) => new Date(dayNumber(date) * DAY_MS - CAMPUS_OFFSET_MS);
export const minuteOfCampusDay = (date: Date) => minutesBetween(campusDayStart(date), date);

/** "2027-01-05" -> midnight on campus. */
export const parseCampusDate = (date: string) => new Date(`${date}T00:00:00.000+05:30`);

/** "06:30" -> 390 */
export const parseClock = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** For notification text: "Tue 5 Jan, 5:00 pm". */
const campusFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
export const formatCampus = (date: Date) => campusFormat.format(date);

export const dateParam = z.iso.date('Use the form YYYY-MM-DD');
export const instant = z.iso
  .datetime({ offset: true, message: 'Use an ISO 8601 time such as 2027-01-05T11:30:00.000Z' })
  .transform((value) => new Date(value));
export const clockTime = z
  .string()
  .regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use a 24-hour time such as 06:00');
