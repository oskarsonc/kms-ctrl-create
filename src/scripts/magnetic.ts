// Magnetic hover for elements with [data-magnetic] (primary buttons): the button leans toward the
// cursor and its label leans a little further. Desktop mouse only, off under reduced motion.
import { gsap, isDesktopPointer, prefersReducedMotion } from '../lib/motion';

let active: HTMLElement | null = null;

function release(el: HTMLElement) {
  const inner = el.querySelector<HTMLElement>('.btn-inner');
  gsap.to([el, inner].filter(Boolean), { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)', overwrite: true });
}

function onMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !isDesktopPointer() || prefersReducedMotion()) return;
  const target = (event.target as Element | null)?.closest<HTMLElement>('[data-magnetic]') ?? null;
  if (target !== active) {
    if (active) release(active);
    active = target;
  }
  if (!target) return;
  const rect = target.getBoundingClientRect();
  // Measure from the resting center, not the moved one, so the pull does not chase itself.
  const cx = rect.left + rect.width / 2 - Number(gsap.getProperty(target, 'x'));
  const cy = rect.top + rect.height / 2 - Number(gsap.getProperty(target, 'y'));
  const dx = event.clientX - cx;
  const dy = event.clientY - cy;
  gsap.to(target, { x: dx * 0.3, y: dy * 0.4, duration: 0.45, ease: 'power3.out', overwrite: true });
  const inner = target.querySelector('.btn-inner');
  if (inner) gsap.to(inner, { x: dx * 0.14, y: dy * 0.18, duration: 0.45, ease: 'power3.out', overwrite: true });
}

let started = false;
export function initMagnetic() {
  if (started) return;
  started = true;
  document.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    if (active) release(active);
    active = null;
  });
  document.addEventListener('astro:before-swap', () => (active = null));
}
