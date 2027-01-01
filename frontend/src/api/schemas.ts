import { z } from 'zod';

export const user = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(['student', 'staff', 'admin']),
  strikes: z.number(),
  suspendedUntil: z.string().nullable(),
  emailVerified: z.boolean().default(true),
});
export const rules = z.object({
  maxAdvanceDays: z.number(),
  maxActivePerUser: z.number(),
  maxMinutesPerDay: z.number(),
  lateCancelMinutes: z.number(),
});
export const resource = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['court', 'equipment', 'room']),
  location: z.string(),
  slotMinutes: z.number(),
  openTime: z.string(),
  closeTime: z.string(),
  isActive: z.boolean(),
  rules,
});
export const slot = z.object({
  start: z.string(),
  end: z.string(),
  status: z.enum(['free', 'booked', 'mine', 'blocked', 'past']),
  waitlistCount: z.number(),
});
export const booking = z.object({
  id: z.string(),
  resourceId: z.string(),
  resourceName: z.string(),
  userId: z.string().nullish(),
  userName: z.string(),
  start: z.string(),
  end: z.string(),
  status: z.enum(['confirmed', 'checked_in', 'cancelled', 'no_show', 'admin_cancelled']),
  source: z.enum(['app', 'walk_in']),
  checkInOpensAt: z.string(),
  checkInClosesAt: z.string(),
  createdAt: z.string(),
});
export const entry = z.object({
  id: z.string(),
  resourceId: z.string(),
  resourceName: z.string(),
  start: z.string(),
  end: z.string(),
  position: z.number(),
  status: z.enum(['waiting', 'offered', 'accepted', 'expired', 'cancelled']),
  offerExpiresAt: z.string().nullable(),
});
export const notification = z.object({
  id: z.string(),
  type: z.enum([
    'booking_confirmed',
    'reminder',
    'waitlist_offer',
    'booking_cancelled_by_admin',
    'no_show',
    'strike',
    'suspended',
  ]),
  title: z.string(),
  body: z.string(),
  read: z.boolean(),
  createdAt: z.string(),
  link: z.string().nullable(),
});
export const block = z.object({
  id: z.string(),
  resourceId: z.string(),
  start: z.string(),
  end: z.string(),
  reason: z.string(),
  createdBy: z.string(),
});
export const auditEntry = z.object({
  id: z.string(),
  actorId: z.string(),
  actorName: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  reason: z.string().nullish(),
  createdAt: z.string(),
});
export const stats = z.object({
  bookings: z.number(),
  noShowRate: z.number(),
  utilisation: z.number(),
  waitlistFills: z.number(),
  lateCancels: z.number(),
});
export const errorBody = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
});

export type Block = z.infer<typeof block>;
export type User = z.infer<typeof user>;
export type Resource = z.infer<typeof resource>;
export type Slot = z.infer<typeof slot>;
export type Booking = z.infer<typeof booking>;
export type Entry = z.infer<typeof entry>;
export type Notice = z.infer<typeof notification>;
