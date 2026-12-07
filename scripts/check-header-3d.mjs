// Screenshots and timings for the live 3D header logo, the scroll-away header and the header CTA.
//
//   pnpm build && pnpm preview --port 4393
//   node scripts/check-header-3d.mjs http://localhost:4393 [--shots shots]
import { mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4393').replace(/\/$/, '');
const dir = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : 'shots';
mkdirSync(dir, { recursive: true });

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const d = readdirSync(cache).filter((x) => x.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${d}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const browser = await chromium.launch({ executablePath: findChromium(), args: ['--use-angle=metal', '--enable-gpu'] });
const report = {};
const errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(width, { path = '/', reducedMotion = 'no-preference', rootPx = 16 } = {}) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 900 },
    deviceScaleFactor: 2,
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion,
  });
  // Skip the home loader: this script checks the header, not the loader.
  await context.addInitScript(() => sessionStorage.setItem('kms-loader', '1'));
  const page = await context.newPage();
  // The browser's default font size, as a reader sets it in the settings; 20 px is a common choice.
  if (rootPx !== 16) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: rootPx } });
  }
  page.on('console', (m) => m.type() === 'error' && errors.push(`${width}px: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${width}px: ${e.message}`));
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`${base}${path}`, { waitUntil: 'load' });
  // Touch devices start the 3D logo on the first input (Header.astro); a key press scrolls nothing.
  if (mobile) await page.keyboard.press('Shift');
  return { context, page, requests };
}

const frames = (page) => page.evaluate(() => window.kmsHeader3d?.frames ?? -1);
const shownTokens = (page) => page.evaluate(() => window.kmsHeader3d?.shownTokens ?? -1);
/** Waits until the frame counter holds still for `quietMs`. */
async function untilIdle(page, maxMs = 10000, quietMs = 800) {
  let prev = await frames(page);
  let quiet = 0;
  for (let t = 0; t < maxMs && quiet < quietMs; t += 200) {
    await wait(200);
    const now = await frames(page);
    quiet = now === prev ? quiet + 200 : 0;
    prev = now;
  }
  return prev;
}
/** Frames drawn in 5 s with no input, sampled every 250 ms. */
async function idleWindow(page) {
  const start = await frames(page);
  const t0 = Date.now();
  const steps = [];
  let last = start;
  while (Date.now() - t0 < 5000) {
    await wait(250);
    const f = await frames(page);
    if (f !== last) steps.push(`${((Date.now() - t0) / 1000).toFixed(2)}s:${f - start}`);
    last = f;
  }
  return { frames: last - start, changes: steps };
}
const shot = (page, name, clip) => page.screenshot({ path: `${dir}/${name}.png`, clip });

