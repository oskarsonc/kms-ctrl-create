// Measures and checks the Maribor map (DioramaScene) on a running preview build.
//
//   pnpm build && pnpm preview --port 4329
//   node src/components/three/measure-map.mjs http://localhost:4329 [--shots shots]
//
// Prints the data and chunk sizes, island start to first frame, frame timings for 5 s of drag and
// zoom (1440 px and 390 px, normal and with the CPU slowed 4x), and checks the controls, labels,
// the Pisarna card (pointer and keyboard), touch scrolling, gating and page-swap cleanup.
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4329').replace(/\/$/, '');
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const executablePath =
  process.env.CHROMIUM_PATH ??
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) problems.push(what);
};
const MAP = '#kje-smo-3d';

console.log('# Sizes (gzip -9)');
const dir = fileURLToPath(new URL('../../../dist/client/_astro/', import.meta.url));
for (const f of readdirSync(dir).filter((f) => /^(DioramaCanvas|SceneIsland|maribor)/.test(f))) {
  const buf = readFileSync(dir + f);
  console.log(`${(gzipSync(buf, { level: 9 }).length / 1024).toFixed(1).padStart(7)} kB gz ${(buf.length / 1024).toFixed(1).padStart(8)} kB raw  ${f}`);
}
for (const f of ['diorama.webp', 'diorama@2x.webp']) {
  const p = fileURLToPath(new URL(`../../../public/three/${f}`, import.meta.url));
  console.log(`${(statSync(p).size / 1024).toFixed(1).padStart(7)} kB still        ${f}`);
}

const browser = await chromium.launch({ executablePath, args: ['--ignore-gpu-blocklist'] });

async function open(width, opts = {}) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 900 },
    deviceScaleFactor: mobile ? 3 : 1,
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: opts.reducedMotion ?? 'no-preference',
  });
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  return { context, page, errors, requests };
}

async function frameTimings(page, drive) {
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      if (!window.__stopFrames) requestAnimationFrame(tick);
    };
    window.__stopFrames = false;
    requestAnimationFrame(tick);
  });
  await drive();
  const frames = await page.evaluate(() => {
    window.__stopFrames = true;
    return window.__frames.slice(2);
  });
  const sorted = [...frames].sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  return {
    frames: frames.length,
    fps: Math.round((frames.length / frames.reduce((a, b) => a + b, 0)) * 1000),
    p50: +pct(0.5).toFixed(1),
    p95: +pct(0.95).toFixed(1),
    max: +sorted.at(-1).toFixed(1),
    over33: frames.filter((f) => f > 33.4).length,
  };
}

/** Where a landmark label's anchor sits, in page px. */
const labelAt = (page, id) =>
  page.locator(`${MAP} [data-landmark="${id}"]`).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top };
  });

/** 5 s of mouse input: drags to turn and tilt, with wheel zoom in and out between them. */
async function mouseDrive(page, ms) {
  const b = await page.locator(MAP).boundingBox();
  const start = Date.now();
  let i = 0;
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.6);
  while (Date.now() - start < ms) {
    await page.mouse.down();
    for (let k = 0; k < 24; k++) {
      const t = i++ / 12;
      await page.mouse.move(b.x + b.width * (0.5 + 0.3 * Math.sin(t)), b.y + b.height * (0.6 + 0.08 * Math.sin(t * 1.7)), { steps: 2 });
    }
    await page.mouse.up();
    for (let k = 0; k < 6; k++) await page.mouse.wheel(0, i % 48 < 24 ? -100 : 100);
  }
}

/** 5 s of one-finger sideways swipes on a phone. */
async function touchDrive(page, cdp, ms) {
  const b = await page.locator(MAP).boundingBox();
  const y = Math.min(b.y + b.height * 0.55, 700);
  const start = Date.now();
  let dir = 1;
  while (Date.now() - start < ms) {
    const x0 = b.x + b.width * (dir > 0 ? 0.2 : 0.8);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
    for (let i = 1; i <= 20; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dir * b.width * 0.6 * (i / 20), y }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    dir = -dir;
  }
}

async function goToMap(page, route = '/') {
  await page.goto(`${base}${route}`);
  const sel = route === '/' ? MAP : '#kontakt-3d';
  await page.locator(sel).scrollIntoViewIfNeeded();
  await page.waitForSelector(`${sel}[data-live]`, { timeout: 30000 });
}

