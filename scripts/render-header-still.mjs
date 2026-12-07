// Renders the header's 3D logo at rest into public/brand/kms-logo-3d.webp. Touch devices show this
// still until their first input starts the live scene (Header.astro), so the hand-over is invisible.
// Run against a preview of the current build: node scripts/render-header-still.mjs [base-url]
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const base = (process.argv[2] ?? 'http://127.0.0.1:4400').replace(/\/$/, '');
const out = 'public/brand/kms-logo-3d.webp';
const CSS_H = 150; // the logo is drawn this tall (x2 device pixels), then scaled to OUT_H
const OUT_H = 150; // 3x the 50 px desktop logo
const PAD = 12;

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await context.addInitScript((h) => {
  sessionStorage.setItem('kms-loader', '1');
  document.addEventListener('DOMContentLoaded', () => {
    // A big logo, lower in a taller canvas, and nothing but the canvas painted.
    const style = document.createElement('style');
    style.textContent = `
      html[data-header-logo='3d'] .header-logo img { height: ${h}px !important; margin-top: ${h}px !important; }
      .header-3d { height: ${h * 3.5}px !important; }
      html, body { background: transparent !important; }
      body * { visibility: hidden !important; }
      #header-3d, #header-3d * { visibility: visible !important; }`;
    document.head.append(style);
  });
}, CSS_H);
const page = await context.newPage();
await page.goto(`${base}/kje-smo`, { waitUntil: 'load' });
await page.waitForSelector('#header-3d[data-live]', { state: 'attached', timeout: 15000 });

// Past the first flip: wait until the frame counter holds still.
let prev = -1;
for (let quiet = 0, i = 0; quiet < 8 && i < 120; i++) {
  await page.waitForTimeout(150);
  const frames = await page.evaluate(() => window.kmsHeader3d?.frames ?? -1);
  quiet = frames === prev ? quiet + 1 : 0;
  prev = frames;
}

const box = await page.evaluate(() => {
  const r = document.querySelector('.header-logo img').getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
});
const shot = await page.screenshot({
  clip: { x: box.x - PAD, y: box.y - PAD, width: box.width + 2 * PAD, height: box.height + 2 * PAD },
  omitBackground: true,
});
await browser.close();

// The logo at rest must sit inside the flat logo's box, or the crop would cut it.
const { data, info } = await sharp(shot).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
const scale = info.width / (box.width + 2 * PAD);
for (let y = 0; y < info.height; y++) {
  for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] <= 8) continue;
    const cx = x / scale - PAD;
    const cy = y / scale - PAD;
    if (cx < -2 || cy < -2 || cx > box.width + 2 || cy > box.height + 2) throw new Error(`logo pixel outside its box at ${cx}, ${cy}`);
  }
}

await sharp(shot)
  .extract({ left: Math.round(PAD * scale), top: Math.round(PAD * scale), width: Math.round(box.width * scale), height: Math.round(box.height * scale) })
  .resize({ height: OUT_H })
  .webp({ quality: 90, alphaQuality: 100 })
  .toFile(out);
console.log(`${out}: ${Math.round((box.width / box.height) * OUT_H)}x${OUT_H}`);
