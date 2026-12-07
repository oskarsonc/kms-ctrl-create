// Renders the still image in public/three/ from the live map, so the still and the 3D match.
//
//   pnpm build && pnpm preview --port 4329
//   node src/components/three/render-stills.mjs http://localhost:4329
//
// It also writes dioramaStill.json: where the "Pisarna" pin label and the landmark
// labels sit in the still, so the HTML labels line up with it before the live scene takes over.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const base = (process.argv[2] ?? 'http://localhost:4329').replace(/\/$/, '');
const out = fileURLToPath(new URL('../../../public/three/', import.meta.url));
const executablePath =
  process.env.CHROMIUM_PATH ??
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;

// `transparent`: the frame alone, with a transparent background (the map fades into the page).
const SCENES = [{ selector: '#kje-smo-3d', name: 'diorama', width: 720, route: '/', transparent: true }];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath, args: ['--ignore-gpu-blocklist'] });
for (const scene of SCENES) {
  for (const scale of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: scale });
    page.on('pageerror', (e) => console.error(scene.name, e.message));
    await page.goto(`${base}${scene.route}${scene.route.includes('?') ? '&' : '?'}scene-still`);
    // Fix the frame size so the image has exact pixels; hide the HTML labels (they overlay the still),
    // but keep their layout: the label placement measures them.
    await page.addStyleTag({
      content: `${scene.selector} { width: ${scene.width}px !important; flex: none !important; } ${scene.selector} :is(.scene-pin, .scene-labels, .scene-attrib) { visibility: hidden !important; }${
        scene.transparent ? ' html, body, body * { background: transparent !important; }' : ''
      }`,
    });
    const frame = page.locator(scene.selector);
    await frame.scrollIntoViewIfNeeded();
    await page.waitForSelector(`${scene.selector}[data-live]`, { timeout: 30000 });
    await page.waitForTimeout(300);
    const box = await frame.boundingBox();
    const png = await frame.screenshot({ animations: 'disabled', omitBackground: !!scene.transparent });
    const file = `${out}${scene.name}${scale === 2 ? '@2x' : ''}.webp`;
    // Sub-pixel layout can add a pixel; pin the output to the exact size.
    const w = scene.width * scale;
    const h = Math.round((w * box.height) / box.width);
    const info = await sharp(png)
      .resize(w, h, { fit: 'fill' })
      .webp({ quality: scene.transparent ? 74 : 82, alphaQuality: 80, effort: 6 })
      .toFile(file);
    console.log(`${file}: ${info.width}x${info.height}, ${(info.size / 1024).toFixed(1)} kB`);
    if (scene.name === 'diorama' && scale === 1) {
      const labels = await page.evaluate(() => ({ pin: window.__pinLabel, labels: window.__landmarkLabels }));
      const json = fileURLToPath(new URL('./dioramaStill.json', import.meta.url));
      writeFileSync(json, `${JSON.stringify(labels, null, 2)}\n`);
      console.log(`${json}: pin label at`, labels.pin);
    }
    await page.close();
  }
}
await browser.close();
