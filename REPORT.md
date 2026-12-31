# Report

## Backend

### What was built

Everything in the [contract](API.md): auth, resources and availability, bookings, check-in, waitlist,
notifications, staff and admin tools, audit log, statistics, health and sweep. Also the seed data, the
race script and `render.yaml`. The reasons are in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Test results

| Check | Result |
| --- | --- |
| `npm test` | 80 of 80 tests passed, in 10 files, against MongoDB 8.0 as a replica set |
| `npm run lint`, `npm run typecheck` | Clean |
| `npm ci && npm run build` with `NODE_ENV=production`, from a fresh clone | Works |
| `npm run seed`, `npm start`, `npm run race` on one machine | 50 parallel bookings: one 201, 49 `SLOT_TAKEN`, in two runs |

All 12 test topics of the brief are covered. The race test sends 20 parallel bookings by 20 users:
one 201, nineteen `SLOT_TAKEN`, one slot claim.

### Not verified

- **The deployed server.** Nothing ran on Render or Atlas yet. Run the race script there.
- **Real email.** Only the logic was tested, with a fake sender. No SMTP server was used.
- **Rate limits per IP behind Render.** They need the right number of proxies. If people on different
  networks share one login limit, raise `TRUST_PROXY_HOPS`.
- **The frontend with this API**, and load beyond the race tests.
- The Google Antigravity and OpenCode passes are not part of these results.

### Changes to API.md

None. The file is at the repository root and not in `docs/`, and it was left there.

Where the contract is silent, the backend does this. The frontend should know it:

- More error codes: 401 `UNAUTHORIZED` (no or bad token), 403 `FORBIDDEN` (role or not the owner),
  403 `ORIGIN_NOT_ALLOWED`, 413 `PAYLOAD_TOO_LARGE`, 429 `RATE_LIMITED` on any write, 500 `INTERNAL`.
- `POST /waitlist/:id/accept` with a repeated `Idempotency-Key` returns 200, like bookings. It can also
  return 403 `SUSPENDED` and 422 `RULE_VIOLATION`.
- All lists have `limit` (20, audit 50, at most 100) and `nextCursor`, which is null on the last page.
- A closed resource (`isActive: false`) shows its slots as `blocked`; booking gives 409 `SLOT_BLOCKED`.
- During an offer the slot is held and shows as `booked`. If the person with the offer tries to book it
  the normal way, `SLOT_TAKEN` has `details.waitlistEntryId`.
- Joining the waitlist for a slot you hold gives 409 `ALREADY_WAITING`. `position` is 0 when an entry
  is no longer active.
- Notification links are `/bookings/<id>` and `/waitlist`. The frontend needs these routes, or must map
  them.
- `noShowRate` and `utilisation` are fractions from 0 to 1.

### Choices beyond the brief

- A waitlist offer reserves the slot for its 10 minutes, so an accepted offer cannot fail because
  someone else was faster.
- Someone who takes over a slot after a no-show gets 15 minutes from that moment to check in.
  Otherwise they would get a strike at once.
- A walk-in for a slot that has already begun counts as checked in.
- A booking made less than 30 minutes ahead gets no separate reminder.
- Staff check-in by hand needs no code, but the same time window applies.

### Known limits

- **`npm audit` reports a critical advisory in the MongoDB driver** that Mongoose 8 uses
  (GHSA-qmhq-mh7j-xr7c). It is about `mongodb+srv://` addresses, and version 6 of the driver has no
  fix. Use the `mongodb://` string, as in `backend/README.md`. Moving to Mongoose 9 removes it for good.
  A second advisory is about OIDC login, which Slotwise does not use. A third one, about mixed-up
  replies, is fixed by the pinned driver version 6.22.
- The seeded offer lasts 12 hours and not 10 minutes, so that a demo can show it.

## Frontend

### What was built
Landing page, sign in and register, browse, 7-day slot grid, booking with success and lost-race
paths, my bookings with code check-in and late-cancel warning, waitlist with offer countdown,
notifications, staff desk, admin (block, users, audit, stats), offline, suspended, empty, loading
and not-found states, and a mock API for every endpoint in API.md.

### Test results (2027-01-01, local, mock mode)
- Typecheck, lint and build pass. 8 unit tests pass.
- 16 Playwright tests pass (8 flows on Pixel 7 and Desktop Chrome), including no sideways scroll
  at 360 px and no serious axe issues on each route tested.
- `/app` initial JavaScript: 167.1 kB gzip.
- Lighthouse, mobile emulation on a laptop: `/app` performance 97, accessibility 100;
  `/` performance 100, accessibility 95. Measured on the mock build.

### Not verified
- Nothing has run against the real backend: responses, CORS and error codes are untested.
- No real phone: frame rate, swipe, vibration, touch ripple and on-screen keyboard.
- Safari and Firefox. Screen readers. Text at 200 percent.
- Animated landing page: only checked by screenshots at 390 px and for console errors.
- The Vercel deploy itself.

### Missing from API.md
- A blocked slot has no reason, so the grid shows "Blocked" without one.
- No way to list blocks: a block can only be removed right after it is made.
- No preview for a block: the affected list is worked out from the day's bookings.
- No way to read the current check in code, only to rotate it.
- Error codes and notification links listed in the backend section above are not in the contract.

### Known limits
- Changing resource rules (`PATCH /admin/resources/:id`) has no screen.
- One slot per booking.
- Lists show the first page only; the staff desk asks for 100 bookings a day.
