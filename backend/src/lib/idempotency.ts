import { Schema, model, type ClientSession, type Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from './errors.js';

interface IdempotencyFields {
  key: string;
  userId: Types.ObjectId;
  /** What the key was first used for, so that it cannot answer for something else. */
  request: string;
  response: unknown;
  createdAt: Date;
}

const idempotencySchema = new Schema<IdempotencyFields>({
  key: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  request: { type: String, required: true },
  response: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, required: true },
});
idempotencySchema.index({ userId: 1, key: 1 }, { unique: true, name: 'uniq_idempotency' });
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
 * A key that comes back for a different request is refused, because the old answer would be wrong.
 * Only successes are stored, so a request that failed can be tried again with the same key.
 */
export async function runIdempotent<T>(
  userId: Types.ObjectId,
  key: string | undefined,
  request: string,
  work: (remember: (session: ClientSession, body: T) => Promise<void>) => Promise<T>,
): Promise<Outcome<T>> {
  if (!key) return { body: await work(() => Promise.resolve()), replayed: false };

  const stored = async (): Promise<Outcome<T> | null> => {
    const record = await IdempotencyRecord.findOne({ userId, key }).lean();
    if (!record) return null;
    // Records from before this check have no request. They are gone after a day.
    if (record.request && record.request !== request) {
      throw new AppError(
        409,
        'IDEMPOTENCY_KEY_REUSED',
        'This Idempotency-Key was already used for a different request.',
      );
    }
    return { body: record.response as T, replayed: true };
  };

  const earlier = await stored();
  if (earlier) return earlier;
  try {
    const body = await work(async (session, response) => {
      await IdempotencyRecord.create([{ userId, key, request, response, createdAt: new Date() }], {
        session,
      });
    });
    return { body, replayed: false };
  } catch (error) {
    // The twin request may have won, which shows up as a duplicate key or as SLOT_TAKEN.
    const twin = await stored();
    if (twin) return twin;
    throw error;
  }
}