// ---------- 1440 px ----------
{
  const W = 1440;
  const { context, page } = await open(W);
  await page.waitForSelector('#header-3d[data-live]', { timeout: 15000 });
  report.firstFrame1440 = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const mark = performance.getEntriesByName('header-3d-first-frame')[0];
    return { sinceNavigationMs: Math.round(mark.startTime), mountToFirstFrameMs: Math.round(window.kmsHeader3d.firstFrameMs), loadEventMs: Math.round(nav.loadEventEnd) };
  });
  report.dpr1440 = await page.evaluate(() => ({ canvas: [window.kmsHeader3d.canvas.width, window.kmsHeader3d.canvas.height], css: [window.kmsHeader3d.canvas.clientWidth, window.kmsHeader3d.canvas.clientHeight] }));
  await page.mouse.move(700, 700);
  await untilIdle(page);
  const strip = { x: 0, y: 0, width: W, height: 160 };
  report.tokensAtRest1440 = await shownTokens(page);
  await shot(page, 'header-1440-rest', strip);
  await shot(page, 'hero-1440');

  // Idle: no input for 5 s, the loop must not draw.
  await untilIdle(page);
  report.idle5s1440 = await idleWindow(page);

  // 5 s of pointer movement along the header row: rAF intervals and scene frames.
  await page.evaluate(() => {
    window.__iv = [];
    let last = performance.now();
    const loop = (t) => {
      window.__iv.push(t - last);
      last = t;
      if (window.__iv.length < 2000) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const f0 = await frames(page);
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 5000) {
    const x = 160 + ((Math.sin(i / 40) + 1) / 2) * (W - 320);
    const y = 32 + Math.sin(i / 7) * 24;
    await page.mouse.move(x, y);
    i++;
    await wait(8);
  }
  const f1 = await frames(page);
  report.pointer5s1440 = await page.evaluate(() => {
    const iv = window.__iv.slice(5);
    const sorted = [...iv].sort((x, y) => x - y);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))].toFixed(1);
    return { rafFrames: iv.length, meanMs: (iv.reduce((s, v) => s + v, 0) / iv.length).toFixed(2), p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), max: sorted.at(-1).toFixed(1), over20ms: iv.filter((v) => v > 20).length };
  });
  report.pointer5s1440.sceneFrames = f1 - f0;

  // Hover burst on the logo: the tokens fly out, return and hide.
  await page.mouse.move(700, 700);
  await untilIdle(page);
  const logo = await page.locator('.header-logo').boundingBox();
  await page.mouse.move(logo.x + logo.width / 2, logo.y + logo.height / 2);
  await wait(320);
  report.burst1440 = { tokensMidBurst: await shownTokens(page) };
  await shot(page, 'header-1440-burst', strip);
  await page.mouse.move(700, 700);
  const tBurst = Date.now();
  await untilIdle(page);
  report.burst1440.tokensAfter = await shownTokens(page);
  report.burst1440.settledMs = Date.now() - tBurst;
  await shot(page, 'header-1440-after-burst', strip);

  // Over a dark section: scroll down to the events (the header hides), then up a little (it returns).
  await page.evaluate(() => {
    const el = document.getElementById('dogodki');
    window.scrollTo(0, el.getBoundingClientRect().top + scrollY + 300);
  });
  await page.mouse.wheel(0, 300);
  await wait(900);
  report.hiddenAfterScrollDown1440 = await page.evaluate(() => document.getElementById('site-header').hasAttribute('data-hidden'));
  await shot(page, 'header-1440-scrolled-down-hidden', strip);
  await page.mouse.wheel(0, -160);
  await wait(900);
  report.shownAfterScrollUp1440 = await page.evaluate(() => !document.getElementById('site-header').hasAttribute('data-hidden'));
  report.inkEdge1440 = await page.evaluate(() => document.getElementById('header-3d').hasAttribute('data-ink'));
  await untilIdle(page);
  await shot(page, 'header-1440-over-dark', strip);

  // ClientRouter navigation: same canvas and WebGL context on the next page.
  await page.evaluate(() => {
    window.__gl = window.kmsHeader3d.gl;
    window.__canvas = window.kmsHeader3d.canvas;
    window.__contexts = 0;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...a) {
      if (String(a[0]).startsWith('webgl')) window.__contexts++;
      return orig.apply(this, a);
    };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(300);
  await page.click('.header-nav a[href="/o-nas"]');
  await page.waitForURL('**/o-nas');
  await page.waitForFunction(() => document.querySelector('.header-logo[aria-label]') && document.title.includes('O nas'));
  await wait(1200);
  report.navigation1440 = await page.evaluate(() => ({
    sameContext: window.kmsHeader3d.gl === window.__gl,
    sameCanvas: document.querySelector('.header-3d-canvas') === window.__canvas,
    newContexts: window.__contexts,
    contextLost: window.kmsHeader3d.gl.isContextLost(),
    logoAttr: document.documentElement.getAttribute('data-header-logo'),
    live: document.getElementById('header-3d').hasAttribute('data-live'),
  }));
  await page.mouse.move(700, 700);
  await untilIdle(page);
  await shot(page, 'subpage-1440-after-navigation', strip);
  await shot(page, 'subpage-1440-after-navigation-full');
  await context.close();
}

