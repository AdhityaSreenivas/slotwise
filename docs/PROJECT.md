# Slotwise: project documentation

Dev Duel, Round 1. Team Perfectionists: Adhitya Sreenivas S and Alshadh S.
Focus area: **booking shared resources**, without double bookings or no-shows.

## 1. The workflow and who uses it

The workflow is one sentence long: *someone wants a court, a lab bench or a seminar room for an hour.* On our
campus it runs through a WhatsApp group, a Google Form and a paper register at the desk.

| Who | What they do today | What they need |
| --- | --- | --- |
| **Student** | Scrolls the chat, asks "is court 2 free?", posts "booked 6 to 7" | To see what is free, and a booking that holds |
| **Caretaker, lab assistant** | Keeps a paper register, settles arguments at the door | To see who is next, add people from paper, overrule |
| **Sports or lab office** | Posts "court closed tomorrow" and hopes people read it | To close a place, tell those affected, act on repeated no-shows |

The three kinds of places differ: courts and lab equipment go by the hour, rooms by the half hour, and each
place can have its own limits.

## 2. Why the current way fails

| What happens | Why chat, form and paper cannot fix it | Slotwise |
| --- | --- | --- |
| Two people claim 6 PM | A chat shows the order of messages, not who owns a slot. A form accepts both answers. | One claim per slot, enforced by the database |
| Nobody knows what is free | The answer is spread over messages, form rows and a register | One live timetable, no sign-in |
| People book and do not come | Nothing notices an empty court, and nothing follows | Check-in, release after 15 minutes, strikes |
| Somebody cancels | The message is read by whoever happens to look | The first person waiting is offered the slot |
| The court is closed for repairs | Half the people miss the message | Affected bookings are cancelled with a reason and no strike |
| An argument about who changed what | There is no record | An audit log with a name and a time for every staff action |

### Would people switch?

Only if it is faster than the chat on the first day, and if it does not need everyone to join.

- **No account to look.** A link to a court can be pasted into the old group. It answers the most common
  question, "is it free?", on its own.
- **It works with part of the campus.** The caretaker adds paper bookings as walk-ins, which follow the same
  clash rule, so the timetable is right even when half the players never open the app.
- **The caretaker gains something too:** fewer arguments, and a list of who is next.

What we cannot promise: if the desk does not enter paper bookings, the timetable is wrong for those slots. The
caretaker is the one person who has to switch.

## 3. The solution

**A student** opens the timetable, taps a free slot and books. At the venue they type the printed code. If the
slot is taken, they see the next free times and can join the waitlist. If it opens, they have 10 minutes to
accept.

**The caretaker** sees the day on one timeline, adds walk-ins, checks people in by hand, and changes the code
when it has been shared.

**The office** blocks hours after seeing who is affected, sets limits per place, clears unfair strikes, and
reads the log and the numbers.

### The rules, and why

| Rule (default) | Reason |
| --- | --- |
| At most 2 open bookings and 120 minutes a day per type of place | Early birds should not take every evening |
| No two places at the same hour | Nobody can be in both |
| Check-in from 10 minutes before to 15 minutes after the start | Late enough for a class that runs over, early enough to save the rest of the hour |
| Missed booking or cancelling less than 60 minutes before: one strike | This late, hardly anyone else can use the slot |
| No strike in the first 5 minutes after booking | A mistap is not misuse |
| 3 strikes in 30 days: no booking for 7 days | It ends by itself, and the office can end it sooner |
| An offer lasts 10 minutes and holds the slot | A real offer, but nobody can block the line |

## 4. The messy parts

The full list, 21 situations with the answer, the reason, the limit and a link to the code, is on the site at
[/edge-cases](https://slotwise-chi-coral.vercel.app/edge-cases). The ones we find most interesting:

- **Two requests in the same moment.** "Check, then insert" lets both pass. We only insert, and a unique index
  refuses the second. The same claim protects bookings, walk-ins, blocks and waitlist offers.
- **One person against their own limit.** Five parallel bookings could each count the old total. Every booking
  first writes to the person's own record, so they run one after another.
- **The signal drops after tapping Book.** Each attempt carries a key. A repeat returns the first booking.
- **A sleeping server.** Free hosting stops when nobody visits, and its timers stop too. So no-shows and
  offers are also settled before each answer that depends on them.
- **Check-in in the last second.** The check-in and the no-show both require an untouched booking, so only one
  of them can happen.
- **Guessing passwords on a shared network.** A hostel shares one address, so a strict limit per address locks
  out everybody. We count failures per account, and allow more per address.

## 5. Architecture

A React site, an Express API and a MongoDB replica set. One process, split by subject (`auth`, `resources`,
`bookings`, `waitlist`, `notifications`, `admin`). Input is parsed at the edge, rules live in services, and each
change is one transaction together with its notification and its audit entry.

The data model, each design choice and **what breaks first with 10 times the users** are in
[ARCHITECTURE.md](ARCHITECTURE.md). The endpoints are in [API.md](../API.md).

## 6. Limits we accept

- **A shared code.** A photo of the sheet allows a check-in from bed until staff change the code. Location or a
  camera scan would be stricter, but both can be faked and both cost permissions. We chose paper.
- **Several accounts.** Only campus addresses can register, and `name+1@` addresses are refused. With a
  mail service connected, a new address must also be confirmed with an emailed code (`VERIFY_EMAIL`). If that
  service is down, new accounts are let in without one, so that no real student is locked out.
- **People who never look.** Without a mail service they see reminders and offers only in the app. The line moves
  on without them.
- **A night-time offer** also lasts only 10 minutes.
- **Favouritism at the desk** is logged, not prevented.
- **A lifted block** does not bring cancelled bookings back.

## 7. Setup, stack and AI tools

See the [README](../README.md).
