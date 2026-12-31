import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, inject, vi } from 'vitest';
import '../src/app.js'; // Registers every model before the indexes are built.
import { connectDb, disconnectDb } from '../src/db.js';

/** Tuesday 5 January 2027, 09:00 on campus. */
export const NOW = new Date('2027-01-05T03:30:00.000Z');

beforeAll(async () => {
  // Each test file gets its own database, so files can run in parallel.
  const uri = new URL(inject('mongoUri'));
  uri.pathname = `/test_${randomUUID().slice(0, 8)}`;
  await connectDb(uri.toString());
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDb();
});
