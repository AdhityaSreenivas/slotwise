import mongoose, { type ClientSession } from 'mongoose';

mongoose.set('strictQuery', 'throw');
mongoose.set('sanitizeFilter', false); // Zod already guarantees that inputs are plain scalars.

/** Connects and waits for every index: the unique indexes are what prevent double bookings. */
export async function connectDb(uri: string): Promise<void> {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

export const isDbUp = async (): Promise<boolean> => {
  try {
    if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) return false;
    await mongoose.connection.db?.admin().ping();
    return true;
  } catch {
    return false;
  }
};

/**
 * Runs fn in a snapshot transaction. The driver retries it on a write conflict, so fn must keep
 * its side effects inside the database, and must run its queries one after another.
 */
export async function inTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session), {
      readPreference: 'primary',
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
  } finally {
    await session.endSession();
  }
}
