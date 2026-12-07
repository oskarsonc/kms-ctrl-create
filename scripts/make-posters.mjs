// Renders the 4:5 event posters (1080x1350) into src/assets/posters/ with headless Chromium.
// Also renders the default share image, public/og/kms-og.jpg.
// Run with `node scripts/make-posters.mjs`. Set CHROMIUM_PATH if Chromium is not in the Playwright cache.
// Two kinds: "photo" crops a real event photo under a title; "framed" places a real KMŠ poster on a color field.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const asset = (p) => pathToFileURL(`${root}src/assets/${p}`).href;
const pub = (p) => pathToFileURL(`${root}public/${p}`).href;

const POSTERS = [
  { slug: 'after-stuk-november', kind: 'photo', photo: 'photos/ftrgatev-sk8-1.jpg', kicker: 'SK8 contest + DJ', heavy: 'aFTeR', thin: 'na Štuku', date: '20. 11.', time: '18.00', place: 'Štuk', color: '#e3241b', pos: '50% 50%' },
  { slug: 'delavnica-sito-lino-tisk', kind: 'photo', photo: 'photos/kreativa-crafts.jpg', kicker: 'Delavnica', heavy: 'Sito &', thin: 'lino tisk', date: '26. 11.', time: '16.00', place: 'Pisarna', color: '#ff7ac3', pos: '50% 50%' },
  { slug: 'ctrl-create-delavnica', kind: 'photo', photo: 'photos/predavanje.jpg', kicker: 'CTRL+CREATE', heavy: 'Ctrl+', thin: 'create', date: '30. 11.', time: '16.00', place: 'Pisarna', color: '#2b59ff', pos: '50% 50%' },
  { slug: 'koncert-v-pisarni-december', kind: 'photo', photo: 'photos/kms-oder-2.jpg', kicker: 'Koncerti v Pisarni', heavy: 'Praznični', thin: 'petek', date: '11. 12.', time: '20.00', place: 'Pisarna', color: '#ffd400', pos: '50% 40%' },
  { slug: 'jazz-vecer-december', kind: 'photo', photo: 'photos/jazz-guitar.jpg', kicker: 'Jazz večeri', heavy: 'Jazz', thin: 'večer', date: '17. 12.', time: '20.00', place: 'Pisarna', color: '#2b59ff', pos: '62% 50%' },
  { slug: 'dobrodelni-bazar', kind: 'photo', photo: 'photos/dobrodelnost-lantern.jpg', kicker: 'Dobrodelnost', heavy: 'Dobrodelni', thin: 'bazar', date: '19. 12.', time: '10.00', place: 'Pisarna', color: '#2fd27a', pos: '55% 50%' },
  { slug: 'kms-kreativa-sintesajzer', kind: 'photo', photo: 'photos/kreativa-synth.jpg', kicker: 'KMŠ Kreativa', heavy: 'Spajkaj', thin: 'svoj synth', date: '12. 1.', time: '17.00', place: 'Pisarna', color: '#ffd400', pos: '50% 50%' },
  { slug: 'stand-up-v-pisarni', kind: 'photo', photo: 'photos/stand-up-mic.jpg', kicker: 'Stand UP', heavy: 'Stand up', thin: 'v Pisarni', date: '22. 1.', time: '20.00', place: 'Pisarna', color: '#ff7ac3', pos: '50% 40%' },
  { slug: 'kms-ski-koralpe-2027', kind: 'framed', source: 'posters/source/kms-ski-koralpe.jpg', kicker: 'KMŠ Ski', heavy: 'Koralpe', thin: '2027', date: '6. 2.', time: '6.30', place: 'Koralpe', color: '#2b59ff' },
  { slug: 'cantus-februar', kind: 'photo', photo: 'photos/pisarna-toast.jpg', kicker: 'Cantus', heavy: 'Cantus', thin: 'večer', date: '17. 2.', time: '19.00', place: 'Pisarna', color: '#2fd27a', pos: '45% 50%' },
  { slug: 'koncert-v-pisarni-marec', kind: 'photo', photo: 'photos/kms-oder-1.jpg', kicker: 'Koncerti v Pisarni', heavy: 'Pomladni', thin: 'koncert', date: '12. 3.', time: '20.00', place: 'Pisarna', color: '#e3241b', pos: '48% 50%' },
  { slug: 'ftrgan-filmski-klub-marec', kind: 'framed', source: 'posters/source/ftrgan-filmski-klub.jpg', kicker: 'Ftrgan filmski klub', heavy: 'Filmski', thin: 'klub', date: '28. 3.', time: '18.00', place: 'Pisarna', color: '#2b59ff' },
];

