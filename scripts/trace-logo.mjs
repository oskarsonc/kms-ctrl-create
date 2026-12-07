// Traces the 2025 KMŠ logo PNG into three SVGs under public/brand/.
// Run with `pnpm trace-logo`. The source is white script letters on a thick
// black outline, with the club name set below in black.
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import potrace from 'potrace';

const root = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = `${root}content-pack/logos/2025_09_KMS_logo-obris-6.png`;
const OUT = `${root}public/brand`;

// Rows 229..1258 hold the mark, rows 1336..1441 hold the text line.
const SPLIT_Y = 1300;

const { data, info } = await sharp(SOURCE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H, channels: C } = info;

/** Builds a grayscale mask (0 = shape, 255 = empty) from a per-pixel coverage function. */
async function mask(coverage) {
  const out = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * C;
      const a = data[i + 3] / 255;
      const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      out[y * W + x] = Math.round(255 * (1 - coverage(a, l, y)));
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
}

function trace(png) {
  return new Promise((resolve, reject) => {
    const t = new potrace.Potrace({ threshold: 128, turdSize: 20, optTolerance: 0.4, alphaMax: 1 });
    t.loadImage(png, (err) => {
      if (err) return reject(err);
      const d = /\sd="([^"]+)"/.exec(t.getPathTag())?.[1];
      if (!d) return reject(new Error('potrace returned no path'));
      resolve(d.replace(/(\d+\.\d)\d+/g, '$1'));
    });
  });
}

const letters = await trace(await mask((a, l, y) => (y < SPLIT_Y ? a * l : 0)));
const outline = await trace(await mask((a, _l, y) => (y < SPLIT_Y ? a : 0)));
const wordmark = await trace(await mask((a, l, y) => (y >= SPLIT_Y ? a * (1 - l) : 0)));

// Bounding boxes measured from the alpha channel, padded by a few pixels.
function bbox(test) {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * C + 3] > 64 && test(y)) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const p = 4;
  return [x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p];
}

const markBox = bbox((y) => y < SPLIT_Y);
const fullBox = bbox(() => true);

const svg = (box, title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}" role="img" aria-label="${title}">
<title>${title}</title>
${body}
</svg>
`;

await mkdir(OUT, { recursive: true });
await writeFile(
  `${OUT}/kms-logo.svg`,
  svg(markBox, 'Kmš', `<path id="letters" fill="currentColor" fill-rule="evenodd" d="${letters}"/>`),
);
await writeFile(
  `${OUT}/kms-logo-outline.svg`,
  svg(
    markBox,
    'Kmš',
    `<path id="outline" fill="#0e0e0f" fill-rule="evenodd" d="${outline}"/>
<path id="letters" fill="#ffffff" fill-rule="evenodd" d="${letters}"/>`,
  ),
);
await writeFile(
  `${OUT}/kms-logo-full.svg`,
  svg(
    fullBox,
    'Kmš – Klub mariborskih študentov',
    `<path id="outline" fill="#0e0e0f" fill-rule="evenodd" d="${outline}"/>
<path id="letters" fill="#ffffff" fill-rule="evenodd" d="${letters}"/>
<path id="wordmark" fill="#0e0e0f" fill-rule="evenodd" d="${wordmark}"/>`,
  ),
);
console.log('mark box', markBox.join(' '), 'full box', fullBox.join(' '));
