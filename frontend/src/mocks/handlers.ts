import { delay, http, HttpResponse, type HttpResponseResolver, type PathParams } from 'msw';
import type { Booking, Slot } from '../api/schemas';
import { campusInstant, dateKey, time } from '../lib/time';
import { booking, CODE, HOT_RESOURCE, hotStart, seed, type Db, type MockUser } from './db';

const STORE = 'slotwise.mockdb';
let db: Db | undefined;
const load = () => {
  if (db) return db;
  const saved = globalThis.localStorage?.getItem(STORE);
  db = saved ? (JSON.parse(saved) as Db) : seed();
  return db;
};
const save = () => globalThis.localStorage?.setItem(STORE, JSON.stringify(db));
export const resetMock = () => {
  db = seed();
  save();
};

class Fail {
  constructor(
    public status: number,
    public code: string,
    public message: string,
    public details = {},
  ) {}
}
const RANK = { student: 0, staff: 1, admin: 2 };
type Body = Record<string, string> & { rules?: object; isActive?: boolean };
interface Ctx {
  db: Db;
  body: Body;
  params: PathParams;
  query: URLSearchParams;
  request: Request;
  user: () => MockUser;
  need: (role: 'staff' | 'admin') => MockUser;
}

const LIVE: Booking['status'][] = ['confirmed', 'checked_in', 'no_show'];
const overlaps = (a: { start: string; end: string }, start: string, end: string) =>
  a.start < end && a.end > start;
const find = <T extends { id: string }>(list: T[], id: unknown) => {
  const item = list.find((x) => x.id === id);
  if (!item) throw new Fail(404, 'NOT_FOUND', 'Not found.');
  return item;
};
const notify = (
  d: Db,
  userId: string,
  type: Db['notices'][number]['type'],
  title: string,
  body: string,
) =>
  d.notices.unshift({
    id: `n${++d.seq}`,
    userId,
    type,
    title,
    body,
    read: false,
    createdAt: new Date().toISOString(),
    link: type === 'waitlist_offer' ? '/waitlist' : '/me',
  });
const log = (
  d: Db,
  actor: MockUser,
  action: string,
  targetType: string,
  targetId: string,
  reason = '',
) =>
  d.audit.unshift({
    id: `a${++d.seq}`,
    actorId: actor.id,
    actorName: actor.name,
    action,
    targetType,
    targetId,
    reason,
    createdAt: new Date().toISOString(),
  });
const publicUser = (u: MockUser) => {
  const { password: _password, ...rest } = u;
  void _password;
  return rest;
};

/** Moves waiting entries to offered or expired as time passes. */
function sweep(d: Db) {
  const now = Date.now();
  for (const e of d.waitlist) {
    if (e.status === 'waiting' && now >= e.offerAt) {
      e.status = 'offered';
      e.offerExpiresAt = new Date(now + 10 * 60_000).toISOString();
      notify(
        d,
        e.userId,
        'waitlist_offer',
        'A slot opened for you',
        `${e.resourceName} at ${time(e.start)}. Take it within 10 minutes.`,
      );
    } else if (e.status === 'offered' && e.offerExpiresAt! < new Date(now).toISOString()) {
      e.status = 'expired';
    }
  }
}

function slots(d: Db, resourceId: string, date: string, userId?: string): Slot[] {
  const r = find(d.resources, resourceId);
  const out: Slot[] = [];
  const close = campusInstant(date, r.closeTime).getTime();
  const step = r.slotMinutes * 60_000;
  for (let t = campusInstant(date, r.openTime).getTime(); t + step <= close; t += step) {
    const start = new Date(t).toISOString();
    const end = new Date(t + step).toISOString();
    const taken = d.bookings.find(
      (b) => b.resourceId === resourceId && LIVE.includes(b.status) && overlaps(b, start, end),
    );
    let status: Slot['status'] = 'free';
    if (taken && taken.userId === userId && end > new Date().toISOString()) status = 'mine';
    else if (t <= Date.now()) status = 'past';
    else if (
      !r.isActive ||
      d.blocks.some((b) => b.resourceId === resourceId && overlaps(b, start, end))
    )
      status = 'blocked';
    else if (taken || (d.hotTried && resourceId === HOT_RESOURCE && start === hotStart()))
      status = 'booked';
    const waitlistCount = d.waitlist.filter(
      (e) =>
        e.resourceId === resourceId &&
        ['waiting', 'offered'].includes(e.status) &&
        overlaps(e, start, end),
    ).length;
    out.push({ start, end, status, waitlistCount });
  }
  return out;
}