const css = `
@font-face { font-family: Archivo; src: url(${pub('fonts/archivo-latin-wdth-normal.woff2')}); font-weight: 100 900; font-stretch: 62% 125%; unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: Archivo; src: url(${pub('fonts/archivo-latin-ext-wdth-normal.woff2')}); font-weight: 100 900; font-stretch: 62% 125%; unicode-range: U+0100-02BA; }
* { margin: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1350px; overflow: hidden; background: #0e0e0f; }
.poster { position: relative; width: 1080px; height: 1350px; overflow: hidden; color: #f3f3f1; font-family: Archivo, sans-serif; }
.photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: saturate(1.1) contrast(1.05); }
.shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(14,14,15,.55) 0%, rgba(14,14,15,0) 30%, rgba(14,14,15,0) 45%, rgba(14,14,15,.92) 100%); }
.kicker { position: absolute; top: 56px; left: 56px; font-stretch: 100%; font-weight: 700; font-size: 30px; letter-spacing: .08em; text-transform: uppercase; padding: 10px 18px; border-radius: 999px; color: #0e0e0f; }
.logo { position: absolute; top: 44px; right: 52px; width: 190px; }
.title { position: absolute; left: 52px; right: 52px; bottom: 200px; text-transform: uppercase; line-height: .84; font-stretch: 62%; }
.title .h { display: block; font-weight: 900; font-size: 210px; }
.title .t { display: block; font-weight: 200; font-size: 210px; }
.meta { position: absolute; left: 56px; right: 56px; bottom: 64px; display: flex; gap: 28px; align-items: center; font-stretch: 100%; font-weight: 700; font-size: 44px; text-transform: uppercase; letter-spacing: .02em; }
.meta .date { color: #0e0e0f; padding: 8px 20px; border-radius: 14px; }
.framed { position: absolute; inset: 0; }
.framed .art { position: absolute; left: 60px; right: 60px; top: 170px; border-radius: 24px; overflow: hidden; border: 10px solid #fff; box-shadow: 0 30px 60px -20px rgba(0,0,0,.6); transform: rotate(-3deg); }
.framed .art img { display: block; width: 100%; }
`;

function html(p) {
  const kicker = `<div class="kicker" style="background:${p.color}">${p.kicker}</div>`;
  const logo = `<img class="logo" src="${pub('brand/kms-logo-outline.svg')}">`;
  const title = `<div class="title"><span class="h">${p.heavy}</span><span class="t">${p.thin}</span></div>`;
  const meta = `<div class="meta"><span class="date" style="background:${p.color}">${p.date}</span><span>${p.time}</span><span>· ${p.place}</span></div>`;
  if (p.kind === 'photo') {
    return `<div class="poster"><img class="photo" style="object-position:${p.pos}" src="${asset(p.photo)}"><div class="shade"></div>${kicker}${logo}${title}${meta}</div>`;
  }
  return `<div class="poster" style="background:${p.color}"><div class="framed"><div class="art"><img src="${asset(p.source)}"></div></div><div class="shade" style="opacity:.6"></div>${kicker}${logo}${title}${meta}</div>`;
}

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const browser = await chromium.launch({ executablePath: findChromium(), args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
// Loaded from a file:// page so the file:// fonts and images are allowed.
const work = mkdtempSync(`${tmpdir()}/kms-posters-`);
// ONLY=slug,slug renders just those posters (the share image is always rendered).
const only = process.env.ONLY?.split(',');
for (const p of POSTERS.filter((x) => !only || only.includes(x.slug))) {
  const file = `${work}/${p.slug}.html`;
  writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${html(p)}</body></html>`);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}src/assets/posters/${p.slug}.jpg`, type: 'jpeg', quality: 86 });
  console.log(p.slug);
}

// Default share image for every page (public/og/kms-og.jpg, 1200x630).
mkdirSync(`${root}public/og`, { recursive: true });
await page.setViewportSize({ width: 1200, height: 630 });
const og = `${work}/og.html`;
writeFileSync(
  og,
  `<!doctype html><html><head><meta charset="utf-8"><style>${css}
  html, body { width: 1200px; height: 630px; }
  .og { position: relative; width: 1200px; height: 630px; overflow: hidden; }
  .og .logo { top: auto; right: auto; left: 64px; bottom: 150px; width: 420px; }
  .og .line { position: absolute; left: 64px; bottom: 70px; font-family: Archivo; font-stretch: 62%; font-weight: 900; font-size: 64px; text-transform: uppercase; color: #f3f3f1; }
  .og .line span { font-weight: 200; }
  </style></head><body><div class="og"><img class="photo" src="${asset('photos/ftrgatev-hall.jpg')}"><div class="shade"></div>
  <img class="logo" src="${pub('brand/kms-logo-outline.svg')}"><p class="line">Tvoj klub <span>v</span> Mariboru</p></div></body></html>`,
);
await page.goto(pathToFileURL(og).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${root}public/og/kms-og.jpg`, type: 'jpeg', quality: 85 });
console.log('og image');

await browser.close();
rmSync(work, { recursive: true, force: true });
