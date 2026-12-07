import { formatClock, formatDateRange, formatLongDate } from '../format';
import { TIME_ZONE } from '../hours';

const isoParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  timeZoneName: 'longOffset',
});
export function localIso(date: Date) {
  const p = Object.fromEntries(isoParts.formatToParts(date).map(p => [p.type, p.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${p.timeZoneName.replace('GMT', '')}`;
}
const readable = (date: Date) => `${formatLongDate(date)}, ${formatClock(date)}, ${TIME_ZONE}`;
export function eventTimes(start: Date, end?: Date) {
  return {
    start: localIso(start), startLocal: readable(start),
    ...(end && { end: localIso(end), endLocal: readable(end) }),
    when: `${formatDateRange(start, end)}, ${TIME_ZONE}`,
  };
}
