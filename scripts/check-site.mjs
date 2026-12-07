// Visits every route in the sitemap of a running server and checks for console errors, failed
// requests and horizontal scroll at 360, 390, 768 and 1440 px. Optionally saves screenshots.
//
//   pnpm build && pnpm preview --port 4329
//   node scripts/check-site.mjs http://localhost:4329 [--shots shots] [--reduced-motion]
//
// Set CHROMIUM_PATH if Chromium is not in the Playwright cache.
import { mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4329').replace(/\/$/, '');
const shotsDir = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const reducedMotion = args.includes('--reduced-motion') ? 'reduce' : 'no-preference';
const WIDTHS = [360, 390, 768, 1440];
const SHOT_ROUTES = ['/', '/o-nas', '/dogodki', '/clanstvo'];
const SHOT_WIDTHS = [390, 1440];

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

async function routesFromSitemap() {
  const index = await (await fetch(`${base}/sitemap-index.xml`)).text();
  const routes = new Set(['/', '/404-check-missing']);
  for (const [, loc] of index.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const xml = await (await fetch(new URL(new URL(loc).pathname, base))).text();
    for (const [, url] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) routes.add(new URL(url).pathname);
  }
  return [...routes];
}

const routes = await routesFromSitemap();
const browser = await chromium.launch({ executablePath: findChromium() });
const problems = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({
    viewport: { width, height: width < 768 ? 844 : 900 },
    deviceScaleFactor: width < 768 ? 2 : 1,
    reducedMotion,
    hasTouch: width < 768,
    isMobile: width < 768,
  });
  const page = await context.newPage();
  let current = '';
  page.on('console', (msg) => {
    // The 404 check page itself logs its own 404 status.
    if (msg.type() !== 'error' || (current === '/404-check-missing' && msg.text().includes('404'))) return;
    problems.push(`${width}px ${current}: console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`${width}px ${current}: page error: ${err.message}`));
  page.on('requestfailed', (req) => problems.push(`${width}px ${current}: request failed: ${req.url()}`));

  for (const route of routes) {
    current = route;
    const res = await page.goto(base + route, { waitUntil: 'networkidle' });
    const expected = route === '/404-check-missing' ? 404 : 200;
    if (res?.status() !== expected) problems.push(`${width}px ${route}: HTTP ${res?.status()}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) problems.push(`${width}px ${route}: scrolls horizontally by ${overflow}px`);
  }
  await context.close();
}

// Screenshots use a plain 1x context: full-page capture with mobile emulation repeats content.
if (shotsDir) {
  mkdirSync(shotsDir, { recursive: true });
  for (const width of SHOT_WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion });
    const page = await context.newPage();
    for (const route of SHOT_ROUTES) {
      await page.goto(base + route, { waitUntil: 'networkidle' });
      // Scroll through once so lazy images load before the full-page shot.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForLoadState('networkidle');
      const name = route === '/' ? 'home' : route.slice(1).replace(/\//g, '-');
      // Chrome repeats content past 16384 px in one capture, so tall pages are saved in parts.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      const PART = 9000;
      if (height <= PART) {
        await page.screenshot({ path: `${shotsDir}/${name}-${width}.jpg`, fullPage: true, type: 'jpeg', quality: 72 });
      } else {
        for (let y = 0, i = 1; y < height; y += PART, i++) {
          const clip = { x: 0, y, width, height: Math.min(PART, height - y) };
          await page.screenshot({ path: `${shotsDir}/${name}-${width}-${i}.jpg`, fullPage: true, clip, type: 'jpeg', quality: 72 });
        }
      }
    }
    await context.close();
  }
}
await browser.close();

console.log(`Checked ${routes.length} routes at ${WIDTHS.join(', ')} px (reduced motion: ${reducedMotion}).`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('No problems found.');
