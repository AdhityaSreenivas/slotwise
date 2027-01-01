# Slotwise

**One booking system for campus courts, lab equipment and seminar rooms, in place of a WhatsApp group and a Google Form.**

| | |
| --- | --- |
| Live site | https://slotwise-chi-coral.vercel.app |
| API | https://slotwise-acma.onrender.com/api/v1/health |
| Demo video | **TODO: add the link here** |
| Project documentation | [docs/PROJECT.md](docs/PROJECT.md): the workflow, why the old way fails, our solution and its limits |
| Answers to the judging questions | [docs/PROJECT.md, section 7](docs/PROJECT.md#7-answers-to-the-judging-questions) |
| Edge cases | On the site at [/edge-cases](https://slotwise-chi-coral.vercel.app/edge-cases) |

Built for Dev Duel (Elan & nVision 2027, IIT Hyderabad), theme *Beyond the Group Chat*, focus area
*Booking shared resources*, by team **Perfectionists**: Adhitya Sreenivas S (backend) and Alshadh S (frontend).

## Try it

Browsing needs no account. On the [sign-in page](https://slotwise-chi-coral.vercel.app/login) tap a demo
account to fill the form. The password is `Demo@1234` for all of them.

| Account | Role | What to try |
| --- | --- | --- |
| `student1@campus.test` | Student | Take the open waitlist offer, book a slot, cancel it |
| `student2@campus.test` | Student | Has 2 strikes and a missed booking |
| `staff@campus.test` | Caretaker | Add a walk-in, check someone in by hand, make a new check-in code |
| `admin@campus.test` | Sports office | Block hours, lift a block, change rules, clear strikes, read the audit log |

- **Check-in:** book a slot that starts soon. Check-in opens 10 minutes before the start. Get the code as
  `staff` under *Check in code > Make a new code*, as if it were printed at the venue.
- **The demo offer** stays open for days so that you can see it. A real offer lasts 10 minutes.
- **First load:** the free server sleeps when nobody visits. Waking it can take about a minute.

## The problem

On our campus, courts, lab benches and seminar rooms are booked in a WhatsApp group and a Google Form.

- Two people claim the same slot and find out at the court.
- People book and never come, and the court stays empty.
- Nobody can see what is free without scrolling and asking.
- The caretaker keeps a paper register and cannot overrule anything in the chat.

**Why switch?** The link to a court answers "is it free?" faster than the group can, without an account. A
booking is final, a missed booking frees the slot for the next person, and people who stay on paper still
count, because the caretaker adds them. More in [docs/PROJECT.md](docs/PROJECT.md).

## What people at other colleges say

These are reactions to Slotwise from people at other colleges, in their own words. They have not used it on their
own campus yet.

> "This is a really useful solution, i have always wanted to do this myself but just wasn't able to. I would definitely use this over calls and whatsapp anyday. Great idea and well executed. Waiting for this to be in my campus"
>
> **Krishna, MSAP**

<!-- -->

> "Wow, if only our college had something like this."
>
> **Dhanya, SKCET**

<!-- -->

> "This would be very useful not only in my college, but in the whole town. I would much rather book through such a service than have to deal with so many calls and messages"
>
> **Shivashylee, Krishna University**

<!-- -->

> "I love the idea of such a booking service, would have prevented so many petty fights from taking place."
>
> **Roger Prakas, KPR**

<!-- -->

> "We have the hall booking system in our portal. but we seriously need the sports arena booking system in our college, it is getting too crowded and out of control nowadays. Especially with the freshers."
>
> **SRM**

## What it does

- **Live timetable** for every place, 7 days ahead, without signing in.
- **No double bookings.** A unique index in the database decides, not a check that two people can both pass.
  In our race test, 50 parallel requests for one slot give one booking and 49 clean refusals.
- **No-shows** release the slot after 15 minutes, add a strike, and pass the slot to the waitlist.
- **Waitlist** with offers that hold the slot for 10 minutes, then move on. Nobody can block the line.
- **Check-in** with a code printed at the venue.
- **Staff desk** for walk-ins, check-in by hand, cancelling and new codes.
- **Admin** tools to block hours, set rules per place, clear strikes and read the audit log and numbers.

## Architecture

```
Browser (React)  ->  Express API (Node, TypeScript)  ->  MongoDB replica set
                         ^                                transactions, unique indexes
     free cron  ---------+  every 5 minutes: no-shows, offers, reminders
```

Our own backend, no backend-as-a-service. Routes only parse input, services hold the rules, and every change
is one transaction. The data model, the concurrency design and what breaks first at 10 times the users are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The contract between both halves is [API.md](API.md).

| Part | Stack |
| --- | --- |
| Backend | Node 22, TypeScript, Express 5, MongoDB with Mongoose 8, Zod, JWT, bcrypt, Vitest |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS 4, TanStack Query, Zod, Motion, GSAP, three.js, Playwright |
| Hosting | Render (API), MongoDB Atlas (database), Vercel (site) |

Why MongoDB? We need two things from a database: a unique index and transactions. MongoDB has both, and its
free tier is a replica set, which transactions need. PostgreSQL would have worked as well.

## Run it locally

You need Node 22 or newer. For the site alone, with a mock API in the browser:

```bash
cd frontend
npm ci
npm run dev:mock          # http://localhost:5173
```

For everything you also need a MongoDB **replica set**: a free Atlas cluster, or a local
`mongod --replSet rs0` after `rs.initiate()` in mongosh.

```bash
cd backend
npm ci
cp .env.example .env      # fill in MONGODB_URI, JWT_SECRET and CRON_SECRET
npm run seed              # sample data, prints the check-in codes
npm run dev               # http://localhost:4000/api/v1/health

# in a second terminal
cd frontend
npm ci
npm run dev               # http://localhost:5173, uses the local API
```

Variables, scripts and deployment: [backend/README.md](backend/README.md) and
[frontend/README.md](frontend/README.md).

### Tests

```bash
cd backend  && npm run lint && npm run typecheck && npm test
cd frontend && npm run lint && npm run typecheck && npm test && npm run e2e
cd backend  && npm run race -- https://slotwise-acma.onrender.com   # 50 bookings for one slot
```

The backend tests run against a real MongoDB replica set in memory. The results are in [REPORT.md](REPORT.md),
and a separate check of the live server is in [TEST-REPORT.md](TEST-REPORT.md).

## Known limits

We would rather name these than have you find them. The site lists them next to each
[edge case](https://slotwise-chi-coral.vercel.app/edge-cases).

- A photo of the printed code in a chat allows check-in from anywhere until staff change the code.
- Confirming an email address is built but switched off here, because the sample addresses have no mailboxes.
  Until a campus turns it on, one person can register several campus addresses.
- Entries on paper are invisible until the caretaker types them in.
- Reminders and offers reach people outside the app only when a mail server is connected.
- The app books one slot at a time, although the API accepts longer ranges.

## AI tools used

We used AI coding assistants, and disclose them here as the rules ask:

- **Claude Code**: building the backend and the frontend, tests and documentation.
- **Google Antigravity**: testing.
- **OpenCode**: review.

Commits with the author "Claude" were made by Claude Code from our specification.

## Credits

Open-source libraries: see [backend/README.md](backend/README.md#open-source-libraries) and
[frontend/README.md](frontend/README.md#credits). The photos are from Unsplash and do not show the real venues.
All people and bookings are sample data.
