// Fakes the browser clock and checks that "Naslednji dogodek", its countdown and the upcoming
// lists on / and /dogodki skip the events that have ended by then.
//
//   pnpm build && pnpm preview --port 4417
//   node scripts/check-next-event.mjs http://localhost:4417 [--shots shots]
import { mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4417').replace(/\/$/, '');
const shotsDir = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;

// Expected next event for each fake date (event dates in src/content/events).
const CASES = [
  { date: '2026-12-10T12:00:00+01:00', next: 'koncert-v-pisarni-december' },
  { date: '2026-12-14T12:00:00+01:00', next: 'jazz-vecer-december' },
  { date: '2026-12-20T12:00:00+01:00', next: 'kms-kreativa-sintesajzer' },
];

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const browser = await chromium.launch({ executablePath: findChromium() });
const failures = [];
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

for (const { date, next } of CASES) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.clock.install({ time: new Date(date) });
  const now = new Date(date).getTime();

  for (const route of ['/', '/dogodki']) {
    await page.goto(base + route, { waitUntil: 'load' });
    await page.clock.runFor(1500);
    const seen = await page.evaluate(() => {
      const panel = document.querySelector('[data-next-event]');
      const box = panel?.querySelector('[data-countdown]');
      const days = box?.querySelector('[data-unit="d"]')?.textContent;
      // Ends of every event the page still offers as upcoming (posters, cards, list items).
      const ends = [...document.querySelectorAll('[data-ends]')]
        .filter((el) => !el.closest('[hidden]'))
        .map((el) => el.getAttribute('data-ends'));
      return {
        id: panel?.getAttribute('data-next-id'),
        title: panel?.querySelector('[data-next-title]')?.textContent?.trim(),
        nowShown: !(box?.querySelector('.countdown-now')?.hidden ?? true),
        days,
        ends,
        panelHidden: panel?.hidden,
        nextInRest: !!document.querySelector(`[data-home-events] [data-event-id="${panel?.getAttribute('data-next-id')}"]`),
      };
    });
    const stale = seen.ends.filter((e) => Date.parse(e) <= now);
    const ok = seen.id === next && !seen.nowShown && stale.length === 0 && !seen.nextInRest;
    console.log(`${date.slice(0, 10)} ${route.padEnd(8)} next=${seen.id} "${seen.title}" days=${seen.days} zdaj=${seen.nowShown} upcoming=${seen.ends.length} stale=${stale.length} ${ok ? 'OK' : 'FAIL'}`);
    if (!ok) failures.push(`${date} ${route}`);
    if (shotsDir) {
      await page.locator('[data-next-event]').scrollIntoViewIfNeeded();
      await page.locator('[data-next-event]').screenshot({ path: `${shotsDir}/next-${date.slice(0, 10)}${route === '/' ? '-home' : '-dogodki'}.png` });
    }
  }
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`FAIL: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('All fake dates show the right next event.');
