// Sweeps the mouse along the home poster stack ("Kaj se dogaja") at 1440 px, from the low-left
// poster to the high-right one and back, and logs which poster is :hover at each of 20 steps per
// poster.
//
// The posters overlap, so most of each poster's box is hidden behind the one in front of it. The
// main sweep therefore runs through the center of the part of each poster that you can see at rest
// (sampled with elementFromPoint before anything is hovered). It fails unless, in both directions:
//   - hover reaches every poster, in order, with no skips;
//   - each switch happens at the same place going up and going down (within one sample, 0.05 step);
//   - the hovered poster is the one on top under the pointer at rest in at least 97 % of samples.
// It also reports where each switch happens as a fraction of a step past the midpoint between two
// anchors. A second pair of sweeps runs through the box centers, as the first measurement of this
// bug did, for comparison only.
//
// Also logs frame times during the sweeps and during a wheel scroll through the section with 4x CPU
// slowdown, and with --shots saves the stage at rest and with the first, middle and last poster
// hovered.
//
//   pnpm build && pnpm preview --port 4461
//   node scripts/check-poster-hover.mjs http://localhost:4461 [--shots shots]
//
// Set CHROMIUM_PATH if Chromium is not in the Playwright cache.
import { mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4461').replace(/\/$/, '');
const shotsDir = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const STEPS = 20;

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const browser = await chromium.launch({ executablePath: findChromium() });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => sessionStorage.setItem('kms-loader-seen', '1'));
await page.goto(`${base}/`);
await page.waitForTimeout(2000);
await page.evaluate(() => document.querySelector('[data-poster-stage]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(2500);
await page.mouse.move(5, 5);
await page.waitForTimeout(900);

// With nothing hovered: each poster's box center, and the centroid of the part of it that is on top.
const { boxes, visible } = await page.evaluate(() => {
  const posters = [...document.querySelectorAll('.poster')];
  const boxes = posters.map((li) => {
    const r = li.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const sums = posters.map(() => ({ x: 0, y: 0, k: 0 }));
  for (let y = 0; y < innerHeight; y += 4)
    for (let x = 0; x < innerWidth; x += 4) {
      const i = posters.indexOf(document.elementFromPoint(x, y)?.closest('.poster'));
      if (i < 0) continue;
      sums[i].x += x;
      sums[i].y += y;
      sums[i].k++;
    }
  return { boxes, visible: sums.map((s) => (s.k ? { x: s.x / s.k, y: s.y / s.k } : null)) };
});
const n = boxes.length;

function pathThrough(anchors) {
  const path = [];
  for (let i = 0; i < n - 1; i++)
    for (let s = 0; s < STEPS; s++) {
      const t = s / STEPS;
      path.push({ x: anchors[i].x + (anchors[i + 1].x - anchors[i].x) * t, y: anchors[i].y + (anchors[i + 1].y - anchors[i].y) * t, pos: i + t });
    }
  path.push({ ...anchors[n - 1], pos: n - 1 });
  return path;
}

// Tags each path point with the poster on top there while nothing is hovered.
async function withRest(path) {
  await page.mouse.move(5, 5);
  await page.waitForTimeout(900);
  const rest = await page.evaluate(
    (pts) => {
      const posters = [...document.querySelectorAll('.poster')];
      return pts.map((p) => posters.indexOf(document.elementFromPoint(p.x, p.y)?.closest('.poster')));
    },
    path.map(({ x, y }) => ({ x, y })),
  );
  return path.map((p, i) => ({ ...p, rest: rest[i] }));
}

const startFrames = () =>
  page.evaluate(() => {
    window.__ft = [];
    let last = performance.now();
    const tick = (t) => {
      window.__ft.push(t - last);
      last = t;
      window.__raf = requestAnimationFrame(tick);
    };
    window.__raf = requestAnimationFrame(tick);
  });
const stopFrames = () =>
  page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    return window.__ft.slice(1);
  });
const frameLine = (ft) => {
  const sorted = [...ft].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  return `frames ${ft.length}, over 20 ms: ${ft.filter((t) => t > 20).length}, p95 ${p95.toFixed(1)} ms, max ${Math.max(...ft).toFixed(1)} ms`;
};
const fmt = (v) => (v == null ? '-' : v.toFixed(2));

async function sweep(points, label) {
  await page.mouse.move(5, 5);
  await page.waitForTimeout(900);
  await startFrames();
  const log = [];
  for (const p of points) {
    await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(24);
    const hover = await page.evaluate(() => [...document.querySelectorAll('.poster')].findIndex((li) => li.matches(':hover')));
    log.push({ ...p, hover, rest: p.rest });
  }
  const ft = await stopFrames();
  const order = [log[0].hover];
  const switches = [];
  for (let k = 1; k < log.length; k++) {
    if (log[k].hover === log[k - 1].hover || log[k].hover < 0) continue;
    const { hover: to, pos } = log[k];
    const from = log[k - 1].hover;
    order.push(to);
    const midpoint = (from + to) / 2;
    // Positive: the pointer went past the midpoint before hover switched.
    switches.push({ from, to, at: pos, late: (pos - midpoint) * Math.sign(to - from) });
  }
  const up = points[0].pos < points.at(-1).pos;
  const expected = up ? [...Array(n).keys()] : [...Array(n).keys()].reverse();
  const inOrder = order.length === n && order.every((v, i) => v === expected[i]);
  const worst = Math.max(...switches.map((s) => Math.abs(s.late)));
  const nearestWrong = log.filter((l) => l.hover !== Math.round(l.pos)).length;
  const restWrong = log.filter((l) => l.hover !== l.rest).length;
  console.log(`\n${label} ${up ? 'UP (low-left → high-right)' : 'DOWN (high-right → low-left)'}`);
  console.log(`  hover order: ${order.join(' ')} ${inOrder ? '(every poster, in order)' : '(SKIPS OR WRONG ORDER)'}`);
  console.log(`  switch at:   ${switches.map((s) => `${s.from}→${s.to}@${fmt(s.at)}`).join(' ')}`);
  console.log(`  steps past midpoint: ${switches.map((s) => fmt(s.late)).join(' ')} | worst ${fmt(worst)}`);
  console.log(`  samples hovering a poster that is not the nearest anchor: ${nearestWrong} / ${log.length}`);
  console.log(`  samples hovering a poster that is not on top there at rest: ${restWrong} / ${log.length}`);
  console.log(`  ${frameLine(ft)}`);
  return { inOrder, switches, restOk: restWrong <= log.length * 0.03 };
}

// Largest gap between where hover switches i→i+1 going up and i+1→i going down, in steps.
function hysteresis(up, down) {
  let worst = 0;
  for (const u of up.switches) {
    const d = down.switches.find((s) => s.from === u.to && s.to === u.from);
    if (!d) return Infinity;
    // Going up, the boundary is in (at - 1/STEPS, at]; going down, in [at, at + 1/STEPS).
    worst = Math.max(worst, Math.abs(u.at - d.at) - 1 / STEPS);
  }
  return Math.max(0, worst);
}

let ok = true;
if (visible.some((v) => !v)) {
  console.log(`Posters with no visible part at rest: ${visible.map((v, i) => (v ? null : i)).filter((i) => i != null).join(' ')}`);
  ok = false;
} else {
  const visiblePath = await withRest(pathThrough(visible));
  const up = await sweep(visiblePath, 'Visible-part path,');
  const down = await sweep([...visiblePath].reverse(), 'Visible-part path,');
  const gap = hysteresis(up, down);
  console.log(`\nVisible-part path: hysteresis (same boundary up vs down) ${fmt(gap)} steps`);
  ok = up.inOrder && down.inOrder && up.restOk && down.restOk && gap <= 1 / STEPS + 1e-9;
}
const boxPath = await withRest(pathThrough(boxes));
const boxUp = await sweep(boxPath, 'Box-center path,');
const boxDown = await sweep([...boxPath].reverse(), 'Box-center path,');
console.log(`\nBox-center path: hysteresis ${fmt(hysteresis(boxUp, boxDown))} steps`);

if (shotsDir && visible.every(Boolean)) {
  mkdirSync(shotsDir, { recursive: true });
  const stage = page.locator('[data-poster-stage]');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(900);
  await stage.screenshot({ path: `${shotsDir}/1440-rest.png` });
  for (const [name, i] of [['first', 0], ['middle', Math.floor(n / 2)], ['last', n - 1]]) {
    await page.mouse.move(visible[i].x, visible[i].y);
    await page.waitForTimeout(900);
    await stage.screenshot({ path: `${shotsDir}/1440-hover-${name}.png` });
  }
}

// Scroll through the section with the wheel at 4x CPU slowdown.
await page.mouse.move(720, 450);
await page.evaluate(() => {
  document.getElementById('dogodki').scrollIntoView({ block: 'start' });
  window.scrollBy(0, -900);
});
await page.waitForTimeout(1500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const scrollStart = await page.evaluate(() => scrollY);
const trackStart = await page.evaluate(() => getComputedStyle(document.querySelector('.poster-track')).transform);
await startFrames();
for (let k = 0; k < 40; k++) {
  await page.mouse.wheel(0, 60);
  await page.waitForTimeout(50);
}
await page.waitForTimeout(1200);
const ftScroll = await stopFrames();
const scrolled = (await page.evaluate(() => scrollY)) - scrollStart;
const trackMoved = (await page.evaluate(() => getComputedStyle(document.querySelector('.poster-track')).transform)) !== trackStart;
console.log(`\nSCROLL through the section, 4x CPU slowdown (page moved ${Math.round(scrolled)} px, stack drifted: ${trackMoved})\n  ${frameLine(ftScroll)}`);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

await browser.close();
console.log(ok ? '\nPASS' : '\nFAIL');
process.exit(ok ? 0 : 1);
