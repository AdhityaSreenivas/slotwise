import { z } from 'zod';
import { objectId, pageQuery } from '../../lib/pagination.js';
import { instant } from '../../lib/time.js';

export const slotRange = z.strictObject({ resourceId: objectId, start: instant, end: instant });
export type SlotRange = z.output<typeof slotRange>;

export const myBookingsQuery = pageQuery().extend({
  when: z.enum(['upcoming', 'past']).optional(),
});
export type MyBookingsQuery = z.output<typeof myBookingsQuery>;

export const cancelBody = z.strictObject({ reason: z.string().trim().max(300).optional() });

export const checkInBody = z.strictObject({ code: z.string().trim().toUpperCase().min(1).max(20) });
