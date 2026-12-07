// Runs `start` once `el` is within about one screen of the viewport, so code for sections far down
// the page is not fetched during the first load. Returns a function that cancels it.
export function whenNear(el: Element, start: () => void, margin = '100% 0px') {
  let done = false;
  const io = new IntersectionObserver(
    (entries) => {
      if (done || !entries.some((e) => e.isIntersecting)) return;
      done = true;
      io.disconnect();
      start();
    },
    { rootMargin: margin },
  );
  io.observe(el);
  return () => {
    done = true;
    io.disconnect();
  };
}