console.log('\n# 1440 px');
{
  const { context, page, errors, requests } = await open(1440);
  await goToMap(page);
  const t = await page.evaluate(() => {
    const [s] = performance.getEntriesByName('diorama-island-start');
    const [f] = performance.getEntriesByName('diorama-first-frame');
    const bin = performance.getEntriesByType('resource').find((r) => r.name.includes('maribor'));
    return { first: f.startTime - s.startTime, bin: bin && { kB: +(bin.encodedBodySize / 1024).toFixed(1), ms: Math.round(bin.duration) } };
  });
  console.log(`island start to first frame: ${t.first.toFixed(0)} ms; map data`, t.bin);
  await page.waitForTimeout(1200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `no horizontal scroll at 1440 (${overflow})`);
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-1440.png` });

  // The wheel only zooms after a click in the map (or with Ctrl); otherwise it scrolls the page.
  const b = await page.locator(MAP).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const y0 = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(400);
  check((await page.evaluate(() => scrollY)) > y0, 'the wheel over the map scrolls the page until the map is clicked');
  await page.locator(MAP).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);

  // Hover over the cathedral: its label lights up.
  const st = await labelAt(page, 'stolnica');
  await page.mouse.move(st.x, st.y + 8);
  await page.waitForTimeout(300);
  const hovered = await page.locator(`${MAP} [data-landmark="stolnica"]`).evaluate((el) => el.hasAttribute('data-active'));
  check(hovered, 'hovering the cathedral lights up its label');
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-label-1440.png` });
  await page.mouse.move(b.x + 5, b.y + 5);
  await page.waitForTimeout(300);

  // The Pisarna: a click on the 3D pin opens the card; Escape closes it; the keyboard opens it too.
  const pin = page.locator(`${MAP} .scene-pin`);
  const lb = await pin.locator('summary').boundingBox();
  await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height + 8);
  await page.waitForTimeout(250);
  check(await pin.evaluate((d) => d.open), 'a click on the 3D pin opens the address card');
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-card-1440.png` });
  await page.keyboard.press('Escape');
  check(!(await pin.evaluate((d) => d.open)), 'Escape closes the card');

  // Drag turns the view, the wheel (after a click) zooms.
  const a0 = await labelAt(page, 'sodni');
  await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 15; i++) await page.mouse.move(b.x + b.width * (0.7 - i * 0.025), b.y + b.height * 0.6, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const a1 = await labelAt(page, 'sodni');
  check(Math.hypot(a1.x - a0.x, a1.y - a0.y) > 40, `a drag turns the map (Sodni stolp label moved ${Math.round(Math.hypot(a1.x - a0.x, a1.y - a0.y))} px)`);
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-rotated-1440.png` });
  const spread = async () => {
    const [p, q] = [await labelAt(page, 'sodni'), await labelAt(page, 'narodni')];
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  const s0 = await spread();
  const sy = await page.evaluate(() => scrollY);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
  await page.waitForTimeout(900);
  const s1 = await spread();
  check(s1 > s0 * 1.15 && (await page.evaluate(() => scrollY)) === sy, `after a click the wheel zooms in and does not scroll (${s0.toFixed(0)} -> ${s1.toFixed(0)} px)`);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 120);
  await page.waitForTimeout(900);

  console.log('5 s drag and zoom:', await frameTimings(page, () => mouseDrive(page, 5000)));
  await page.mouse.move(b.x + 5, b.y + 5);
  await page.waitForTimeout(600);

  // The keyboard opens the card too.
  await pin.locator('summary').focus();
  await page.keyboard.press('Enter');
  const kb = await pin.evaluate((d) => d.open && getComputedStyle(d.querySelector('.scene-card')).display !== 'none');
  check(kb, 'Enter on the focused "Pisarna" label opens the card');
  await page.keyboard.press('Tab');
  const focusInCard = await page.evaluate(() => document.activeElement?.closest('.scene-card') !== null);
  check(focusInCard, 'Tab moves into the card (Google Maps link)');
  await page.keyboard.press('Escape');
  const back = await page.evaluate(() => document.activeElement?.matches('.scene-pin > summary'));
  check(!(await pin.evaluate((d) => d.open)) && back, 'Escape closes the card and returns focus to the label');
  const href = await pin.locator('.scene-card a').getAttribute('href');
  check(href.startsWith('https://www.google.com/maps/'), `card links to Google Maps (${href})`);
  const osm = await page.locator(`${MAP} .scene-attrib`).getAttribute('href');
  check(osm === 'https://www.openstreetmap.org/copyright', 'OpenStreetMap attribution links to the copyright page');

  // ClientRouter swap: the old WebGL contexts must be released.
  await page.evaluate(() => {
    window.__oldGl = [...document.querySelectorAll('[data-scene] canvas')].map((c) => c.getContext('webgl2'));
  });
  await page.locator('a[href="/kje-smo"]').first().click();
  await page.waitForURL('**/kje-smo');
  await page.waitForSelector('#kontakt-3d[data-live]', { timeout: 30000 });
  const swap = await page.evaluate(() => ({ lost: window.__oldGl.map((g) => g.isContextLost()), canvases: document.querySelectorAll('canvas').length }));
  check(swap.lost.length > 0 && swap.lost.every(Boolean), `page swap releases the old WebGL contexts (${JSON.stringify(swap.lost)})`);
  check(swap.canvases === 1, `/kje-smo has one live canvas after the swap (${swap.canvases})`);
  await page.waitForTimeout(1200);
  if (shots) await page.locator('#kontakt-3d').screenshot({ path: `${shots}/kontakt-1440.png` });
  check(errors.length === 0, `no console errors at 1440 (${errors.join(' | ')})`);
  check(requests.some((u) => /maribor.*\.bin/.test(u)), 'the map data loads with the scene');
  await context.close();
}