// ---------- 390 px ----------
{
  const W = 390;
  const { context, page } = await open(W);
  await page.waitForSelector('#header-3d[data-live]', { timeout: 15000 });
  report.firstFrame390 = await page.evaluate(() => Math.round(performance.getEntriesByName('header-3d-first-frame')[0].startTime));
  await untilIdle(page);
  const strip = { x: 0, y: 0, width: W, height: 160 };
  report.tokensAtRest390 = await shownTokens(page);
  await shot(page, 'header-390-rest', strip);
  await shot(page, 'hero-390');
  await untilIdle(page);
  report.idle5s390 = await idleWindow(page);
  // A touch on the logo bursts (the tap would then follow the link; dispatch only the pointerdown).
  await page.evaluate(() => {
    const l = document.querySelector('.header-logo');
    const r = l.getBoundingClientRect();
    l.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + 20, clientY: r.top + 20, pointerId: 3 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 3 }));
  });
  await wait(320);
  report.burst390 = { tokensMidBurst: await shownTokens(page) };
  await shot(page, 'header-390-burst', strip);
  await untilIdle(page);
  report.burst390.tokensAfter = await shownTokens(page);
  await page.evaluate(() => (window.__gl = window.kmsHeader3d.gl));
  await page.click('#tab-bar a[href="/clanstvo"]');
  await page.waitForURL('**/clanstvo');
  await wait(1200);
  report.navigation390 = await page.evaluate(() => ({ sameContext: window.kmsHeader3d.gl === window.__gl }));
  await untilIdle(page);
  await shot(page, 'subpage-390-after-navigation', strip);
  // Scroll down a bit, then up: the header returns with the logo on its white tab.
  await page.evaluate(() => window.scrollTo(0, 900));
  await wait(400);
  await page.evaluate(() => window.scrollTo(0, 1100));
  await wait(700);
  report.hidden390 = await page.evaluate(() => document.getElementById('site-header').hasAttribute('data-hidden'));
  await shot(page, 'scroll-390-down');
  await page.evaluate(() => window.scrollTo(0, 980));
  await wait(700);
  await untilIdle(page);
  await shot(page, 'scroll-390-up');
  await context.close();
}

// ---------- A subpage opened directly: live logo, scroll away and back ----------
for (const W of [390, 1440]) {
  const { context, page } = await open(W, { path: '/clanstvo' });
  const live = await page.waitForSelector('#header-3d[data-live]', { timeout: 15000 }).then(() => true, () => false);
  report[`default${W}`] = await page.evaluate((live) => ({ logoAttr: document.documentElement.getAttribute('data-header-logo'), live }), live);
  await shot(page, `default-${W}-top`);
  if (W > 1000) {
    await page.mouse.move(W / 2, 500);
    await page.mouse.wheel(0, 700);
    await wait(1200);
  } else {
    await page.evaluate(() => window.scrollTo(0, 500));
    await wait(200);
    await page.evaluate(() => window.scrollTo(0, 700));
    await wait(700);
  }
  report[`default${W}`].hiddenOnDown = await page.evaluate(() => document.getElementById('site-header').hasAttribute('data-hidden'));
  await shot(page, `default-${W}-scrolled-down`);
  if (W > 1000) {
    await page.mouse.wheel(0, -200);
    await wait(1200);
  } else {
    await page.evaluate(() => window.scrollTo(0, 560));
    await wait(700);
  }
  report[`default${W}`].shownOnUp = await page.evaluate(() => !document.getElementById('site-header').hasAttribute('data-hidden'));
  await shot(page, `default-${W}-scrolled-up`);
  // Keyboard focus inside a hidden header brings it back.
  await page.evaluate(() => {
    window.scrollTo(0, 1400);
    document.getElementById('site-header').setAttribute('data-hidden', '');
  });
  await wait(300);
  await page.focus('.header-cta');
  await wait(700);
  report[`default${W}`].focusShows = await page.evaluate(() => document.getElementById('site-header').getBoundingClientRect().top >= -1);
  await context.close();
}

// ---------- Reduced motion: flat logo, no canvas, no header scene chunk ----------
for (const path of ['/', '/o-nas']) {
  const { context, page, requests } = await open(1440, { path, reducedMotion: 'reduce' });
  await wait(2500);
  const chunks = requests.filter((u) => /headerScene/.test(u));
  report[`reducedMotion ${path}`] = await page.evaluate(
    (chunks) => ({
      logoAttr: document.documentElement.getAttribute('data-header-logo'),
      canvas: !!document.querySelector('.header-3d-canvas'),
      flatLogoShown: !!document.querySelector('.header-logo img')?.checkVisibility({ opacityProperty: true }),
      headerSceneChunks: chunks.length,
    }),
    chunks,
  );
  await context.close();
}

