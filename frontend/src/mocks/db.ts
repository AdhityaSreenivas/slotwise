import type { Booking, Entry, Notice, Resource, User } from '../api/schemas';
import { campusInstant, dateKey } from '../lib/time';

export type MockUser = User & { password: string };
export type MockEntry = Entry & { userId: string; offerAt: number };
export interface Db {
  users: MockUser[];
  resources: Resource[];
  bookings: Booking[];
  waitlist: MockEntry[];
  notices: (Notice & { userId: string })[];
  blocks: {
    id: string;
    resourceId: string;
    start: string;
    end: string;
    reason: string;
    createdBy: string;
  }[];
  audit: {
    id: string;
    actorId: string;
    actorName: string;
    action: string;
    targetType: string;
    targetId: string;
    reason: string;
    createdAt: string;
  }[];
  keys: Record<string, string>;
  codes: Record<string, string>;
  hotTried: boolean;
  seq: number;
}

export const CODE = 'ABC234';
/** This slot always answers 409 SLOT_TAKEN, to show a lost race. */
export const hotStart = () => campusInstant(dateKey(Date.now(), 1), '20:00').toISOString();
export const HOT_RESOURCE = 'r1';

const rules = {
  maxAdvanceDays: 7,
  maxActivePerUser: 2,
  maxMinutesPerDay: 120,
  lateCancelMinutes: 60,
};
const make = (
  id: string,
  name: string,
  type: Resource['type'],
  location: string,
  slotMinutes: number,
  openTime: string,
  closeTime: string,
): Resource => ({
  id,
  name,
  type,
  location,
  slotMinutes,
  openTime,
  closeTime,
  isActive: true,
  rules,
});

export function booking(
  db: Db,
  resourceId: string,
  who: { id: string | null; name: string },
  start: Date,
  minutes: number,
  source: Booking['source'] = 'app',
): Booking {
  const made: Booking = {
    id: `b${++db.seq}`,
    resourceId,
    resourceName: db.resources.find((r) => r.id === resourceId)!.name,
    userId: who.id,
    userName: who.name,
    start: start.toISOString(),
    end: new Date(start.getTime() + minutes * 60_000).toISOString(),
    status: 'confirmed',
    source,
    checkInOpensAt: new Date(start.getTime() - 10 * 60_000).toISOString(),
    checkInClosesAt: new Date(start.getTime() + 15 * 60_000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  db.bookings.push(made);
  return made;
}

export function seed(): Db {
  const account = (id: string, name: string, email: string, role: User['role']): MockUser => ({
    id,
    name,
    email: `${email}@campus.test`,
    role,
    strikes: 0,
    suspendedUntil: null,
    emailVerified: true,
    password: 'Demo@1234',
  });
  const users = [
    account('u1', 'Student One', 'student1', 'student'),
    account('u2', 'Student Two', 'student2', 'student'),
    account('u3', 'Caretaker Demo', 'staff', 'staff'),
    account('u4', 'Sports Office Demo', 'admin', 'admin'),
    // Mock only: shows the suspended state.
    {
      ...account('u5', 'Paused Student', 'suspended', 'student'),
      strikes: 3,
      suspendedUntil: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    },
  ];
  const db: Db = {
    users,
    resources: [
      make('r1', 'Badminton Court 1', 'court', 'Sports Complex', 60, '06:00', '22:00'),
      make('r2', 'Badminton Court 2', 'court', 'Sports Complex', 60, '06:00', '22:00'),
      make('r3', 'Tennis Court', 'court', 'Sports Complex', 60, '06:00', '22:00'),
      make('r4', '3D Printer', 'equipment', 'Makerspace', 60, '09:00', '18:00'),
      make('r5', 'Oscilloscope Bench', 'equipment', 'ECE Lab 2', 60, '09:00', '18:00'),
      make('r6', 'Seminar Room 101', 'room', 'Academic Block A', 30, '08:00', '21:00'),
    ],
    bookings: [],
    waitlist: [],
    notices: [],
    blocks: [],
    audit: [],
    keys: {},
    codes: {},
    hotTried: false,
    seq: 100,
  };
  const other = { id: 'u2', name: 'Student Two' };
  const me = { id: 'u1', name: 'Student One' };
  const tomorrow = dateKey(Date.now(), 1);
  booking(db, 'r1', other, campusInstant(tomorrow, '10:00'), 60);
  booking(
    db,
    'r1',
    { id: null, name: 'Walk-in: R. Kumar' },
    campusInstant(tomorrow, '17:00'),
    60,
    'walk_in',
  );
  booking(db, 'r2', other, campusInstant(tomorrow, '18:00'), 60);
  const inMinutes = (m: number) => new Date(Math.round(Date.now() / 60_000 + m) * 60_000);
  booking(db, 'r3', me, inMinutes(-2), 60); // check in is open
  booking(db, 'r4', me, inMinutes(-30), 60); // check in has closed
  // Cancelling now is late. It was booked a while ago, so the five minutes of grace are over.
  booking(db, 'r2', me, inMinutes(30), 60).createdAt = inMinutes(-120).toISOString();
  db.notices.push({
    id: 'n1',
    userId: 'u1',
    type: 'reminder',
    title: 'Your slot starts soon',
    body: 'Check in at the venue with the printed code.',
    read: false,
    createdAt: new Date().toISOString(),
    link: '/me',
  });
  return db;
}
