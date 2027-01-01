# Slotwise frontend

Vite, React 18 and TypeScript. It talks to the backend through [API.md](../API.md).
Design notes are in [DESIGN.md](DESIGN.md).

## Setup
Node 22 or newer.

```sh
cd frontend
npm install
npm run dev:mock   # no backend needed
npm run dev        # against VITE_API_URL
```

## Environment
| Variable | Meaning |
|---|---|
| `VITE_API_URL` | Backend base URL **including** `/api/v1`. Default `http://localhost:4000/api/v1`. |
| `VITE_USE_MOCKS` | `true` runs the whole app on a mock API in the browser. |

Both are read at build time, so redeploy after changing them.

## Scripts
`npm run build`, `preview`, `typecheck`, `lint`, `format`, `test` (unit), `e2e` (Playwright on
Pixel 7 and Desktop Chrome in mock mode; run `npx playwright install chromium` once).

## Deploy on Vercel
1. Push the branch to GitHub.
2. Vercel, Add New, Project, import the repository.
3. Set **Root Directory** to `frontend`. The framework is Vite.
4. In Settings, Git, set the production branch to `frontend` (until it is merged into `main`).
5. Add `VITE_API_URL` = `https://<backend host>/api/v1` and `VITE_USE_MOCKS` = `false`.
   For a demo without a backend set `VITE_USE_MOCKS` = `true` instead.
6. Deploy. `vercel.json` sends every path to `index.html`, so deep links work.
7. On the backend, add the Vercel URL to `FRONTEND_ORIGINS`, or the browser will be refused.

## Demo logins
Password for all: `Demo@1234`

| Email | Role |
|---|---|
| student1@campus.test, student2@campus.test | student |
| staff@campus.test | staff |
| admin@campus.test | admin |
| suspended@campus.test (mock mode only) | paused student |

In mock mode: the check in code is `ABC234`; **tomorrow 8:00 PM on Badminton Court 1** always
loses the race, and a waitlist offer arrives 20 seconds after joining. Mock data lives in
localStorage; clear site data to reset it.

## AI tools used
- Claude Code: frontend build.
- Google Antigravity: testing and demo video (planned).
- OpenCode: final review (planned).

## Credits
GSAP (ScrollTrigger, SplitText), three.js, React Three Fiber, lottie-react, Framer Motion (`motion`), Lenis, TanStack Query, Zod, MSW,
Phosphor icons, Tailwind CSS, and the Bricolage Grotesque, IBM Plex Sans and IBM Plex Mono fonts
through Fontsource.

### Photos
From Unsplash, free to use under the Unsplash License. They are sample pictures, not photos of the IIT Hyderabad venues.
[Badminton 1](https://unsplash.com/photos/UR_mNYmpwco), [Badminton 2](https://unsplash.com/photos/gW8QI8AGZ74), [Tennis](https://unsplash.com/photos/lfOsU31xeBQ), [Squash](https://unsplash.com/photos/Ucz3or3qDDA), [3D printer](https://unsplash.com/photos/7_wQVYcXkL8), [Oscilloscope](https://unsplash.com/photos/Ky0B3cBJGKo), [Room](https://unsplash.com/photos/jBS44aPweh4).
