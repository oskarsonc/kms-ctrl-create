import { exampleNote, type AgentEvent } from './model';
export const escapeText = (text: string) => text.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
export function foldLine(line: string) {
  const lines: string[] = []; let current = ''; let bytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > 75) { lines.push(current); current = ' '; bytes = 1; }
    current += char; bytes += size;
  }
  lines.push(current); return lines.join('\r\n');
}
export function localDate(date: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Ljubljana', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(date));
  const p = Object.fromEntries(parts.map(p => [p.type,p.value]));
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
}
export function calendar(events: AgentEvent[], stamp = new Date()) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//KMS//Dogodki//SL','CALSCALE:GREGORIAN','METHOD:PUBLISH',
    'BEGIN:VTIMEZONE','TZID:Europe/Ljubljana','BEGIN:DAYLIGHT','DTSTART:19960331T020000','TZOFFSETFROM:+0100','TZOFFSETTO:+0200','TZNAME:CEST','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU','END:DAYLIGHT',
    'BEGIN:STANDARD','DTSTART:19961027T030000','TZOFFSETFROM:+0200','TZOFFSETTO:+0100','TZNAME:CET','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD','END:VTIMEZONE'];
  for (const e of events) lines.push('BEGIN:VEVENT',`UID:${escapeText(e.slug)}@kms-events`, `DTSTAMP:${stamp.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}`,
    `DTSTART;TZID=Europe/Ljubljana:${localDate(e.start)}`, ...(e.end ? [`DTEND;TZID=Europe/Ljubljana:${localDate(e.end)}`] : []),
    'STATUS:TENTATIVE',`SUMMARY:${escapeText(e.title)}`,`DESCRIPTION:${escapeText(`${e.example ? exampleNote+'\n' : ''}${e.summary}\n${e.url}`)}`,
    `LOCATION:${escapeText(`${e.venue.name}, ${e.venue.address}`)}`,`URL:${e.url}`,'END:VEVENT');
  return [...lines,'END:VCALENDAR'].map(foldLine).join('\r\n')+'\r\n';
}
