// Pure formatting helpers. Dates are always shown on the Europe/Ljubljana clock.
import type { Category, StickerColor } from '../data/taxonomy';
import { TIME_ZONE } from './hours';

export const CATEGORY_LABELS: Record<Category, string> = {
  zabava: 'Zabava',
  kultura: 'Kultura',
  izobrazevanje: 'Izobraževanje',
  sport: 'Šport',
  socialno: 'Socialno',
  potovanja: 'Potovanja',
};

export const STICKER_BG: Record<StickerColor, string> = {
  red: 'bg-red text-paper',
  pink: 'bg-pink text-ink',
  yellow: 'bg-yellow text-ink',
  blue: 'bg-blue text-paper',
  green: 'bg-green text-ink',
};

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('sl-SI', { timeZone: TIME_ZONE, ...opts });
const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = fmt({ day: 'numeric', month: 'numeric', year: 'numeric' });
const dayMonth = fmt({ day: 'numeric', month: 'short' });
const time = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "petek, 11. december 2026" */
export const formatLongDate = (d: Date) => longDate.format(d);
/** "11. 12. 2026" */
export const formatShortDate = (d: Date) => shortDate.format(d);
/** "11. dec." */
export const formatDayMonth = (d: Date) => dayMonth.format(d);
/** "20.00" */
export const formatClock = (d: Date) => time.format(d).replace(':', '.');

const dayNum = fmt({ day: 'numeric' });
const monthShort = fmt({ month: 'short' });
const weekdayLong = fmt({ weekday: 'long' });
/** The parts of a date tile: { weekday: "petek", day: "11", month: "dec" }. */
export const dateTile = (d: Date) => ({
  weekday: weekdayLong.format(d),
  day: dayNum.format(d).replace('.', ''),
  month: monthShort.format(d).replace('.', ''),
});

export function formatDateRange(start: Date, end?: Date): string {
  const head = `${formatLongDate(start)}, ${formatClock(start)}`;
  if (!end) return head;
  return formatShortDate(start) === formatShortDate(end)
    ? `${head}–${formatClock(end)}`
    : `${head} – ${formatLongDate(end)}, ${formatClock(end)}`;
}

/** Price line for an event. `undefined` means the price is not known. */
export function formatPrice(member?: number, other?: number): string | undefined {
  const eur = (n: number) => (n === 0 ? 'brezplačno' : `${n.toLocaleString('sl-SI')} €`);
  if (member === undefined && other === undefined) return undefined;
  if (member !== undefined && other !== undefined) {
    if (member === 0 && other === 0) return 'Vstop prost';
    return `Člani: ${eur(member)} · Ostali: ${eur(other)}`;
  }
  // Only a member price is known (other tickets at the door): say who it is for.
  if (member !== undefined) return `Člani: ${eur(member)}`;
  return eur(other!);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
