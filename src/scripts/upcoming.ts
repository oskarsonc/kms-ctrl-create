// Static pages choose the upcoming events at build time, which stays the no-JS view. The browser
// repeats the choice with its own clock, so a page built weeks ago never offers an event that has
// already ended, or a countdown stuck on "Zdaj!".

export interface NextItem {
  id: string;
  title: string;
  /** Readable date range, already formatted on the server. */
  when: string;
  /** Date tile parts on the Ljubljana clock: "petek", "11", "dec". */
  weekday: string;
  day: string;
  month: string;
  start: string;
  /** End, or the start when an event has no end. ISO strings. */
  ends: string;
  example: boolean;
}

const ended = (ends: string | undefined, now: number) => ends != null && Date.parse(ends) <= now;

/** Removes every element in `root` whose `data-ends` time has passed. Returns how many it removed. */
export function dropEnded(root: ParentNode, now = Date.now()): number {
  let removed = 0;
  root.querySelectorAll<HTMLElement>('[data-ends]').forEach((el) => {
    if (!ended(el.dataset.ends, now)) return;
    el.remove();
    removed++;
  });
  return removed;
}

/**
 * Shows the first event in a [data-next-event] panel's list that has not ended, and hides the
 * panel when none is left. Returns the shown event's id.
 */
export function fillNext(panel: HTMLElement, now = Date.now()): string | null {
  const list = JSON.parse(panel.querySelector('[data-next-list]')?.textContent || '[]') as NextItem[];
  const next = list.find((e) => !ended(e.ends, now));
  panel.hidden = !next;
  if (!next || panel.dataset.nextId === next.id) return next?.id ?? null;

  panel.dataset.nextId = next.id;
  panel.querySelectorAll<HTMLAnchorElement>('[data-next-link]').forEach((a) => (a.href = `/dogodki/${next.id}`));
  const title = panel.querySelector('[data-next-title]');
  if (title) title.textContent = next.title;
  const when = panel.querySelector('[data-next-when]');
  if (when) when.textContent = next.when;
  for (const key of ['weekday', 'day', 'month'] as const) {
    const el = panel.querySelector(`[data-next-${key}]`);
    if (el) el.textContent = next[key];
  }
  const example = panel.querySelector<HTMLElement>('[data-next-example]');
  if (example) example.hidden = !next.example;
  panel.querySelector<HTMLElement>('[data-countdown]')?.setAttribute('data-countdown', next.start);
  return next.id;
}
