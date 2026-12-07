// Page transition for ClientRouter navigations (overlay markup in RouteTransition.astro).
//   cover:  the brush spirals in from the edges while the next page loads in parallel
//   stamp:  a sticker with the destination's name pops in once the screen is nearly covered
//   reveal: after the swap the sticker flicks away and the brush unwinds from the centre outward
// A slow network only makes the covered hold longer. Back and forward get a short version with no
// sticker: the visitor already knows the page, and repeated presses must not feel slow.
// Only stroke-dashoffset, transform and opacity animate.
import { spiralBrush } from './brush';

const EASE_DRAW = 'cubic-bezier(0.55, 0, 0.3, 1)';
const EASE_ERASE = 'cubic-bezier(0.6, 0, 0.4, 1)';
const FULL = { cover: 400, hold: 150, reveal: 420, lag: 0.6 };
const QUICK = { cover: 230, hold: 0, reveal: 270, lag: 0.4 };
type Timing = typeof FULL;

const SECTION_STAMPS: Record<string, string> = {
  dogodki: 'Dogodki',
  'o-nas': 'O nas',
  clanstvo: 'Članstvo',
  priloznosti: 'Priložnosti',
  novice: 'Novice',
  'kje-smo': 'Kje smo',
  'za-agente': 'Za AI agente',
  projekti: 'Projekti',
};
const DETAIL_STAMPS: Record<string, string> = { dogodki: 'Dogodek', novice: 'Novica', projekti: 'Projekt' };
// Short function words set in the thin cut, as in the site's mixed headlines ("V MARIBORU").
const THIN_WORDS = new Set(['o', 'za', 'v', 'in', 'na', 's', 'z', 'iz', 'do', 'po', 'pri', 'ob', 'k', 'od', 'ter', 'je', 'se', 'the', 'a', '&', '–', '-']);
const MAX_CHARS = 26;

const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

function shorten(text: string) {
  if (text.length <= MAX_CHARS) return text;
  // "Koncert v Pisarni: Praznični petek" -> "Koncert v Pisarni"
  const lead = text.split(/[:–|]/)[0].trim();
  if (lead.length >= 8 && lead.length <= MAX_CHARS) return lead;
  let out = '';
  for (const word of text.split(' ')) {
    if ((out + ' ' + word).trim().length > MAX_CHARS - 1) break;
    out = (out + ' ' + word).trim();
  }
  return `${(out || text.slice(0, MAX_CHARS - 1)).replace(/[,:;.–-]+$/, '')}…`;
}

