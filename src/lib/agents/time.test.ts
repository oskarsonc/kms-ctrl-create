import { expect, it } from 'vitest';
import { eventTimes } from './time';

it('exports Ljubljana ISO offsets and Slovenian dates across DST and day boundaries', () => {
  const winter = eventTimes(new Date('2027-02-06T05:30:00Z'), new Date('2027-02-06T18:00:00Z'));
  expect(winter.start).toBe('2027-02-06T06:30:00+01:00');
  expect(winter.end).toBe('2027-02-06T19:00:00+01:00');
  expect(winter.startLocal).toBe('sobota, 6. februar 2027, 06.30, Europe/Ljubljana');
  expect(winter.endLocal).toBe('sobota, 6. februar 2027, 19.00, Europe/Ljubljana');
  expect(winter.when).toBe('sobota, 6. februar 2027, 06.30–19.00, Europe/Ljubljana');
  expect(eventTimes(new Date('2027-03-28T00:30:00Z'), new Date('2027-03-28T01:30:00Z'))).toMatchObject({start:'2027-03-28T01:30:00+01:00',end:'2027-03-28T03:30:00+02:00'});
  expect(eventTimes(new Date('2027-07-01T23:00:00Z')).start).toBe('2027-07-02T01:00:00+02:00');
  expect(eventTimes(new Date('2027-07-01T23:00:00Z'))).not.toHaveProperty('end');
});