/** The clash and limit rules shared by booking, walk-in and offers. */
function claim(d: Db, resourceId: string, start: string, end: string, user?: MockUser) {
  const r = find(d.resources, resourceId);
  if (user?.suspendedUntil && user.suspendedUntil > new Date().toISOString())
    throw new Fail(403, 'SUSPENDED', 'You are suspended.');
  const rule = (name: string) => new Fail(422, 'RULE_VIOLATION', 'Rule broken.', { rule: name });
  if (start <= new Date().toISOString()) throw rule('inPast');
  const day = dateKey(Date.parse(start));
  const range = slots(d, resourceId, day).filter((s) => s.start >= start && s.end <= end);
  if (!range.length || range[0]!.start !== start || range.at(-1)!.end !== end)
    throw rule('outsideHours');
  if (d.blocks.some((b) => b.resourceId === resourceId && overlaps(b, start, end)) || !r.isActive)
    throw new Fail(409, 'SLOT_BLOCKED', 'Blocked.');
  if (
    d.bookings.some(
      (b) => b.resourceId === resourceId && LIVE.includes(b.status) && overlaps(b, start, end),
    )
  )
    throw new Fail(409, 'SLOT_TAKEN', 'Someone booked this slot first.');
  if (!user) return r;
  if (Date.parse(start) - Date.now() > r.rules.maxAdvanceDays * 86_400_000)
    throw rule('maxAdvanceDays');
  const mine = d.bookings.filter((b) => b.userId === user.id && b.status === 'confirmed');
  if (mine.filter((b) => b.start > new Date().toISOString()).length >= r.rules.maxActivePerUser)
    throw rule('maxActivePerUser');
  const minutes = mine
    .filter((b) => b.resourceId === resourceId && dateKey(Date.parse(b.start)) === day)
    .concat({ start, end } as Booking)
    .reduce((sum, b) => sum + (Date.parse(b.end) - Date.parse(b.start)) / 60_000, 0);
  if (minutes > r.rules.maxMinutesPerDay) throw rule('maxMinutesPerDay');
  if (mine.some((b) => overlaps(b, start, end))) throw rule('twoPlacesAtOnce');
  return r;
}
const length = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 60_000;

function route(
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  run: (ctx: Ctx) => [number, unknown?],
) {
  const resolver: HttpResponseResolver = async ({ request, params }) => {
    const d = load();
    sweep(d);
    const body = (await request
      .clone()
      .json()
      .catch(() => ({}))) as Body;
    const id = request.headers.get('Authorization')?.replace('Bearer mock-', '');
    const user = () => {
      const found = d.users.find((u) => u.id === id);
      if (!found) throw new Fail(401, 'UNAUTHORIZED', 'Please sign in again.');
      return found;
    };
    const need = (role: 'staff' | 'admin') => {
      const u = user();
      if (RANK[u.role] < RANK[role]) throw new Fail(403, 'FORBIDDEN', 'Not allowed.');
      return u;
    };
    await delay(150);
    try {
      const [status, data] = run({
        db: d,
        body,
        params,
        request,
        user,
        need,
        query: new URL(request.url).searchParams,
      });
      save();
      return data === undefined
        ? new HttpResponse(null, { status })
        : HttpResponse.json(data as object, { status });
    } catch (e) {
      if (!(e instanceof Fail)) throw e;
      save();
      return HttpResponse.json(
        { error: { code: e.code, message: e.message, details: e.details } },
        { status: e.status },
      );
    }
  };
  return http[method](`*/api/v1${path}`, resolver);
}

/** Returns the stored booking for a repeated key, otherwise creates one. */
function once(d: Db, request: Request, userId: string, create: () => Booking): [number, unknown] {
  const header = request.headers.get('Idempotency-Key');
  const key = header && `${userId}:${header}`;
  const seen = key ? d.keys[key] : undefined;
  if (seen) return [200, { booking: find(d.bookings, seen) }];
  const made = create();
  if (key) d.keys[key] = made.id;
  notify(d, userId, 'booking_confirmed', 'Booked', `${made.resourceName} at ${time(made.start)}.`);
  return [201, { booking: made }];
}