/** The sticker text for a destination, or 'logo' for the home page. */
function stampFor(to: URL, source: Element | undefined, next: Document | null): string {
  const [section, slug] = to.pathname.split('/').filter(Boolean);
  if (!section) return 'logo';
  if (!slug && SECTION_STAMPS[section]) return SECTION_STAMPS[section];
  const title =
    clean(next?.querySelector('main h1')?.textContent) ||
    clean(source?.closest('article, li')?.querySelector('h2, h3, h4')?.textContent) ||
    DETAIL_STAMPS[section] ||
    clean(next?.title.split(' · ')[0]);
  return shorten(title);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function setupRouteTransition(reducedMotion: () => boolean) {
  const root = () => document.getElementById('route-transition');
  let run = 0;
  let pendingReveal: (() => void) | null = null;

  document.addEventListener('astro:before-preparation', (event) => {
    const el = root();
    if (!el || reducedMotion()) return;
    const quick = event.navigationType === 'traverse';
    const timing = quick ? QUICK : FULL;
    const load = event.loader;
    event.loader = async () => {
      const id = ++run;
      performance.mark('rt:start');
      let next: Document | null = null;
      const loading = load().then(() => {
        next = event.newDocument;
      });
      const paths = prepare(el);
      el.dataset.phase = 'cover';
      const covered = draw(paths, 1, 0, timing.cover, timing.lag, EASE_DRAW);
      if (!quick) {
        // Pop the sticker as the head of the brush closes on the centre.
        setTimeout(() => {
          if (id === run && el.dataset.phase === 'cover') showStamp(el, stampFor(event.to, event.sourceElement, next));
        }, timing.cover * 0.62);
      }
      await covered;
      performance.mark('rt:covered');
      await Promise.all([loading, wait(timing.hold)]);
      if (id !== run) return;
      pendingReveal = () => reveal(el, paths, timing, id);
    };
  });

  // Start the reveal after the new page's scripts ran, in the next frame, so their setup work does
  // not stall the first frames of the unwind. The timeout covers a page-load that never comes.
  let fallback = 0;
  document.addEventListener('astro:after-swap', () => {
    if (!pendingReveal) return;
    fallback = window.setTimeout(startReveal, 1200);
  });
  document.addEventListener('astro:page-load', () => requestAnimationFrame(startReveal));
  function startReveal() {
    clearTimeout(fallback);
    const go = pendingReveal;
    pendingReveal = null;
    go?.();
  }

  // The brush is drawn for the screen size at the time of each navigation.
  function prepare(el: HTMLElement) {
    const svg = el.querySelector('svg')!;
    const paths = [...svg.querySelectorAll('path')];
    const { innerWidth: w, innerHeight: h } = window;
    if (svg.dataset.size !== `${w}x${h}`) {
      const brush = spiralBrush(w, h, paths.length);
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      paths.forEach((p, i) => {
        p.setAttribute('d', brush.paths[i]);
        p.setAttribute('stroke-width', brush.strandWidth.toFixed(1));
      });
      svg.dataset.size = `${w}x${h}`;
    }
    return paths;
  }

  async function reveal(el: HTMLElement, paths: SVGPathElement[], timing: Timing, id: number) {
    performance.mark('rt:reveal');
    el.dataset.phase = 'reveal';
    hideStamp(el, timing.reveal);
    await draw(paths, 0, 1, timing.reveal, timing.lag * 0.7, EASE_ERASE);
    if (id !== run) return;
    el.dataset.phase = 'idle';
    performance.mark('rt:end');
    performance.measure('rt:total', 'rt:start', 'rt:end');
    document.dispatchEvent(new CustomEvent('kms:transition-end'));
  }
}

/**
 * Animates every strand's dash offset from `from` to `to` (1 = not drawn, 0 = drawn). A navigation that interrupts another starts from wherever the strands are.
 * The end state is written inline, so it survives the persisted element's move during the swap.
 */
async function draw(paths: SVGPathElement[], from: number, to: number, duration: number, lagScale: number, easing: string) {
  await Promise.all(
    paths.map((path) => {
      path.getAnimations().forEach((a) => {
        a.commitStyles();
        a.cancel();
      });
      const current = Number.parseFloat(path.style.strokeDashoffset);
      const start = Number.isFinite(current) ? current : from;
      const lag = (Number(path.dataset.lag) || 0) * lagScale;
      const anim = path.animate([{ strokeDashoffset: start }, { strokeDashoffset: to }], {
        duration: duration * Math.min(1, Math.abs(to - start) + 0.2),
        delay: lag,
        easing,
        fill: 'forwards',
      });
      return anim.finished.then(
        () => {
          path.style.strokeDashoffset = String(to);
          anim.cancel();
        },
        () => {},
      );
    }),
  );
}

function showStamp(el: HTMLElement, label: string) {
  const stamp = el.querySelector<HTMLElement>('[data-stamp]')!;
  const text = stamp.querySelector<HTMLElement>('[data-stamp-text]')!;
  const logo = stamp.querySelector<HTMLImageElement>('[data-stamp-logo]')!;
  const isLogo = label === 'logo';
  stamp.classList.toggle('is-logo', isLogo);
  logo.hidden = !isLogo;
  text.hidden = isLogo;
  text.replaceChildren(
    ...(isLogo ? [] : label.split(' ')).map((word, i) => {
      const span = document.createElement('span');
      span.className = THIN_WORDS.has(word.toLowerCase()) ? 'rt-thin' : 'rt-heavy';
      span.textContent = (i ? ' ' : '') + word;
      return span;
    }),
  );
  stamp.style.setProperty('--chars', String(Math.max(6, Math.min(label.length, MAX_CHARS) * (label.length > 13 ? 0.55 : 1))));
  stamp.getAnimations().forEach((a) => a.cancel());
  stamp.animate(
    [
      { opacity: 0, transform: 'scale(0.35) rotate(-16deg)' },
      { opacity: 1, transform: 'scale(1.1) rotate(-2deg)', offset: 0.6 },
      { opacity: 1, transform: 'scale(1) rotate(-4deg)' },
    ],
    { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' },
  );
}

function hideStamp(el: HTMLElement, duration: number) {
  const stamp = el.querySelector<HTMLElement>('[data-stamp]')!;
  if (!stamp.getAnimations().length) return;
  stamp.getAnimations().forEach((a) => a.cancel());
  stamp.animate(
    [
      { opacity: 1, transform: 'scale(1) rotate(-4deg)' },
      { opacity: 0, transform: 'scale(0.3) rotate(12deg)' },
    ],
    { duration: duration * 0.5, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' },
  ).finished.then(
    (a) => a.cancel(),
    () => {},
  );
}
