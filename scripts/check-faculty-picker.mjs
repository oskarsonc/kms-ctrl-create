// Drives the faculty sticker picker on /clanstvo: keyboard, pick, card and PNG export.
// Saves screenshots at 1440 and 390 px.
//
//   pnpm build && pnpm preview --port 4417
//   node scripts/check-faculty-picker.mjs http://localhost:4417 [--shots shots] [--reduced-motion]
import { mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4417').replace(/\/$/, '');
const shotsDir = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const reduced = args.includes('--reduced-motion');
const suffix = reduced ? '-reduced' : '';

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().at(-1);
  return `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

const browser = await chromium.launch({ executablePath: findChromium() });
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

for (const width of [1440, 390]) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 900 },
    deviceScaleFactor: mobile ? 3 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${base}/clanstvo`, { waitUntil: 'networkidle' });
  const group = page.getByRole('radiogroup', { name: 'Fakulteta ali šola' });
  await group.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.fp-wall [role="radio"]')?.getAttribute('tabindex') !== null);
  // The card sways on its own, so clip the page instead of waiting for the element to settle.
  const clipOf = async (selector, pad = 24) => {
    const box = await page.locator(selector).boundingBox();
    return { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(width - Math.max(0, box.x - pad), box.width + pad * 2), height: box.height + pad * 2 };
  };
  // Viewport shots, as a visitor sees them. `anchor` is scrolled to just below the fixed header.
  const shot = async (name, anchor = '#clanstvo-card') => {
    if (!shotsDir) return;
    await page.evaluate((sel) => {
      const top = document.querySelector(sel).getBoundingClientRect().top;
      window.scrollBy(0, top - 84);
    }, anchor);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${shotsDir}/picker-${width}-${name}${suffix}.png` });
  };
  const tag = `${width}px${reduced ? ' reduced' : ''}:`;

  const radios = group.getByRole('radio');
  check((await radios.count()) === 19, `${tag} 19 sticker radios (17 faculties, Srednja šola, Drugo)`);
  check(
    (await group.getByRole('radio', { name: /Fakulteta za elektrotehniko, računalništvo in informatiko/ }).count()) === 1,
    `${tag} FERI radio has its full name as accessible name`,
  );
  const sizes = await radios.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
  check(Math.min(...sizes) >= 44, `${tag} smallest sticker side ${Math.round(Math.min(...sizes))} px >= 44`);
  await shot('1-rest', mobile ? '.fp' : '#clanstvo-card');

  // Keyboard: Tab from the name field lands on one radio; arrows move and check.
  await page.getByLabel('Ime in priimek').focus();
  await page.keyboard.press('Tab');
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-option'));
  check((await focused()) === 'feri', `${tag} Tab enters the group on the first sticker`);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  check((await focused()) === 'ff', `${tag} ArrowRight twice moves to FF`);
  check((await page.locator('[data-option="ff"]').getAttribute('aria-checked')) === 'true', `${tag} arrow keys check the focused radio`);
  await page.waitForTimeout(400);
  await shot('4-keyboard-focus', mobile ? '.fp' : '#clanstvo-card');
  await page.keyboard.press('ArrowLeft');
  check((await focused()) === 'epf', `${tag} ArrowLeft moves back to EPF`);
  await page.keyboard.press('End');
  check((await focused()) === 'drugo', `${tag} End moves to Drugo`);
  await page.keyboard.press('Home');
  check((await focused()) === 'feri', `${tag} Home moves to FERI`);
  const stops = await radios.evaluateAll((els) => els.filter((e) => e.tabIndex === 0).length);
  check(stops === 1, `${tag} one tab stop in the group (roving tabindex)`);
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check(outline === 'solid', `${tag} focused sticker has a visible outline`);

  // Pick with the pointer: it flies to the card.
  // As a visitor would: the sticker wall near the top, the card further down on phones.
  await page.evaluate(() => window.scrollBy(0, document.querySelector('.fp').getBoundingClientRect().top - 84));
  await page.waitForTimeout(200);
  await page.locator('[data-option="fgpa"]').click();
  await page.waitForTimeout(330);
  const ghosts = await page.locator('.fp-ghost').count();
  check(reduced ? ghosts === 0 : ghosts === 1, `${tag} ${reduced ? 'no flying copy under reduced motion' : 'a copy of the sticker flies to the card'}`);
  if (!reduced && shotsDir) await page.screenshot({ path: `${shotsDir}/picker-${width}-3a-flight.png` });
  await page.waitForTimeout(1300);
  check((await page.locator('.fp-ghost').count()) === 0, `${tag} the flying copy is removed after landing`);
  check((await page.locator('.mcg-badge').textContent()) === 'FGPA', `${tag} card shows the FGPA sticker`);
  const badgeBox = await page.locator('.mcg-badge').boundingBox();
  // Under reduced motion nothing flies and the page does not scroll for it.
  if (!reduced) check(badgeBox.y > 60 && badgeBox.y + badgeBox.height < page.viewportSize().height - 60, `${tag} the card's sticker is in view after landing`);
  check(
    (await page.locator('.mcg-school-text').textContent()) === 'Fakulteta za gradbeništvo, prometno inženirstvo in arhitekturo',
    `${tag} card shows the full name next to it`,
  );
  await page.getByLabel('Ime in priimek').fill('Ana Novak');
  await page.waitForTimeout(300);
  await shot('3-picked', mobile ? '.fp-wall' : '#clanstvo-card');
  if (shotsDir) await page.screenshot({ path: `${shotsDir}/card-${width}-fgpa${suffix}.png`, clip: await clipOf('.mcg-card', 32) });

  // Drugo: free text reaches the card.
  await page.locator('[data-option="drugo"]').click();
  const other = page.getByLabel('Tvoja šola ali fakulteta');
  check(await other.evaluate((e) => e === document.activeElement), `${tag} Drugo focuses the free-text field`);
  await other.fill('II. gimnazija Maribor');
  check((await page.locator('.mcg-school-text').textContent()) === 'II. gimnazija Maribor', `${tag} card shows the typed school`);
  await shot('5-drugo', mobile ? '.fp-wall' : '#clanstvo-card');

  // Export: the PNG gets the chosen faculty.
  await page.locator('[data-option="fkbv"]').click();
  await page.waitForTimeout(1200);
  if (width === 1440) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Shrani za story' }).click()]);
    const path = await download.path();
    if (shotsDir) await download.saveAs(`${shotsDir}/story-export-fkbv${suffix}.png`);
    check(!!path, `${tag} story PNG downloaded (${download.suggestedFilename()})`);
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, `${tag} no horizontal scroll (${overflow}px)`);
  check(errors.length === 0, `${tag} no console errors ${errors.join(' | ')}`);
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nFaculty picker checks passed.');