// ---------- Header and CTA: paper and ink, top and scrolled, 16 px and 20 px root font ----------
/** Shows the header as it looks after a small scroll up, wherever the page is. */
async function scrollAndShow(page, y) {
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await wait(900);
  await page.evaluate(() => document.getElementById('site-header').removeAttribute('data-hidden'));
  await wait(700);
}
const inkTop = (page) => page.evaluate(() => document.getElementById('dogodki').getBoundingClientRect().top + scrollY);
async function ctaInfo(page) {
  return page.evaluate(() => {
    const cta = document.querySelector('.header-cta');
    const header = document.getElementById('site-header').getBoundingClientRect();
    const r = cta.getBoundingClientRect();
    const cs = getComputedStyle(cta);
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const [a, b] = [lum(rgb(cs.color)), lum(rgb(cs.backgroundColor))].sort((x, y) => y - x);
    const nav = document.querySelector('.header-nav');
    return {
      height: Math.round(r.height * 10) / 10,
      insideHeader: r.top >= header.top && r.bottom <= header.bottom,
      contrast: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100,
      colors: [cs.color, cs.backgroundColor],
      navOneLine: nav ? nav.getBoundingClientRect().height < 40 : null,
      ink: document.getElementById('header-3d')?.hasAttribute('data-ink') ?? null,
      tokens: window.kmsHeader3d?.shownTokens ?? null,
    };
  });
}
async function ctaStates(page, name) {
  const box = await page.locator('.header-cta').boundingBox();
  const clip = { x: box.x - 40, y: Math.max(0, box.y - 18), width: box.width + 64, height: box.height + 36 };
  await page.mouse.move(700, 700);
  await wait(500);
  await shot(page, `${name}-rest`, clip);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await wait(800);
  await shot(page, `${name}-hover`, clip);
  await page.mouse.down();
  await wait(200);
  await shot(page, `${name}-active`, clip);
  await page.mouse.move(700, 700);
  await page.mouse.up();
  await wait(500);
  // Start from the logo link, so a few Tabs reach the CTA with keyboard focus.
  await page.evaluate(() => document.querySelector('.header-logo').focus({ preventScroll: true }));
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement?.classList.contains('header-cta'))) break;
  }
  await wait(800);
  const focusVisible = await page.evaluate(() => ({
    focusVisible: document.activeElement.matches('.header-cta:focus-visible'),
    scrollY: Math.round(scrollY),
  }));
  await shot(page, `${name}-focus`, clip);
  await page.evaluate(() => document.activeElement?.blur());
  return focusVisible;
}

report.header = {};
for (const W of [1440, 390]) {
  for (const rootPx of [16, 20]) {
    const key = `${W}-${rootPx}px`;
    const { context, page } = await open(W, { rootPx });
    await page.waitForSelector('#header-3d[data-live]', { timeout: 15000 }).catch(() => {});
    if (W > 1000) await page.mouse.move(700, 700);
    await untilIdle(page);
    const strip = { x: 0, y: 0, width: W, height: 150 };
    const r = (report.header[key] = {});
    r.topPaper = await ctaInfo(page);
    await shot(page, `head-${key}-top-paper`, strip);
    if (W > 1000) r.ctaFocusVisibleTop = await ctaStates(page, `cta-${key}-paper-top`);

    await scrollAndShow(page, 700);
    await untilIdle(page);
    r.scrolledPaper = await ctaInfo(page);
    await shot(page, `head-${key}-scrolled-paper`, strip);
    if (W > 1000) r.ctaFocusVisibleScrolled = await ctaStates(page, `cta-${key}-paper-scrolled`);

    await scrollAndShow(page, (await inkTop(page)) + 240);
    await untilIdle(page);
    r.scrolledInk = await ctaInfo(page);
    await shot(page, `head-${key}-scrolled-ink`, strip);
    if (W > 1000) r.ctaFocusVisibleInk = await ctaStates(page, `cta-${key}-ink`);
    await context.close();
  }
}

// The flat header under reduced motion.
{
  const { context, page } = await open(1440, { reducedMotion: 'reduce' });
  await wait(1500);
  await shot(page, 'head-1440-reduced-motion', { x: 0, y: 0, width: 1440, height: 150 });
  await context.close();
}

await browser.close();
report.errors = errors;
console.log(JSON.stringify(report, null, 2));
