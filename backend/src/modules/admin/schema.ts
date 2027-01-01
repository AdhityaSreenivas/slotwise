import { z } from 'zod';
import { objectId, pageQuery } from '../../lib/pagination.js';
import { clockTime, dateParam, instant } from '../../lib/time.js';
import { slotRange } from '../bookings/schema.js';

const reason = z.string().trim().min(3, 'Give a reason').max(300);

export const bookingsQuery = pageQuery().extend({
  date: dateParam.optional(),
  resourceId: objectId.optional(),
});
export type BookingsQuery = z.output<typeof bookingsQuery>;

export const walkInBody = slotRange.extend({
  name: z.string().trim().min(1).max(80),
  note: z.string().trim().max(300).optional(),
});
export type WalkInInput = z.output<typeof walkInBody>;

export const reasonBody = z.strictObject({ reason });

export const blockBody = z.strictObject({
  resourceId: objectId,
  start: instant,
  end: instant,
  reason,
});
export type BlockInput = z.output<typeof blockBody>;

export const usersQuery = pageQuery().extend({ q: z.string().trim().max(100).optional() });
export type UsersQuery = z.output<typeof usersQuery>;

export const resourcePatch = z
  .strictObject({
    rules: z
      .strictObject({
        maxAdvanceDays: z.number().int().min(0).max(90),
        maxActivePerUser: z.number().int().min(1).max(50),
        maxMinutesPerDay: z.number().int().min(1).max(1440),
        lateCancelMinutes: z.number().int().min(0).max(1440),
      })
      .partial(),
    isActive: z.boolean(),
    openTime: clockTime,
    closeTime: clockTime,
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Send at least one field to change');
export type ResourcePatch = z.output<typeof resourcePatch>;

export const auditQuery = pageQuery(50);

export const statsQuery = z
  .strictObject({ from: dateParam, to: dateParam })
  .refine(({ from, to }) => from <= to, 'from must not be after to')
  .refine(
    ({ from, to }) => Date.parse(to) - Date.parse(from) <= 366 * 86_400_000,
    'Choose at most one year',
  );
export type StatsQuery = z.output<typeof statsQuery>;
