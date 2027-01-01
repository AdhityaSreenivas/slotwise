import { z } from 'zod';
import { pageQuery } from '../../lib/pagination.js';

export const listQuery = pageQuery().extend({
  unread: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
export type ListQuery = z.output<typeof listQuery>;
