import { z } from 'zod';
import { pageQuery } from '../../lib/pagination.js';
import { dateParam } from '../../lib/time.js';

export const listQuery = pageQuery().extend({
  type: z.enum(['court', 'equipment', 'room']).optional(),
});
export type ListQuery = z.output<typeof listQuery>;

export const availabilityQuery = z.strictObject({ date: dateParam });
