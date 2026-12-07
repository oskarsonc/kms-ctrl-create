import { expect, it } from 'vitest';
import ICAL from 'ical.js';
import { calendar, escapeText, foldLine } from './calendar';
import type { AgentEvent } from './model';
const event: AgentEvent = { slug: 'test', title: 'Š č ž, koncert; večer', summary: 'Prva\nDruga\\tretja', body: '', category: 'kultura', start: '2027-07-01T18:00:00Z', end: '2027-07-01T20:00:00Z', example: true, url: 'https://example.org/dogodki/test', calendarUrl: 'https://example.org/dogodki/test.ics', venue: { name: 'Pisarna', address: 'Maribor', lat: 46, lng: 15 } };
it('escapes text and folds Unicode within 75 octets including continuation space', () => {
  expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  const input = 'Š'.repeat(120); const folded = foldLine(input);
  expect(folded.replace(/\r\n /g,'')).toBe(input);
  for(const line of folded.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
});
it('round trips RFC 5545 with Ljubljana DST, stable UID, UTC stamp and CRLF', () => {
  const text = calendar([event],new Date('2026-11-08T10:00:00Z'));
  expect(text.replace(/\r\n/g,'')).not.toMatch(/[\r\n]/);
  const root = new ICAL.Component(ICAL.parse(text));
  const zone = root.getFirstSubcomponent('vtimezone')!;
  ICAL.TimezoneService.register(new ICAL.Timezone(zone));
  const parsed = new ICAL.Event(root.getFirstSubcomponent('vevent')!);
  expect(parsed.summary).toBe(event.title);
  expect(parsed.startDate.toJSDate().toISOString()).toBe(event.start.replace('Z','.000Z'));
  expect(parsed.startDate.zone.tzid).toBe('Europe/Ljubljana');
  expect(parsed.uid).toBe('test@kms-events');
  expect(text).toContain('DTSTAMP:20261108T100000Z');
  expect(text).toContain('DTSTART;TZID=Europe/Ljubljana:20270701T200000');
  expect(calendar([{...event,start:'2026-12-01T19:00:00Z'}])).toContain('DTSTART;TZID=Europe/Ljubljana:20261201T200000');
});
