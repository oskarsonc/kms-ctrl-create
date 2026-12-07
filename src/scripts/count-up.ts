// Stat counters: numbers in [data-count] count up once, the first time they are mostly in view.
// The HTML holds the final number, so without JS or under reduced motion nothing changes.
import { gsap, prefersReducedMotion } from '../lib/motion';

export function countUp(root: ParentNode) {
  const items = [...root.querySelectorAll<HTMLElement>('[data-count]')];
  if (!items.length || prefersReducedMotion()) return () => {};
  const tweens: gsap.core.Tween[] = [];
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        const el = entry.target as HTMLElement;
        const end = Number(el.dataset.count);
        const value = { n: 0 };
        tweens.push(
          gsap.to(value, {
            n: end,
            duration: 1.6,
            ease: 'expo.out',
            onUpdate: () => (el.textContent = String(Math.round(value.n))),
          }),
        );
      });
    },
    { threshold: 0.6 },
  );
  items.forEach((el) => {
    el.textContent = '0';
    io.observe(el);
  });
  return () => {
    io.disconnect();
    tweens.forEach((t) => t.kill());
    items.forEach((el) => (el.textContent = el.dataset.count ?? ''));
  };
}
