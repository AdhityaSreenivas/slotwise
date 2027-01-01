/**
 * Fills an empty database with sample data. Nobody in here is a real student.
 *   npm run seed              refuses to touch a database that already has users
 *   npm run seed -- --reset   deletes everything in the database first
 */
import mongoose, { type Types } from 'mongoose';
import '../src/app.js'; // Registers every model.
import { config } from '../src/config.js';
import { connectDb, disconnectDb, inTransaction } from '../src/db.js';
import { audit } from '../src/lib/audit.js';
import { addDays, addMinutes, campusDayStart } from '../src/lib/time.js';
import { Block } from '../src/modules/admin/model.js';
import { User, type Role, type UserDoc } from '../src/modules/auth/model.js';
import { hashPassword } from '../src/modules/auth/service.js';
import { claimSlots, slotStarts } from '../src/modules/bookings/claims.js';
import { insertBooking } from '../src/modules/bookings/create.js';
import { Booking } from '../src/modules/bookings/model.js';
import { notify } from '../src/modules/notifications/service.js';
import { Resource, newCheckInCode, type ResourceDoc } from '../src/modules/resources/model.js';
import { WaitlistEntry } from '../src/modules/waitlist/model.js';

const PASSWORD = 'Demo@1234';
const RACERS = 5;

await connectDb(config.mongoUri);
if (process.argv.includes('--reset')) {
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
} else if (await User.exists({})) {
  console.error('This database already has users. Run "npm run seed -- --reset" to wipe it first.');
  await disconnectDb();
  process.exit(1);
}

const now = new Date();
const today = campusDayStart(now);
const at = (day: number, hour: number) => addMinutes(addDays(today, day), hour * 60);

const passwordHash = await hashPassword(PASSWORD);
const addUser = (email: string, name: string, role: Role = 'student') =>
  User.create({ email: `${email}@campus.test`, name, role, passwordHash });

const student1 = await addUser('student1', 'Student One');
const student2 = await addUser('student2', 'Student Two');
const staff = await addUser('staff', 'Caretaker Demo', 'staff');
const admin = await addUser('admin', 'Sports Office Demo', 'admin');
const extras: UserDoc[] = [];
for (let i = 3; i <= 8; i += 1) extras.push(await addUser(`student${i}`, `Sample Student ${i}`));
for (let i = 1; i <= RACERS; i += 1) await addUser(`racer${i}`, `Race Tester ${i}`);

const court = { type: 'court', slotMinutes: 60, openTime: '06:00', closeTime: '22:00' } as const;
const lab = { type: 'equipment', slotMinutes: 60, openTime: '09:00', closeTime: '18:00' } as const;
const room = { type: 'room', slotMinutes: 30, openTime: '08:00', closeTime: '21:00' } as const;
const codes: string[] = [];
const addResource = async (
  name: string,
  location: string,
  kind: typeof court | typeof lab | typeof room,
): Promise<ResourceDoc> => {
  const checkInCode = newCheckInCode();
  codes.push(`  ${checkInCode}  ${name}`);
  return Resource.create({ name, location, checkInCode, ...kind });
};
// The API lists newest first, so the last one here is on top.
const seminar = await addResource('Seminar Room 101', 'Academic Block A', room);
const scope = await addResource('Oscilloscope Bench', 'ECE Lab 2', lab);
const printer = await addResource('3D Printer', 'Makerspace', lab);
const squash = await addResource('Squash Court', 'Sports Complex', court);
const tennis = await addResource('Tennis Court', 'Sports Complex', court);
const badminton2 = await addResource('Badminton Court 2', 'Sports Complex', court);
const badminton1 = await addResource('Badminton Court 1', 'Sports Complex', court);

const addBooking = (
  resource: ResourceDoc,
  by: { user: UserDoc } | { walkInName: string },
  start: Date,
  slots = 1,
): Promise<Types.ObjectId> =>
  inTransaction(async (session) => {
    const end = addMinutes(start, slots * resource.slotMinutes);
    const booking = await insertBooking(session, { resource, start, end, now, by });
    await claimSlots(session, resource._id, slotStarts(resource, start, end), {
      bookingId: booking._id,
    });
    return booking._id;
  });

