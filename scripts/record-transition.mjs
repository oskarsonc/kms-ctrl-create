// Records and measures the page transition on a running server.
//
//   pnpm build && pnpm preview --port 4331
//   node scripts/record-transition.mjs http://localhost:4331 [--shots shots] [--slow4g] [--reduced-motion]
//
// For each navigation it prints the total transition time (performance measure `rt:total`), the
// longest frame and the number of frames over 33 ms during the transition, scrollY after it, and
// whether anything of the overlay is still hit by the pointer. With --shots it records the
// navigation with a CDP screencast and saves picked frames and a contact sheet. Frame timings
// come from a second run without the screencast, which costs frames of its own.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4331').replace(/\/$/, '');
const shotsDir = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const slow4g = args.includes('--slow4g');
const reducedMotion = args.includes('--reduced-motion') ? 'reduce' : 'no-preference';
// For a build without the end event (the old wipe): wait this many ms instead.
const fixedWait = args.includes('--fixed') ? Number(args[args.indexOf('--fixed') + 1]) : 0;

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const firstEvent = 'main a[href^="/dogodki/"]:not([href$=".ics"])';
const SCENARIOS = [
  { name: 'home-dogodki', width: 1440, from: '/', link: 'header a[href="/dogodki"]' },
  { name: 'dogodki-event', width: 1440, from: '/dogodki', link: firstEvent },
  { name: 'onas-kje-smo', width: 1440, from: '/o-nas', link: 'header a[href="/kje-smo"]', back: true },
  { name: 'phone-home-dogodki', width: 390, from: '/', link: 'a[href="/dogodki"]:visible', back: true },
];

const browser = await chromium.launch({ executablePath: findChromium() });
const results = [];

