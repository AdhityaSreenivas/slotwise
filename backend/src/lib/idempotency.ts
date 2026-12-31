import { Schema, model, type ClientSession, type Types } from 'mongoose';
import { z } from 'zod';
import { isDuplicateKey } from './errors.js';

interface IdempotencyFields {
  key: string;
  userId: Types.ObjectId;
  response: unknown;
  createdAt: Date;
}

const idempotencySchema = new Schema<IdempotencyFields>({
  key: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  response: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, required: true },
});
const IDEMPOTENCY_INDEX = 'uniq_idempotency';
idempotencySchema.index({ userId: 1, key: 1 }, { unique: true, name: IDEMPOTENCY_INDEX });
idempotencySchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export const IdempotencyRecord = model('IdempotencyRecord', idempotencySchema);

/** The Idempotency-Key header. A missing key is allowed: the request is then not replayable. */
export const idempotencyKeySchema = z.uuid('Idempotency-Key must be a UUID').optional();

export interface Outcome<T> {
  body: T;
  replayed: boolean;
}

/**
 * Runs work at most once per user and key. The work saves its response through `remember` inside
 * its own transaction, so a booking and its key are stored together or not at all. When two
 * requests with one key race, the unique index stops the second and it returns the first result.
 * Only successes are stored, so a request that failed can be tried again with the same key.
 */
export async function runIdempotent<T>(
  userId: Types.ObjectId,
  key: string | undefined,
  work: (remember: (session: ClientSession, body: T) => Promise<void>) => Promise<T>,
): Promise<Outcome<T>> {
  if (!key) return { body: await work(() => Promise.resolve()), replayed: false };

  const stored = async (): Promise<Outcome<T> | null> => {
    const record = await IdempotencyRecord.findOne({ userId, key }).lean();
    return record ? { body: record.response as T, replayed: true } : null;
  };

  const earlier = await stored();
  if (earlier) return earlier;
  try {
    const body = await work(async (session, response) => {
      await IdempotencyRecord.create([{ userId, key, response, createdAt: new Date() }], {
        session,
      });
    });
    return { body, replayed: false };
  } catch (error) {
    // The twin request may have won, which shows up as a duplicate key or as SLOT_TAKEN.
    const twin = await stored();
    if (twin) return twin;
    if (isDuplicateKey(error, IDEMPOTENCY_INDEX)) throw new Error('Idempotency record vanished');
    throw error;
  }
}
