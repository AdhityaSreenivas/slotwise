import { Types } from 'mongoose';
import { z } from 'zod';

export const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Not a valid id')
  .transform((value) => new Types.ObjectId(value));

export const idParams = z.strictObject({ id: objectId });

export const pageQuery = (defaultLimit = 20) =>
  z.strictObject({
    limit: z.coerce.number().int().min(1).max(100).default(defaultLimit),
    cursor: objectId.optional(),
  });
export interface Page {
  limit: number;
  cursor?: Types.ObjectId;
}

/** Newest first: ids grow over time, so the last id of a page is the cursor of the next one. */
export const afterCursor = ({ cursor }: Page) => (cursor ? { _id: { $lt: cursor } } : {});

/** Pass limit + 1 rows: the extra one only tells that another page exists. */
export function toPage<T extends { _id: Types.ObjectId }>(rows: T[], { limit }: Page) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? last._id.toHexString() : null };
}