for (const sc of SCENARIOS) {
  for (const record of shotsDir ? [false, true] : [false]) {
    const phone = sc.width < 768;
    const context = await browser.newContext({
      viewport: { width: sc.width, height: phone ? 844 : 900 },
      deviceScaleFactor: phone ? 2 : 1,
      isMobile: phone,
      hasTouch: phone,
      reducedMotion,
    });
    // Skip the first-visit loader; it is not part of the transition.
    await context.addInitScript(() => sessionStorage.setItem('kms-loader', '1'));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const cdp = await context.newCDPSession(page);
    await page.goto(base + sc.from, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    if (slow4g) {
      // Chrome DevTools "Slow 4G" preset.
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 562.5,
        downloadThroughput: (1.4 * 1024 * 1024) / 8,
        uploadThroughput: (675 * 1024) / 8,
      });
    }

    const frames = [];
    if (record) {
      cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
        frames.push({ t: metadata.timestamp * 1000, data });
        cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
      await page.waitForTimeout(150);
    }

    const steps = [{ label: `${sc.from} → ${sc.name}`, go: () => page.locator(sc.link).first().click() }];
    if (sc.back) steps.push({ label: `back (${sc.name})`, go: () => page.goBack() });

    for (const step of steps) {
      await page.evaluate(() => {
        performance.clearMarks();
        performance.clearMeasures();
        window.__rt = { frames: [], done: false };
        document.addEventListener('kms:transition-end', () => (window.__rt.done = true), { once: true });
        const loop = (t) => {
          window.__rt.frames.push(t);
          if (!window.__rt.stop) requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      const wallStart = Date.now();
      await step.go();
      if (fixedWait) await page.waitForTimeout(fixedWait);
      else await page.waitForFunction(() => window.__rt?.done, null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => {
        window.__rt.stop = true;
        const mark = (n) => performance.getEntriesByName(n).at(-1)?.startTime;
        const start = mark('rt:start');
        const end = mark('rt:end');
        const f = window.__rt.frames.filter((t) => start != null && end != null && t >= start && t <= end + 20);
        const deltas = f.slice(1).map((t, i) => t - f[i]);
        const overlay = document.getElementById('route-transition');
        const w = innerWidth;
        const h = innerHeight;
        const points = [[w / 2, h / 2], [10, 10], [w - 10, h - 10], [w / 4, (3 * h) / 4], [(3 * w) / 4, h / 4]];
        const blocked = points.filter(([x, y]) => overlay?.contains(document.elementFromPoint(x, y))).length;
        return {
          url: location.pathname,
          total: end != null && start != null ? Math.round(end - start) : null,
          covered: mark('rt:covered') != null ? Math.round(mark('rt:covered') - start) : null,
          revealStart: mark('rt:reveal') != null ? Math.round(mark('rt:reveal') - start) : null,
          frames: deltas.length,
          maxFrame: deltas.length ? Math.round(Math.max(...deltas) * 10) / 10 : null,
          over33: deltas.filter((d) => d > 33.4).length,
          // Frames over 20 ms as [ms after rt:start where the frame ended, frame length].
          long: deltas.map((d, i) => [Math.round(f[i + 1] - start), Math.round(d)]).filter(([, d]) => d > 20),
          scrollY: scrollY,
          phase: overlay?.dataset.phase,
          visibility: overlay ? getComputedStyle(overlay).visibility : null,
          pointerEvents: overlay ? getComputedStyle(overlay).pointerEvents : null,
          blocked,
          stamp: overlay?.querySelector('[data-stamp-text]')?.textContent || (overlay?.querySelector('.is-logo') ? 'logo' : ''),
          focus: document.activeElement?.tagName,
        };
      });
      const result = { scenario: step.label, width: sc.width, slow4g, record, wall: Date.now() - wallStart, ...m, errors: [...errors] };
      if (!record) results.push(result);
      console.log(JSON.stringify(result));

      if (record) {
        await saveFrames(frames.splice(0), step.label, sc, wallStart, wallStart + result.wall - 230);
      }
    }
    if (record) await cdp.send('Page.stopScreencast');
    await context.close();
  }
}
await browser.close();
if (shotsDir) writeFileSync(`${shotsDir}/measurements${slow4g ? '-slow4g' : ''}${reducedMotion === 'reduce' ? '-reduced' : ''}.json`, JSON.stringify(results, null, 2));

async function saveFrames(frames, label, sc, wallStart, wallEnd) {
  if (!frames.length) return;
  mkdirSync(shotsDir, { recursive: true });
  const name = `${sc.name}${label.startsWith('back') ? '-back' : ''}${slow4g ? '-slow4g' : ''}`;
  const t0 = frames.find((f) => f.t >= wallStart - 30)?.t ?? frames[0].t;
  const inRange = frames.filter((f) => f.t >= t0 && f.t <= wallEnd);
  const span = inRange.at(-1).t - t0;
  const picks = [];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const target = t0 + (span * i) / (count - 1);
    const f = inRange.reduce((best, f) => (Math.abs(f.t - target) < Math.abs(best.t - target) ? f : best));
    if (!picks.includes(f)) picks.push(f);
  }
  const tileW = sc.width < 768 ? 220 : 480;
  const tiles = [];
  for (const f of picks) {
    const ms = Math.round(f.t - t0);
    const img = sharp(Buffer.from(f.data, 'base64')).resize({ width: tileW });
    const buf = await img.jpeg({ quality: 72 }).toBuffer();
    const meta = await sharp(buf).metadata();
    const tag = Buffer.from(
      `<svg width="${meta.width}" height="${meta.height}"><rect x="0" y="0" width="86" height="26" fill="#ffd400"/><text x="6" y="19" font-family="Menlo" font-size="15" fill="#000">${ms} ms</text></svg>`,
    );
    tiles.push({ buf: await sharp(buf).composite([{ input: tag }]).jpeg({ quality: 72 }).toBuffer(), w: meta.width, h: meta.height });
  }
  const cols = 5;
  const gap = 6;
  const rows = Math.ceil(tiles.length / cols);
  const { w, h } = tiles[0];
  await sharp({ create: { width: cols * (w + gap) + gap, height: rows * (h + gap) + gap, channels: 3, background: '#222' } })
    .composite(tiles.map((t, i) => ({ input: t.buf, left: gap + (i % cols) * (w + gap), top: gap + Math.floor(i / cols) * (h + gap) })))
    .jpeg({ quality: 78 })
    .toFile(`${shotsDir}/${name}-sheet.jpg`);
  console.log(`saved ${shotsDir}/${name}-sheet.jpg (${picks.length} of ${frames.length} frames over ${Math.round(span)} ms)`);
}