console.log('\n# 1440 px, CPU slowed 4x (the GPU is not slowed)');
{
  const { context, page } = await open(1440);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(`${base}/`);
  await page.waitForTimeout(1500);
  await page.locator(MAP).scrollIntoViewIfNeeded();
  await page.waitForSelector(`${MAP}[data-live]`, { timeout: 60000 });
  const first = await page.evaluate(() => performance.getEntriesByName('diorama-first-frame')[0].startTime - performance.getEntriesByName('diorama-island-start')[0].startTime);
  console.log(`island start to first frame (4x): ${first.toFixed(0)} ms`);
  await page.waitForTimeout(800);
  console.log('5 s drag and zoom:', await frameTimings(page, () => mouseDrive(page, 5000)));
  await context.close();
}

for (const slow of [1, 4]) {
  console.log(`\n# Phone, 390 px${slow > 1 ? ', CPU slowed 4x' : ''}`);
  const { context, page, errors } = await open(390);
  const cdp = await context.newCDPSession(page);
  if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await goToMap(page);
  await page.waitForTimeout(1500);
  if (slow > 1) {
    console.log('5 s sideways swipes:', await frameTimings(page, () => touchDrive(page, cdp, 5000)));
    await context.close();
    continue;
  }
  const dpr = await page.evaluate((s) => {
    const c = document.querySelector(`${s} canvas`);
    return c.width / c.clientWidth;
  }, MAP);
  check(dpr <= 1.75 + 0.01, `canvas DPR is capped at 1.75 on a 3x phone (${dpr.toFixed(2)})`);
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-390.png` });

  // Tap on a landmark shows its name.
  const st = await labelAt(page, 'stolnica');
  await page.touchscreen.tap(st.x, st.y + 6);
  await page.waitForTimeout(300);
  const tapped = await page.locator(`${MAP} [data-landmark="stolnica"]`).evaluate((el) => el.hasAttribute('data-active') && getComputedStyle(el.querySelector('.scene-label-name')).opacity > 0.5);
  check(tapped, 'a tap on the cathedral shows its name');
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-label-390.png` });

  await page.waitForTimeout(2600);

  const swipe = async (pts0, pts1, steps = 12) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts0 });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: pts0.map((p, k) => ({ x: p.x + ((pts1[k].x - p.x) * i) / steps, y: p.y + ((pts1[k].y - p.y) * i) / steps })),
      });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
  };
  const box = await page.locator(MAP).boundingBox();
  const cx = box.x + box.width / 2;
  const cy = Math.min(box.y + box.height * 0.6, 700);
  const y0 = await page.evaluate(() => scrollY);
  await swipe([{ x: cx, y: cy }], [{ x: cx, y: cy - 220 }]);
  const y1 = await page.evaluate(() => scrollY);
  check(y1 - y0 > 100, `a one-finger vertical swipe on the map scrolls the page (${y0} -> ${y1})`);
  await page.locator(MAP).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const b2 = await page.locator(MAP).boundingBox();
  const cy2 = Math.min(b2.y + b2.height * 0.6, 760);
  const ys = await page.evaluate(() => scrollY);
  const l0 = await labelAt(page, 'sodni');
  await swipe([{ x: b2.x + 40, y: cy2 }], [{ x: b2.x + b2.width - 40, y: cy2 }]);
  await page.waitForTimeout(500);
  const l1 = await labelAt(page, 'sodni');
  check(Math.abs(l1.x - l0.x) > 20 && Math.abs((await page.evaluate(() => scrollY)) - ys) < 5, `a sideways swipe turns the map and does not scroll (label moved ${Math.round(l1.x - l0.x)} px)`);
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-rotated-390.png` });
  const mid = { x: b2.x + b2.width / 2, y: cy2 };
  await swipe(
    [{ x: mid.x - 30, y: mid.y - 10 }, { x: mid.x + 30, y: mid.y + 10 }],
    [{ x: mid.x - 30, y: mid.y - 160 }, { x: mid.x + 30, y: mid.y - 140 }],
  );
  check(Math.abs((await page.evaluate(() => scrollY)) - ys) < 5, 'a two-finger vertical drag does not scroll the page');

  await page.locator(`${MAP} .scene-pin summary`).tap();
  await page.waitForTimeout(250);
  const card = await page.locator(`${MAP} .scene-card`).boundingBox();
  const frame = await page.locator(MAP).boundingBox();
  check(
    card.x >= frame.x && card.x + card.width <= frame.x + frame.width + 0.5 && card.y + card.height <= frame.y + frame.height + 0.5,
    'the address card stays inside the frame at 390 px',
  );
  if (shots) await page.locator(MAP).screenshot({ path: `${shots}/map-card-390.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `no horizontal scroll at 390 (${overflow})`);
  await page.goto(`${base}/kje-smo`);
  await page.locator('#kontakt-3d').scrollIntoViewIfNeeded();
  await page.waitForSelector('#kontakt-3d[data-live]', { timeout: 30000 });
  await page.waitForTimeout(1200);
  if (shots) await page.locator('#kontakt-3d').screenshot({ path: `${shots}/kontakt-390.png` });
  check((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'no horizontal scroll on /kje-smo at 390');
  check(errors.length === 0, `no console errors at 390 (${errors.join(' | ')})`);
  await context.close();
}

