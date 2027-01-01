# Report

The newest results come first. The sections below them describe each half as it was built.

## Combined version for submission (1 January 2027)

### What changed when both halves were joined

- **Login limit, Bug 1 of [TEST-REPORT.md](TEST-REPORT.md).** Failed logins are now counted per account, so a
  changing proxy address no longer resets the limit. Successful logins do not count.
- **`npm ci`, Bug 2 of TEST-REPORT.md.** The lockfile now lists the packages for every platform.
- **Fake accounts.** `+` addresses are refused, and a code by email can be required (`VERIFY_EMAIL`).
- **New rules.** No two places at one hour. No strike within 5 minutes of booking.
- **Idempotency.** A key that comes back with a different request is refused.
- **Admin.** Open blocks are listed and can be lifted later. Rules per place have a screen.
- **Site.** An About page, an edge-cases page, "i" buttons, and a message while the server wakes up.

### Test results

| Check (1 January 2027, on a development machine) | Result |
| --- | --- |
| Backend lint and type check | Clean |
| Backend tests (`npm test`) | 90 of 90 passed |
| 50 people booking the same slot at once, on a local server (`npm run race`) | 1 booking created, 49 refused |
| Frontend lint, type check and production build | Clean |
| Frontend unit tests | 8 of 8 passed |
| Frontend browser tests (Pixel 7 and desktop, with accessibility checks) | 22 of 22 passed |


### Not verified

- **This version on the live server.** TEST-REPORT.md checked the version before it.
- **Real email**, including the code for new accounts. Only the logic was tested, with a fake sender.
- **Real phones, Safari and Firefox.**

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

- **Real email.** Only the logic was tested, with a fake sender. No SMTP server was used.
- **Rate limits per IP behind Render.** The live server saw changing addresses for one visitor, see
  TEST-REPORT.md. The limit per account does not depend on them.
- Load beyond the race tests.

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
- The seeded offer lasts until its slot starts, in three days, and not 10 minutes, so that a demo can show it.

## Frontend

### What was built
Landing page, sign in and register, browse, 7-day slot grid, booking with success and lost-race
paths, my bookings with code check-in and late-cancel warning, waitlist with offer countdown,
notifications, staff desk, admin (block, users, audit, stats), offline, suspended, empty, loading
and not-found states, and a mock API for every endpoint in API.md.

### First version: test results (2027-01-01, local, mock mode)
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
- No preview for a block: the affected list is worked out from the day's bookings.
- No way to read the current check in code, only to rotate it.
- Error codes and notification links listed in the backend section above are not in the contract.

### Known limits
- One slot per booking.
- Lists show the first page only; the staff desk asks for 100 bookings a day.

## Frontend redesign: Neon Campus (branch `frontend-redesign`)

### What changed
| Screen | Change |
|---|---|
| Landing | 3D tile campus, chat that shatters into a timetable, sideways steps, 50-request race, no-show hand-over, staff wipe, filling headline |
| Sign in, register | Split screen with a live tile grid, floating labels, button that turns into a check |
| Shell | Floating nav with a sliding pill, phone tab bar, bell that jiggles, offer card with a shrinking bar |
| Browse | Colour-block cards, one colour per kind of resource |
| Slot grid | Morning, afternoon and evening timetable, live "now" line, swipe between days |
| Booking | Side panel or bottom sheet, aqua flood, flip-board time, calendar file, next free slots after a lost race |
| My bookings, check in | Striped cards, swipe left to cancel, countdown ring, six code boxes |
| Staff, admin, profile, 404 | Bookings table, confirm dialog, colour stat tiles, wobbling tile |

Before: `frontend/screens/before/`. After: `frontend/screens/after/`. Both at 390 and 1440 px.

Photos were added to the landing page, browse, resource pages and tickets: seven Unsplash pictures, 18 to
79 kB each, chosen by resource name because the API has no images. They are not photos of the real venues.
Credits are in `frontend/README.md`.

### Bug found and fixed
After signing in, the app still showed "Sign in" until a reload. The first version on `frontend` has this bug.
A test now covers it.

### Results (local, mock mode)
- 18 Playwright tests (Pixel 7 and Desktop Chrome), 8 unit tests, lint, typecheck and build pass.
- gzip: main bundle 154 kB, landing 66 kB, 3D scene 160 kB (landing only), Lottie 53 kB (after a booking).
- Lighthouse mobile emulation, with a GPU: landing 92, `/app` 94. Sign in 98 before the photos were added.
  Accessibility 95, 100, 100. Landing with software rendering was 81 before the last speed fix, not remeasured.

### Differences from the brief
- The check in code is not shown after booking. API.md never sends it to students: it is printed at the
  venue. The flip board shows the booked time, and the button copies the booking details.
- Blocked slots show no reason, because the API sends none.
- Cards say "free today", not "free now", because that is what the number counts.
- On phones "Cancel booking" stays visible next to the swipe, so nobody has to discover a gesture.
- No bloom pass: volt tiles glow with their own material, which saves a post-processing library.

### Not verified
Real phones (frame rate, gyroscope, swipe), Safari and Firefox, and this branch against the live backend.