const [s3, s4, s5, s6, s7, s8] = extras as [UserDoc, UserDoc, UserDoc, UserDoc, UserDoc, UserDoc];
await addBooking(badminton1, { user: student1 }, at(1, 18));
await addBooking(badminton1, { user: s3 }, at(1, 17));
await addBooking(badminton1, { user: s4 }, at(1, 19));
await addBooking(badminton2, { user: s5 }, at(1, 18), 2);
await addBooking(tennis, { user: s6 }, at(2, 7));
await addBooking(printer, { user: s7 }, at(2, 11), 2);
await addBooking(scope, { user: s8 }, at(3, 14));
await addBooking(seminar, { user: student2 }, at(3, 15), 4);

// One walk-in from the paper register.
const walkInId = await addBooking(tennis, { walkInName: 'Paper register guest' }, at(1, 8));
await inTransaction((session) =>
  audit(session, {
    actorId: staff._id,
    action: 'walk_in.create',
    targetType: 'Booking',
    targetId: walkInId,
  }),
);

// Last week, so that the admin numbers have something to count.
for (let i = 0; i < 12; i += 1) {
  const resource = [badminton1, tennis, printer, scope][i % 4]!;
  const start = at(-1 - (i % 6), 10 + (i % 5));
  const user = extras[i % extras.length]!;
  await Booking.create({
    resourceId: resource._id,
    userId: user._id,
    source: 'app',
    status: 'checked_in',
    start,
    end: addMinutes(start, 60),
    checkInOpensAt: addMinutes(start, -10),
    checkInClosesAt: addMinutes(start, 15),
    reminderSentAt: addMinutes(start, -30),
    createdAt: addDays(start, -1),
  });
}

// Yesterday's no-show, and a late cancellation before that: student2 has 2 strikes.
const pastBooking = (day: number, fields: object) => {
  const start = at(day, 18);
  return Booking.create({
    resourceId: badminton2._id,
    userId: student2._id,
    source: 'app',
    start,
    end: addMinutes(start, 60),
    checkInOpensAt: addMinutes(start, -10),
    checkInClosesAt: addMinutes(start, 15),
    reminderSentAt: addMinutes(start, -30),
    createdAt: addDays(start, -1),
    ...fields,
  });
};
const cancelled = await pastBooking(-3, { status: 'cancelled', lateCancel: true });
const missed = await pastBooking(-1, { status: 'no_show' });
await User.updateOne(
  { _id: student2._id },
  {
    strikes: [
      { at: addMinutes(at(-3, 18), -20), reason: 'late_cancel', bookingId: cancelled._id },
      { at: addMinutes(at(-1, 18), 15), reason: 'no_show', bookingId: missed._id },
    ],
  },
);
await inTransaction((session) =>
  notify(session, {
    userId: student2._id,
    type: 'no_show',
    title: 'You missed your booking',
    body: 'You got a strike because you did not check in. You have 2 in the last 30 days.',
  }),
);

// One open offer. A real one lasts 10 minutes; this one stays open until the slot starts, in three
// days, so that a judge who signs in later still sees it.
await inTransaction(async (session) => {
  const [start, end] = [at(3, 20), at(3, 21)];
  const [entry] = await WaitlistEntry.create(
    [
      {
        resourceId: badminton1._id,
        userId: student1._id,
        start,
        end,
        status: 'offered',
        offerExpiresAt: start,
        createdAt: addMinutes(now, -60),
      },
    ],
    { session },
  );
  await claimSlots(session, badminton1._id, [start], { waitlistEntryId: entry!._id });
  await notify(session, {
    userId: student1._id,
    type: 'waitlist_offer',
    title: 'Badminton Court 1 is free for you',
    body: 'A slot you were waiting for is free. Accept it before the offer runs out.',
    link: '/waitlist',
  });
});
await WaitlistEntry.create({
  resourceId: badminton1._id,
  userId: s6._id,
  start: at(1, 18),
  end: at(1, 19),
  createdAt: now,
});

// One block for court maintenance.
await inTransaction(async (session) => {
  const [start, end] = [at(2, 6), at(2, 12)];
  const reason = 'Court maintenance';
  const [block] = await Block.create(
    [{ resourceId: squash._id, start, end, reason, createdBy: admin._id }],
    { session },
  );
  await claimSlots(session, squash._id, slotStarts(squash, start, end), { blockId: block!._id });
  await audit(session, {
    actorId: admin._id,
    action: 'block.create',
    targetType: 'Block',
    targetId: block!._id,
    reason,
  });
});

console.log(`Seeded ${await User.countDocuments()} users, 7 resources and sample bookings.
Logins (password ${PASSWORD}): student1, student2, staff, admin @campus.test
Check-in codes, as printed at each place:
${codes.reverse().join('\n')}`);
await disconnectDb();
