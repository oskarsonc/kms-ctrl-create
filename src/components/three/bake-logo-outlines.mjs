// Extracts the logo outlines from public/brand/kms-logo-outline.svg into logoOutlines.json, which
// logoGeometry.ts extrudes. Run it again after a new trace (pnpm trace-logo):
//
//   node src/components/three/bake-logo-outlines.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
// Vite comes with vitest; it bundles the bake entry with its `?raw` SVG import.
const require = createRequire(createRequire(import.meta.url).resolve('vitest/package.json'));
const { build } = await import(require.resolve('vite'));
const result = await build({
  configFile: false,
  logLevel: 'warn',
  build: { write: false, lib: { entry: here('./logoOutlinesBake.ts'), formats: ['iife'], name: 'Bake', fileName: 'bake' } },
});
const code = (Array.isArray(result) ? result[0] : result).output[0].code;

const executablePath =
  process.env.CHROMIUM_PATH ??
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage();
await page.addScriptTag({ content: code });
const outlines = await page.evaluate(() => window.Bake.bake());
await browser.close();

const out = here('./logoOutlines.json');
const json = `{\n${Object.entries(outlines)
  .map(([id, parts]) => `  ${JSON.stringify(id)}: [\n${parts.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]`)
  .join(',\n')}\n}\n`;
writeFileSync(out, json);
for (const [id, parts] of Object.entries(outlines))
  console.log(`${id}: ${parts.length} parts, ${parts.flat().reduce((a, r) => a + r.length / 2, 0)} points`);
console.log(`${out}: ${(json.length / 1024).toFixed(1)} kB`);
