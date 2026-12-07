// Draws the member card as a 1080x1920 story image. Loaded only when someone presses "Shrani za story".
import type { StickerTone } from './faculties';

interface Story {
  name: string;
  /** Full school name; may be empty when the badge says it all. */
  school: string;
  /** The faculty sticker from the card. */
  badge?: { text: string; tone: StickerTone };
  number: string;
  season: string;
}

const W = 1080;
const H = 1920;
const INK = '#0e0e0f';
const PAPER = '#f3f3f1';
const RED = '#e3241b';
const TONES: Record<StickerTone, [string, string]> = {
  red: ['#d82018', PAPER],
  pink: ['#ff7ac3', INK],
  yellow: ['#ffd400', INK],
  blue: ['#2b59ff', PAPER],
  green: ['#2fd27a', INK],
  ink: [INK, PAPER],
};

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Sets a condensed Archivo cut where the browser supports canvas font-stretch, and shrinks to fit. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number) {
  const c = ctx as CanvasRenderingContext2D & { fontStretch?: string };
  let px = size;
  for (;;) {
    ctx.font = `${weight} ${px}px Archivo, 'Arial Narrow', sans-serif`;
    if ('fontStretch' in c) c.fontStretch = 'extra-condensed';
    if (ctx.measureText(text).width <= maxWidth || px <= 24) return px;
    px -= 4;
  }
}

/** Splits text into at most `maxLines` lines that fit `maxWidth` with the current font. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const tryLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(tryLine).width <= maxWidth || !line) line = tryLine;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`;
  return kept;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function renderStory({ name, school, badge, number, season }: Story): Promise<Blob> {
  await Promise.all([document.fonts.load('900 100px Archivo'), document.fonts.load('600 40px Archivo')]);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Background: ink with the red brush line across it.
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = RED;
  ctx.lineCap = 'round';
  ctx.lineWidth = 210;
  ctx.beginPath();
  ctx.moveTo(-200, 1500);
  ctx.bezierCurveTo(250, 1750, 520, 980, 820, 1180);
  ctx.bezierCurveTo(1000, 1300, 1150, 1150, 1300, 1000);
  ctx.stroke();

  // Headline.
  ctx.fillStyle = PAPER;
  ctx.textBaseline = 'alphabetic';
  fitText(ctx, 'FTRGANA', 900, 230, W - 160);
  ctx.fillText('FTRGANA', 80, 310);
  fitText(ctx, 'DRUŽINA', 200, 230, W - 160);
  ctx.fillText('DRUŽINA', 80, 570);
  ctx.font = `600 34px Archivo, sans-serif`;
  ctx.fillStyle = 'rgba(243,243,241,0.7)';
  ctx.fillText('SEM DEL NJE. TI TUDI?', 84, 660);

  // The card, tilted, with a soft shadow.
  const cw = 900;
  const ch = Math.round(cw / 1.586);
  ctx.save();
  ctx.translate(W / 2, 1060);
  ctx.rotate((-6 * Math.PI) / 180);
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 80;
  ctx.shadowOffsetY = 40;
  roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 44);
  ctx.fillStyle = '#161618';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();

  const glow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
  };
  glow(cw / 2 - 60, -ch / 2 - 40, 520, 'rgba(227,36,27,0.85)');
  glow(-cw / 2 + 40, ch / 2 + 60, 520, 'rgba(43,89,255,0.55)');

  // Foil sheen.
  const foil = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
  foil.addColorStop(0.25, 'rgba(255,255,255,0)');
  foil.addColorStop(0.38, 'rgba(255,122,195,0.22)');
  foil.addColorStop(0.46, 'rgba(255,212,0,0.2)');
  foil.addColorStop(0.54, 'rgba(47,210,122,0.18)');
  foil.addColorStop(0.62, 'rgba(43,89,255,0.22)');
  foil.addColorStop(0.75, 'rgba(255,255,255,0)');
  ctx.fillStyle = foil;
  ctx.fillRect(-cw / 2, -ch / 2, cw, ch);

  const pad = 64;
  const logo = await loadImage('/brand/kms-logo-outline.svg').catch(() => null);
  if (logo) ctx.drawImage(logo, -cw / 2 + pad, -ch / 2 + pad, 190, 102);
  ctx.fillStyle = 'rgba(243,243,241,0.75)';
  ctx.font = `600 28px Archivo, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('ČLANSKA IZKAZNICA', cw / 2 - pad, -ch / 2 + pad + 30);
  ctx.textAlign = 'left';

  ctx.fillStyle = PAPER;
  fitText(ctx, name.toLocaleUpperCase('sl'), 900, 112, cw - pad * 2);
  ctx.fillText(name.toLocaleUpperCase('sl'), -cw / 2 + pad, 36);
  // The faculty sticker: a tilted pill with a white die-cut edge, then the full name beside it.
  let textLeft = -cw / 2 + pad;
  if (badge) {
    const label = badge.text.toLocaleUpperCase('sl');
    fitText(ctx, label, 900, 50, 360);
    const bw = ctx.measureText(label).width + 44;
    const bh = 66;
    const [fill, ink] = TONES[badge.tone];
    ctx.save();
    ctx.translate(textLeft + bw / 2, 112);
    ctx.rotate((-4 * Math.PI) / 180);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, -bw / 2 - 6, -bh / 2 - 6, bw + 12, bh + 12, (bh + 12) / 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    roundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 3);
    ctx.restore();
    textLeft += bw + 36;
  }
  if (school) {
    // Two lines at most; the font shrinks until the last line fits too.
    const maxWidth = cw / 2 - pad - textLeft;
    const text = school.toLocaleUpperCase('sl');
    const c = ctx as CanvasRenderingContext2D & { fontStretch?: string };
    let px = 28;
    let lines: string[];
    for (;;) {
      ctx.font = `600 ${px}px Archivo, sans-serif`;
      if ('fontStretch' in c) c.fontStretch = 'normal';
      lines = wrapLines(ctx, text, maxWidth, 2);
      if (lines.every((l) => ctx.measureText(l).width <= maxWidth) || px <= 16) break;
      px -= 2;
    }
    ctx.fillStyle = 'rgba(243,243,241,0.75)';
    ctx.textBaseline = 'middle';
    const lineH = px * 1.25;
    lines.forEach((line, i) => ctx.fillText(line, textLeft, 114 + (i - (lines.length - 1) / 2) * lineH));
    ctx.textBaseline = 'alphabetic';
  }

  ctx.font = `600 30px Archivo, sans-serif`;
  ctx.fillStyle = PAPER;
  ctx.fillText('ŠT.', -cw / 2 + pad, ch / 2 - pad);
  ctx.fillStyle = '#ffd400';
  ctx.fillText(number, -cw / 2 + pad + 56, ch / 2 - pad);
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'right';
  ctx.fillText(season, cw / 2 - pad, ch / 2 - pad);
  ctx.restore();

  // Footer.
  ctx.textAlign = 'left';
  ctx.fillStyle = PAPER;
  ctx.font = `600 36px Archivo, sans-serif`;
  ctx.fillText('@klubmariborskihstudentov', 80, H - 200);
  ctx.fillStyle = 'rgba(243,243,241,0.7)';
  ctx.font = `600 30px Archivo, sans-serif`;
  ctx.fillText('KLUB MARIBORSKIH ŠTUDENTOV · VETRINJSKA 30', 80, H - 140);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
}
