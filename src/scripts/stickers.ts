// Die-cut stickers made on the fly: the success burst of the forms and the footer cursor trail.
import { gsap, prefersReducedMotion } from '../lib/motion';

export const STICKER_WORDS = ['FTRGANO!', 'KMŠ', '✶', 'JUHU!', 'PISARNA', 'OD 1996', 'ČLAN!', 'DRAVA', '753', 'ŽUR!', 'MARIBOR', '♥'];
const COLORS = [
  ['var(--color-red)', 'var(--color-paper)'],
  ['var(--color-pink)', 'var(--color-ink)'],
  ['var(--color-yellow)', 'var(--color-ink)'],
  ['var(--color-blue)', 'var(--color-paper)'],
  ['var(--color-green)', 'var(--color-ink)'],
] as const;

let counter = 0;
/** One sticker element; the caller positions and animates it. */
export function makeSticker(word = STICKER_WORDS[counter % STICKER_WORDS.length]) {
  const [bg, fg] = COLORS[counter++ % COLORS.length];
  const el = document.createElement('span');
  el.className = 'fx-sticker';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = word;
  el.style.background = bg;
  el.style.color = fg;
  if (word.length <= 2) el.classList.add('fx-sticker--round');
  return el;
}

/** A burst of stickers from the center of `origin`, falling away under gravity. */
export function stickerBurst(origin: Element, count = 16) {
  if (prefersReducedMotion()) return;
  const box = origin.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const x0 = box.left + box.width / 2;
  const y0 = box.top + box.height / 2;
  const tl = gsap.timeline({ onComplete: () => layer.remove() });
  for (let i = 0; i < count; i++) {
    const el = makeSticker();
    layer.append(el);
    const angle = -Math.PI / 2 + gsap.utils.random(-1.25, 1.25);
    const power = gsap.utils.random(160, 360);
    const dx = Math.cos(angle) * power;
    const dy = Math.sin(angle) * power;
    const spin = gsap.utils.random(-50, 50);
    gsap.set(el, { x: x0, y: y0, xPercent: -50, yPercent: -50, scale: 0.2, rotate: spin * 0.3 });
    tl.to(el, { x: x0 + dx, y: y0 + dy, scale: gsap.utils.random(0.9, 1.25), rotate: spin, duration: 0.55, ease: 'power3.out' }, i * 0.012)
      .to(el, { y: `+=${gsap.utils.random(260, 480)}`, x: `+=${dx * 0.3}`, rotate: spin * 2, duration: 0.9, ease: 'power2.in' }, 0.5 + i * 0.012)
      .to(el, { autoAlpha: 0, duration: 0.3 }, 1.1 + i * 0.012);
  }
}
