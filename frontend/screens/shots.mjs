// Usage: node screens/shots.mjs before|after   (needs the mock build on port 4173)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const out = `screens/${process.argv[2]}`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
await Promise.all([390, 1440].map(async (width) => {
  const signIn = async (who) => {
    const context = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390,
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => console.log('ERROR', e.message));
    page.shot = (name) => page.screenshot({ path: `${out}/${name}-${width}.jpg`, type: 'jpeg', quality: 70 });
    await page.goto('http://localhost:4173/login');
    await page.waitForTimeout(1500);
    if (who === 'Student') await page.shot('sign-in');
    await page.getByRole('button', { name: who, exact: true }).click();
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(/\/app$/);
    await page.waitForTimeout(1200);
    return page;
  };
  const p = await signIn('Student');
  await p.shot('browse');
  await p.goto('http://localhost:4173/r/r1');
  await p.getByRole('group', { name: 'Day' }).getByRole('button').nth(1).click();
  await p.waitForTimeout(900);
  await p.shot('slot-grid');
  await p.getByRole('button', { name: '6:00 PM Free' }).click();
  await p.waitForTimeout(700);
  await p.shot('booking-sheet');
  await p.getByRole('button', { name: 'Book 6:00 PM' }).click();
  await p.waitForTimeout(1800);
  await p.shot('booked');
  await p.goto('http://localhost:4173/me');
  await p.waitForTimeout(900);
  await p.shot('my-bookings');
  await p.getByRole('button', { name: 'Check in', exact: true }).click();
  await p.waitForTimeout(700);
  await p.shot('check-in');
  const s = await signIn('Admin');
  for (const route of ['staff', 'admin']) {
    await s.goto(`http://localhost:4173/${route}`);
    await s.waitForTimeout(1000);
    await s.shot(route);
  }
  await s.goto('http://localhost:4173/');
  await s.waitForTimeout(3500);
  await s.shot('landing');
  if (process.argv[2] === 'after') {
    const height = await s.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0, n = 1; y < height; y += 300) {
      await s.mouse.wheel(0, 300);
      await s.waitForTimeout(160);
      if (y % 1500 === 1200) { await s.waitForTimeout(500); await s.shot(`landing-scroll-${String(n++).padStart(2, '0')}`); }
    }
  }
}));
await browser.close();
