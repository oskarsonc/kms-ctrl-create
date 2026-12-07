// Momentum hover (Extrafazant, Hack Club): an item is pushed in the direction the mouse moved
// through it, spins a little and settles back. On touch screens a tap gives it a push instead.
import { gsap, isDesktopPointer, prefersReducedMotion } from '../lib/motion';
import { whenNear } from './when-near';

// InertiaPlugin is fetched the first time a set of items comes near the viewport.
let plugin: Promise<unknown> | null = null;
const loadPlugin = () =>
  (plugin ??= import('gsap/InertiaPlugin').then(({ InertiaPlugin }) => gsap.registerPlugin(InertiaPlugin)));

interface Options {
  /** Velocity multiplier for the mouse movement. */
  strength?: number;
  /** Largest extra rotation in degrees. */
  spin?: number;
}

export function inertiaHover(items: HTMLElement[], { strength = 28, spin = 22 }: Options = {}) {
  if (prefersReducedMotion() || !items.length) return () => {};
  let lastX = 0;
  let lastY = 0;
  let dx = 0;
  let dy = 0;

  const push = (el: HTMLElement, vx: number, vy: number) => {
    if (!ready || gsap.isTweening(el)) return;
    const tl = gsap.timeline({ onComplete: () => void tl.kill() });
    tl.to(el, { inertia: { x: { velocity: vx, end: 0 }, y: { velocity: vy, end: 0 } } }).fromTo(
      el,
      { rotate: 0 },
      { rotate: gsap.utils.random(-spin, spin), duration: 0.42, yoyo: true, repeat: 1, ease: 'power1.inOut' },
      '<',
    );
  };

  let ready = false;
  const stopNear = whenNear(items[0], () => void loadPlugin().then(() => (ready = true)));

  const onMove = (event: PointerEvent) => {
    dx = event.clientX - lastX;
    dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
  };
  const onEnter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !isDesktopPointer()) return;
    push(event.currentTarget as HTMLElement, dx * strength, dy * strength);
  };
  const onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') return;
    const angle = Math.random() * Math.PI * 2;
    push(event.currentTarget as HTMLElement, Math.cos(angle) * 700, Math.sin(angle) * 700 - 300);
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  items.forEach((el) => {
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerdown', onDown);
  });
  return () => {
    stopNear();
    window.removeEventListener('pointermove', onMove);
    items.forEach((el) => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerdown', onDown);
    });
    gsap.killTweensOf(items);
    gsap.set(items, { x: 0, y: 0, rotate: 0 });
  };
}