export const handlers = [
  route('get', '/health', () => [200, { ok: true, db: 'up' }]),
  route('post', '/internal/sweep', ({ request }) => {
    if (request.headers.get('X-Cron-Secret') !== 'mock') throw new Fail(401, 'UNAUTHORIZED', 'No.');
    return [200, { noShows: 0, offersExpired: 0, offersMade: 0, remindersSent: 0 }];
  }),
  route('post', '/auth/register', ({ db: d, body }) => {
    const { name = '', email = '', password = '' } = body;
    if (!name.trim() || password.length < 8)
      throw new Fail(400, 'VALIDATION', 'Enter your name and a password of 8 or more characters.');
    if (!email.endsWith('@campus.test'))
      throw new Fail(403, 'EMAIL_DOMAIN_NOT_ALLOWED', 'Domain not allowed.');
    if (d.users.some((u) => u.email === email)) throw new Fail(409, 'EMAIL_TAKEN', 'Taken.');
    const u: MockUser = {
      id: `u${++d.seq}`,
      name,
      email,
      password,
      role: 'student',
      strikes: 0,
      suspendedUntil: null,
      emailVerified: true,
    };
    d.users.push(u);
    return [201, { user: publicUser(u), token: `mock-${u.id}` }];
  }),
  route('post', '/auth/login', ({ db: d, body }) => {
    const u = d.users.find((x) => x.email === body.email && x.password === body.password);
    if (!u) throw new Fail(401, 'INVALID_CREDENTIALS', 'Wrong email or password.');
    return [200, { user: publicUser(u), token: `mock-${u.id}` }];
  }),
  route('get', '/auth/me', ({ user }) => [200, { user: publicUser(user()) }]),

  route('get', '/resources', ({ db: d, query }) => [
    200,
    { resources: d.resources.filter((r) => !query.get('type') || r.type === query.get('type')) },
  ]),
  route('get', '/resources/:id', ({ db: d, params }) => [
    200,
    { resource: find(d.resources, params.id) },
  ]),
  route('get', '/resources/:id/availability', ({ db: d, params, query, request }) => {
    const id = String(params.id);
    const date = query.get('date') ?? dateKey();
    const userId = request.headers.get('Authorization')?.replace('Bearer mock-', '');
    return [200, { resourceId: id, date, slots: slots(d, id, date, userId) }];
  }),

  route('post', '/bookings', ({ db: d, body, request, user }) => {
    const u = user();
    const { resourceId = '', start = '', end = '' } = body;
    return once(d, request, u.id, () => {
      if (resourceId === HOT_RESOURCE && start === hotStart()) {
        d.hotTried = true;
        throw new Fail(409, 'SLOT_TAKEN', 'Someone booked this slot first.');
      }
      claim(d, resourceId, start, end, u);
      return booking(d, resourceId, u, new Date(start), length(start, end));
    });
  }),
  route('get', '/bookings/me', ({ db: d, query, user }) => {
    const id = user().id;
    const past = query.get('when') === 'past';
    const over = (b: Booking) =>
      !['confirmed', 'checked_in'].includes(b.status) || b.end <= new Date().toISOString();
    const list = d.bookings.filter((b) => b.userId === id && over(b) === past);
    return [200, { bookings: list.sort((a, b) => a.start.localeCompare(b.start)) }];
  }),
  route('get', '/bookings/:id', ({ db: d, params, user }) => {
    const u = user();
    const b = find(d.bookings, params.id);
    if (b.userId !== u.id && u.role === 'student') throw new Fail(403, 'FORBIDDEN', 'Not yours.');
    return [200, { booking: b }];
  }),
  route('post', '/bookings/:id/cancel', ({ db: d, params, user }) => {
    const u = user();
    const b = find(
      d.bookings.filter((x) => x.userId === u.id),
      params.id,
    );
    if (b.status !== 'confirmed') throw new Fail(409, 'NOT_CANCELLABLE', 'Cannot cancel.');
    const lead = find(d.resources, b.resourceId).rules.lateCancelMinutes * 60_000;
    const justBooked = Date.now() - Date.parse(b.createdAt) < 5 * 60_000;
    const strikeAdded = !justBooked && Date.parse(b.start) - Date.now() < lead;
    if (strikeAdded) u.strikes += 1;
    b.status = 'cancelled';
    return [200, { booking: b, strikeAdded }];
  }),
  route('post', '/bookings/:id/check-in', ({ db: d, params, body, user }) => {
    const id = user().id;
    const b = find(
      d.bookings.filter((x) => x.userId === id),
      params.id,
    );
    const now = new Date().toISOString();
    if (now < b.checkInOpensAt) throw new Fail(409, 'CHECKIN_NOT_OPEN', 'Not open.');
    if (now > b.checkInClosesAt) throw new Fail(409, 'CHECKIN_CLOSED', 'Closed.');
    if ((body.code ?? '').toUpperCase() !== (d.codes[b.resourceId] ?? CODE))
      throw new Fail(400, 'CHECKIN_CODE_INVALID', 'Wrong code.');
    b.status = 'checked_in';
    return [200, { booking: b }];
  }),

  route('post', '/waitlist', ({ db: d, body, user }) => {
    const u = user();
    const { resourceId = '', start = '', end = '' } = body;
    if (u.suspendedUntil) throw new Fail(403, 'SUSPENDED', 'Suspended.');
    const day = slots(d, resourceId, dateKey(Date.parse(start)));
    if (day.find((s) => s.start === start)?.status === 'free')
      throw new Fail(409, 'SLOT_FREE', 'Free.');
    const queue = d.waitlist.filter(
      (e) =>
        e.resourceId === resourceId &&
        e.start === start &&
        ['waiting', 'offered'].includes(e.status),
    );
    if (queue.some((e) => e.userId === u.id)) throw new Fail(409, 'ALREADY_WAITING', 'Waiting.');
    const e = {
      id: `w${++d.seq}`,
      userId: u.id,
      resourceId,
      start,
      end,
      resourceName: find(d.resources, resourceId).name,
      position: queue.length + 1,
      status: 'waiting' as const,
      offerExpiresAt: null,
      offerAt: Date.now() + 20_000,
    };
    d.waitlist.push(e);
    return [201, { entry: e }];
  }),
  route('get', '/waitlist/me', ({ db: d, user }) => {
    const id = user().id;
    return [
      200,
      { entries: d.waitlist.filter((e) => e.userId === id && e.status !== 'cancelled') },
    ];
  }),
  route('post', '/waitlist/:id/accept', ({ db: d, params, request, user }) => {
    const u = user();
    const e = find(
      d.waitlist.filter((x) => x.userId === u.id),
      params.id,
    );
    return once(d, request, u.id, () => {
      if (e.status === 'expired') throw new Fail(410, 'OFFER_EXPIRED', 'Expired.');
      if (e.status !== 'offered') throw new Fail(409, 'NOT_OFFERED', 'No offer.');
      const made = booking(d, e.resourceId, u, new Date(e.start), length(e.start, e.end));
      e.status = 'accepted';
      return made;
    });
  }),
  route('delete', '/waitlist/:id', ({ db: d, params, user }) => {
    const id = user().id;
    find(
      d.waitlist.filter((x) => x.userId === id),
      params.id,
    ).status = 'cancelled';
    return [204];
  }),

  route('get', '/notifications', ({ db: d, query, user }) => {
    const id = user().id;
    const mine = d.notices.filter((n) => n.userId === id);
    return [
      200,
      {
        notifications: query.get('unread') ? mine.filter((n) => !n.read) : mine,
        unreadCount: mine.filter((n) => !n.read).length,
      },
    ];
  }),
  route('post', '/notifications/read-all', ({ db: d, user }) => {
    const id = user().id;
    d.notices.forEach((n) => {
      if (n.userId === id) n.read = true;
    });
    return [204];
  }),
  route('post', '/notifications/:id/read', ({ db: d, params, user }) => {
    user();
    find(d.notices, params.id).read = true;
    return [204];
  }),

  route('get', '/admin/bookings', ({ db: d, query, need }) => {
    need('staff');
    const date = query.get('date');
    const rid = query.get('resourceId');
    return [
      200,
      {
        bookings: d.bookings.filter(
          (b) => (!date || dateKey(Date.parse(b.start)) === date) && (!rid || b.resourceId === rid),
        ),
      },
    ];
  }),
  route('post', '/admin/walk-ins', ({ db: d, body, need }) => {
    const staff = need('staff');
    const { resourceId = '', start = '', end = '', name = '' } = body;
    if (!name.trim()) throw new Fail(400, 'VALIDATION', 'Enter a name.');
    claim(d, resourceId, start, end);
    const b = booking(
      d,
      resourceId,
      { id: null, name: name.trim() },
      new Date(start),
      length(start, end),
      'walk_in',
    );
    log(d, staff, 'walk_in', 'booking', b.id, body.note);
    return [201, { booking: b }];
  }),
  route('post', '/admin/bookings/:id/check-in', ({ db: d, params, need }) => {
    const staff = need('staff');
    const b = find(d.bookings, params.id);
    b.status = 'checked_in';
    log(d, staff, 'manual_check_in', 'booking', b.id);
    return [200, { booking: b }];
  }),
  route('post', '/admin/bookings/:id/cancel', ({ db: d, params, body, need }) => {
    const staff = need('staff');
    const b = find(d.bookings, params.id);
    b.status = 'admin_cancelled';
    if (b.userId)
      notify(d, b.userId, 'booking_cancelled_by_admin', 'Booking cancelled', body.reason ?? '');
    log(d, staff, 'cancel_booking', 'booking', b.id, body.reason);
    return [200, { booking: b }];
  }),
  route('get', '/admin/blocks', ({ db: d, need }) => {
    need('admin');
    return [200, { blocks: d.blocks.filter((b) => b.end > new Date().toISOString()) }];
  }),
  route('post', '/admin/blocks', ({ db: d, body, need }) => {
    const admin = need('admin');
    const { resourceId = '', start = '', end = '', reason = '' } = body;
    if (reason.trim().length < 3 || !(start < end))
      throw new Fail(400, 'VALIDATION', 'Give a reason and an end after the start.');
    const block = { id: `k${++d.seq}`, resourceId, start, end, reason, createdBy: admin.id };
    d.blocks.push(block);
    const hit = d.bookings.filter(
      (b) => b.resourceId === resourceId && b.status === 'confirmed' && overlaps(b, start, end),
    );
    hit.forEach((b) => {
      b.status = 'admin_cancelled';
      if (b.userId) notify(d, b.userId, 'booking_cancelled_by_admin', 'Booking cancelled', reason);
    });
    log(d, admin, 'block', 'resource', resourceId, reason);
    return [201, { block, cancelledBookingIds: hit.map((b) => b.id) }];
  }),
  route('delete', '/admin/blocks/:id', ({ db: d, params, need }) => {
    const admin = need('admin');
    const block = find(d.blocks, params.id);
    d.blocks = d.blocks.filter((b) => b !== block);
    log(d, admin, 'unblock', 'resource', block.resourceId);
    return [204];
  }),
  route('get', '/admin/users', ({ db: d, query, need }) => {
    need('admin');
    const q = (query.get('q') ?? '').toLowerCase();
    return [
      200,
      {
        users: d.users
          .filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q))
          .map(publicUser),
      },
    ];
  }),
  route('post', '/admin/users/:id/clear-strikes', ({ db: d, params, body, need }) => {
    const admin = need('admin');
    if ((body.reason ?? '').trim().length < 3) throw new Fail(400, 'VALIDATION', 'Give a reason.');
    const u = find(d.users, params.id);
    u.strikes = 0;
    u.suspendedUntil = null;
    log(d, admin, 'clear_strikes', 'user', u.id, body.reason);
    return [200, { user: publicUser(u) }];
  }),
  route('patch', '/admin/resources/:id', ({ db: d, params, body, need }) => {
    const admin = need('admin');
    const r = find(d.resources, params.id);
    Object.assign(r, body, { rules: { ...r.rules, ...body.rules } });
    log(d, admin, 'update_resource', 'resource', r.id);
    return [200, { resource: r }];
  }),
  route('post', '/admin/resources/:id/rotate-code', ({ db: d, params, need }) => {
    const staff = need('staff');
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join(
      '',
    );
    d.codes[String(params.id)] = code;
    log(d, staff, 'rotate_code', 'resource', String(params.id));
    return [200, { checkInCode: code }];
  }),
  route('get', '/admin/audit', ({ db: d, query, need }) => {
    need('admin');
    return [200, { entries: d.audit.slice(0, Number(query.get('limit') ?? 50)) }];
  }),
  route('get', '/admin/stats', ({ db: d, query, need }) => {
    need('admin');
    const from = query.get('from')!;
    const to = query.get('to')!;
    const inRange = (iso: string) =>
      dateKey(Date.parse(iso)) >= from && dateKey(Date.parse(iso)) <= to;
    const list = d.bookings.filter((b) => inRange(b.start));
    const n = (s: Booking['status']) => list.filter((b) => b.status === s).length;
    return [
      200,
      {
        bookings: list.length,
        noShowRate:
          n('no_show') + n('checked_in') ? n('no_show') / (n('no_show') + n('checked_in')) : 0,
        utilisation: Math.min(1, list.length / 100),
        waitlistFills: d.waitlist.filter((e) => e.status === 'accepted' && inRange(e.start)).length,
        lateCancels: 0,
      },
    ];
  }),
];