console.log('\n# Reduced motion: the still and its labels, no 3D chunk');
for (const width of [1440, 390]) {
  for (const route of ['/', '/kje-smo']) {
    const { context, page, requests, errors } = await open(width, { reducedMotion: 'reduce' });
    await page.goto(`${base}${route}`);
    const sel = route === '/' ? MAP : '#kontakt-3d';
    await page.locator(sel).scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const state = await page.evaluate((s) => {
      const f = document.querySelector(s);
      const img = f.querySelector('.scene-still');
      return {
        live: f.hasAttribute('data-live'),
        still: img.complete && img.naturalWidth > 0,
        labels: f.querySelectorAll('.scene-label').length,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    }, sel);
    const chunks = requests.filter((u) => /DioramaCanvas|maribor.*\.bin/.test(u));
    check(!state.live && state.still && state.labels === 10 && chunks.length === 0 && state.overflow <= 0, `${route} at ${width}: still with ${state.labels} labels, 3D fetched: ${chunks.length}, overflow ${state.overflow}`);
    await page.locator(`${sel} .scene-pin summary`).click();
    check(await page.locator(`${sel} .scene-pin`).evaluate((d) => d.open), `${route} at ${width}: the card opens without the 3D scene`);
    await page.keyboard.press('Escape');
    check(errors.length === 0, `${route} at ${width}: no console errors`);
    if (shots && route === '/') await page.locator(sel).screenshot({ path: `${shots}/map-still-reduced-${width}.png` });
    await context.close();
  }
}

await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nall checks passed');
process.exit(problems.length ? 1 : 0);
