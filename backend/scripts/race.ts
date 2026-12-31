/**
 * Shows the double-booking guard on a running server: 50 bookings for one slot, all at once.
 *   npm run race -- https://your-api.onrender.com
 * Needs the seeded racer accounts. The winning booking is cancelled at the end; --keep leaves it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REQUESTS = 50;
const RACERS = 5; // Few, because the server allows 10 logins per 15 minutes from one address.

const args = process.argv.slice(2);
const target = args.find((arg) => !arg.startsWith('--')) ?? 'http://localhost:4000';
const base = `${new URL(target).origin}/api/v1`;

async function call(path: string, options: { token?: string; body?: object } = {}) {
  const res = await fetch(base + path, {
    method: options.body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token && { Authorization: `Bearer ${options.token}` }),
    },
    ...(options.body && { body: JSON.stringify(options.body) }),
  });
  const json = (await res.json()) as Record<string, unknown> & { error?: { code: string } };
  return { status: res.status, json, code: json.error?.code };
}

/** Tokens are kept in the temp folder, so that a second take of the video needs no new logins. */
async function getTokens(): Promise<string[]> {
  const cache = join(tmpdir(), `slotwise-race-${new URL(base).host.replace(/\W/g, '_')}.json`);
  try {
    const saved = JSON.parse(readFileSync(cache, 'utf8')) as string[];
    const checks = await Promise.all(saved.map((token) => call('/auth/me', { token })));
    if (saved.length === RACERS && checks.every((check) => check.status === 200)) return saved;
  } catch {
    // No cache yet.
  }
  const tokens = await Promise.all(
    Array.from({ length: RACERS }, async (_, i) => {
      const body = { email: `racer${i + 1}@campus.test`, password: 'Demo@1234' };
      const { json, code } = await call('/auth/login', { body });
      if (code) throw new Error(`Login of racer${i + 1} failed: ${code}. Did you run the seed?`);
      return json['token'] as string;
    }),
  );
  writeFileSync(cache, JSON.stringify(tokens), { mode: 0o600 });
  return tokens;
}

async function findFreeSlot() {
  const { json } = await call('/resources?type=court');
  for (const resource of json['resources'] as { id: string; name: string }[]) {
    for (let day = 2; day <= 6; day += 1) {
      const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        Date.now() + day * 86_400_000,
      );
      const availability = await call(`/resources/${resource.id}/availability?date=${date}`);
      const slots = availability.json['slots'] as { start: string; end: string; status: string }[];
      const free = slots.find((slot) => slot.status === 'free');
      if (free) return { resource, slot: { start: free.start, end: free.end } };
    }
  }
  throw new Error('No free court slot in the next days.');
}

console.log(`Waking ${base} ...`);
const health = await call('/health');
if (health.status !== 200) throw new Error(`The server is not healthy: ${health.status}`);

const tokens = await getTokens();
const { resource, slot } = await findFreeSlot();
console.log(`${REQUESTS} parallel bookings for ${resource.name}, ${slot.start}`);

const started = performance.now();
const results = await Promise.all(
  Array.from({ length: REQUESTS }, (_, i) => {
    const token = tokens[i % RACERS]!;
    const body = { resourceId: resource.id, ...slot };
    return call('/bookings', { token, body }).then((res) => ({ ...res, token }));
  }),
);
const counts = new Map<string, number>();
for (const { status, code } of results) {
  const label = `${status} ${code ?? 'CREATED'}`;
  counts.set(label, (counts.get(label) ?? 0) + 1);
}
for (const [label, count] of [...counts].sort()) console.log(`  ${label}: ${count}`);
console.log(`Done in ${Math.round(performance.now() - started)} ms.`);

const winners = results.filter((res) => res.status === 201);
if (!args.includes('--keep')) {
  for (const { json, token } of winners) {
    const { id } = json['booking'] as { id: string };
    await call(`/bookings/${id}/cancel`, { token, body: { reason: 'Race demo' } });
  }
}
console.log(
  winners.length === 1 ? 'PASS: exactly one winner.' : `FAIL: ${winners.length} winners.`,
);
process.exitCode = winners.length === 1 ? 0 : 1;
