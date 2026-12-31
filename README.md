# Slotwise

One booking system for campus courts, lab equipment and seminar rooms, in place of a WhatsApp group
and a Google Form. Built for the Dev Duel hackathon (Elan & nVision 2027, IIT Hyderabad) by team
Perfectionists: Adhitya Sreenivas S (backend) and Alshadh S (frontend).

The contract between both parts is [API.md](API.md).

## Backend

Node 22, TypeScript, Express 5 and MongoDB, in [backend/](backend/README.md).

- Two people can never book the same slot: a unique index in the database decides, not a check.
- No-shows release the slot, add a strike and pass the slot to the waitlist.
- Staff can add walk-ins, check people in and cancel. Admins can block, change rules and clear strikes.
  Every one of these actions is in an audit log.

[Set up and deploy](backend/README.md) | [Architecture](docs/ARCHITECTURE.md) | [Report](REPORT.md)

## Frontend

React and TypeScript, in [frontend/](frontend/README.md): see what is free without signing in,
book in two taps, check in with the venue code, waitlist offers, a staff desk and admin tools.
It runs on its own with a mock API for demos.

[Set up and deploy](frontend/README.md) | [Design](frontend/DESIGN.md)
