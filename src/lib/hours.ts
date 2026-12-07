/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface HoursRule {
  days: Weekday[];
  /** 'HH:MM', 24 h, Europe/Ljubljana. */
  open: string;
  close: string;
}

export type OpenState = 'open' | 'closing-soon' | 'closed';

export interface OpenStatus {
  state: OpenState;
  /** Closing time today, 'HH:MM', when open or closing soon. */
  until?: string;
  /** Next opening, when closed. */
  next?: { day: Weekday; time: string };
}

export const TIME_ZONE = 'Europe/Ljubljana';
export const CLOSING_SOON_MINUTES = 30;

const WEEKDAYS: Record<string, Weekday> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Weekday and minutes since midnight of `date` on the Ljubljana wall clock. */
export function ljubljanaClock(date: Date): { day: Weekday; minutes: number } {
  const parts = Object.fromEntries(partsFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return { day: WEEKDAYS[parts.weekday], minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

function rulesFor(hours: HoursRule[], day: Weekday) {
  return hours.filter((r) => r.days.includes(day)).sort((a, b) => toMinutes(a.open) - toMinutes(b.open));
}

/** Pure: whether the office is open at `now`, read on the Europe/Ljubljana clock. */
export function openStatus(hours: HoursRule[], now: Date): OpenStatus {
  const { day, minutes } = ljubljanaClock(now);

  for (const rule of rulesFor(hours, day)) {
    const open = toMinutes(rule.open);
    const close = toMinutes(rule.close);
    if (minutes >= open && minutes < close) {
      return { state: close - minutes <= CLOSING_SOON_MINUTES ? 'closing-soon' : 'open', until: rule.close };
    }
  }

  for (let offset = 0; offset <= 7; offset++) {
    const d = (((day - 1 + offset) % 7) + 1) as Weekday;
    const later = rulesFor(hours, d).find((r) => offset > 0 || toMinutes(r.open) > minutes);
    if (later) return { state: 'closed', next: { day: d, time: later.open } };
  }
  return { state: 'closed' };
}

const DAY_NAMES: Record<Weekday, string> = {
  1: 'ponedeljek',
  2: 'torek',
  3: 'sreda',
  4: 'četrtek',
  5: 'petek',
  6: 'sobota',
  7: 'nedelja',
};
// Accusative, as in "v ponedeljek", "v sredo".
const DAY_NAMES_ACC: Record<Weekday, string> = { ...DAY_NAMES, 3: 'sredo', 6: 'soboto' };

/** '07:30' -> '7.30', the Slovenian way to write a time. */
export const formatTime = (hhmm: string) => hhmm.replace(/^0/, '').replace(':', '.');

export const dayName = (d: Weekday) => DAY_NAMES[d];

/** "danes", "jutri" or "v ponedeljek": when the office opens next, seen from `now`. */
function openWhen(day: Weekday, now: Date): string {
  const today = ljubljanaClock(now).day;
  const tomorrow = ((today % 7) + 1) as Weekday;
  return day === today ? 'danes' : day === tomorrow ? 'jutri' : `v ${DAY_NAMES_ACC[day]}`;
}

/** The two lines of the door sign: one big word and a short line under it. */
export function statusSign(status: OpenStatus, now: Date): { word: string; line: string } {
  if (status.state === 'open') return { word: 'Odprto', line: `Pisarna do ${formatTime(status.until!)}` };
  if (status.state === 'closing-soon') {
    const left = Math.max(1, toMinutes(status.until!) - ljubljanaClock(now).minutes);
    return { word: `Še ${left} min`, line: `Zapremo ob ${formatTime(status.until!)}` };
  }
  if (!status.next) return { word: 'Zaprto', line: 'Pisarna KMŠ' };
  return { word: 'Zaprto', line: `Odpremo ${openWhen(status.next.day, now)} ob ${formatTime(status.next.time)}` };
}

/** Groups rules into lines like "ponedeljek–četrtek: 7.30–19.00". */
export function hoursLines(hours: HoursRule[]): { days: string; time: string }[] {
  return hours.map((r) => {
    const first = r.days[0];
    const last = r.days[r.days.length - 1];
    return {
      days: first === last ? DAY_NAMES[first] : `${DAY_NAMES[first]}–${DAY_NAMES[last]}`,
      time: `${formatTime(r.open)}–${formatTime(r.close)}`,
    };
  });
}
