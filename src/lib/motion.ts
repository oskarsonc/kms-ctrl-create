// The one place that sets up GSAP, ScrollTrigger and Lenis. Base.astro imports it once per visit;
// it survives ClientRouter navigations. Page code uses `onPage()` to start effects and clean up.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { setupRouteTransition } from './route-transition';

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

const reducedQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const desktopQuery =
  typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)') : null;

export const prefersReducedMotion = () => reducedQuery?.matches ?? true;
/** Desktop with a mouse: the only place where smooth scroll and cursor effects run. */
export const isDesktopPointer = () => desktopQuery?.matches ?? false;

let lenis: Lenis | null = null;
export const getLenis = () => lenis;

function startLenis() {
  if (lenis || prefersReducedMotion() || !isDesktopPointer()) return;
  lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(lenisRaf);
  gsap.ticker.lagSmoothing(0);
  if (document.documentElement.classList.contains('is-loading')) {
    lenis.stop();
    document.addEventListener('kms:loader-reveal', () => lenis?.start(), { once: true });
  }
}

function stopLenis() {
  if (!lenis) return;
  gsap.ticker.remove(lenisRaf);
  lenis.destroy();
  lenis = null;
}

function lenisRaf(time: number) {
  lenis?.raf(time * 1000);
}

type Cleanup = void | (() => void);
const pageCallbacks = new Set<() => Cleanup>();
let cleanups: (() => void)[] = [];

/**
 * Runs `setup` on every page load (first load and each ClientRouter navigation).
 * Return a cleanup function; it runs before the next page swaps in.
 * Callbacks stay registered for the whole visit, so `setup` must return early when its elements
 * are not on the current page. Under reduced motion, check `prefersReducedMotion()` and keep the calm state.
 */
export function onPage(setup: () => Cleanup) {
  pageCallbacks.add(setup);
  // A page's module scripts run after the swap but before astro:page-load; onPageLoad runs them then.
  if (pageLoaded && !swapping) runOne(setup);
}

let pageLoaded = false;
let swapping = false;
const ranThisPage = new Set<() => Cleanup>();
function runOne(setup: () => Cleanup) {
  if (ranThisPage.has(setup)) return;
  ranThisPage.add(setup);
  try {
    const cleanup = setup();
    if (typeof cleanup === 'function') cleanups.push(cleanup);
  } catch (error) {
    // One broken effect must not stop the others; the page keeps its resting state.
    console.warn(error);
  }
}

function onPageLoad() {
  pageLoaded = true;
  swapping = false;
  startLenis();
  pageCallbacks.forEach(runOne);
  ScrollTrigger.refresh();
}

function onBeforeSwap() {
  swapping = true;
  cleanups.forEach((c) => c());
  cleanups = [];
  ranThisPage.clear();
  ScrollTrigger.getAll().forEach((t) => t.kill());
}

function onAfterSwap() {
  lenis?.scrollTo(0, { immediate: true, force: true });
  // ScrollTrigger.refresh() on page-load would put back the old page's scroll position
  // (clamped to the new page's bottom), so forget it and record the new top.
  ScrollTrigger.clearScrollMemory();
  ScrollTrigger.update();
}

let initialized = false;
export function initMotion() {
  if (initialized) return;
  initialized = true;
  // Tells inline scripts (the home loader) that this is a ClientRouter navigation, not a first load.
  (window as Window & { kmsBooted?: boolean }).kmsBooted = true;
  setupRouteTransition(prefersReducedMotion);
  document.addEventListener('astro:page-load', onPageLoad);
  document.addEventListener('astro:before-swap', onBeforeSwap);
  document.addEventListener('astro:after-swap', onAfterSwap);
  reducedQuery?.addEventListener('change', () => (prefersReducedMotion() ? stopLenis() : startLenis()));
  desktopQuery?.addEventListener('change', () => (isDesktopPointer() ? startLenis() : stopLenis()));
}
