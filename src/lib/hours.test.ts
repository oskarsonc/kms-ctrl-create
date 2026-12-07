import { describe, expect, it } from 'vitest';
import { hoursLines, openStatus, statusSign, type HoursRule } from './hours';

const HOURS: HoursRule[] = [
  { days: [1, 2, 3, 4], open: '07:30', close: '19:00' },
  { days: [5], open: '07:30', close: '15:00' },
];

// Times are given in UTC. In November Ljubljana is UTC+1 (CET).
describe('openStatus (winter, CET)', () => {
  it('Monday morning: open until 19:00', () => {
    const now = new Date('2026-11-09T08:00:00Z'); // Mon 09:00
    expect(openStatus(HOURS, now)).toEqual({ state: 'open', until: '19:00' });
    expect(statusSign(openStatus(HOURS, now), now).line).toBe('Pisarna do 19.00');
  });

  it('Friday 14:45: closing soon, closes at 15:00', () => {
    const now = new Date('2026-11-13T13:45:00Z'); // Fri 14:45
    expect(openStatus(HOURS, now)).toEqual({ state: 'closing-soon', until: '15:00' });
  });

  it('Friday 16:00: closed, opens Monday 07:30', () => {
    const now = new Date('2026-11-13T15:00:00Z'); // Fri 16:00
    expect(openStatus(HOURS, now)).toEqual({ state: 'closed', next: { day: 1, time: '07:30' } });
    expect(statusSign(openStatus(HOURS, now), now).line).toBe('Odpremo v ponedeljek ob 7.30');
  });

  it('Sunday: closed, opens tomorrow 07:30', () => {
    const now = new Date('2026-11-15T11:00:00Z'); // Sun 12:00
    expect(openStatus(HOURS, now)).toEqual({ state: 'closed', next: { day: 1, time: '07:30' } });
    expect(statusSign(openStatus(HOURS, now), now).line).toBe('Odpremo jutri ob 7.30');
  });

  it('Tuesday before opening: opens today', () => {
    const now = new Date('2026-11-10T05:00:00Z'); // Tue 06:00
    const status = openStatus(HOURS, now);
    expect(status).toEqual({ state: 'closed', next: { day: 2, time: '07:30' } });
    expect(statusSign(status, now).line).toBe('Odpremo danes ob 7.30');
  });

  it('closes exactly at the closing minute', () => {
    expect(openStatus(HOURS, new Date('2026-11-12T18:00:00Z')).state).toBe('closed'); // Thu 19:00
    expect(openStatus(HOURS, new Date('2026-11-12T17:59:00Z')).state).toBe('closing-soon'); // Thu 18:59
  });
});

// Summer time starts on Sunday 28 March 2027 at 02:00 CET -> 03:00 CEST.
describe('openStatus across the DST change weekend', () => {
  it('Friday before the change (CET, UTC+1): 07:30 local is 06:30Z', () => {
    expect(openStatus(HOURS, new Date('2027-03-26T06:29:00Z')).state).toBe('closed');
    expect(openStatus(HOURS, new Date('2027-03-26T06:30:00Z')).state).toBe('open');
  });

  it('Sunday of the change: closed, opens tomorrow', () => {
    const now = new Date('2027-03-28T01:30:00Z'); // 03:30 CEST, just after the jump
    expect(openStatus(HOURS, now)).toEqual({ state: 'closed', next: { day: 1, time: '07:30' } });
  });

  it('Monday after the change (CEST, UTC+2): 07:30 local is 05:30Z', () => {
    expect(openStatus(HOURS, new Date('2027-03-29T05:29:00Z')).state).toBe('closed');
    expect(openStatus(HOURS, new Date('2027-03-29T05:30:00Z'))).toEqual({ state: 'open', until: '19:00' });
    expect(openStatus(HOURS, new Date('2027-03-29T16:45:00Z')).state).toBe('closing-soon'); // 18:45 CEST
  });
});

describe('hoursLines', () => {
  it('formats day ranges and times in Slovenian', () => {
    expect(hoursLines(HOURS)).toEqual([
      { days: 'ponedeljek–četrtek', time: '7.30–19.00' },
      { days: 'petek', time: '7.30–15.00' },
    ]);
  });
});

describe('statusSign', () => {
  it('open: the word and the closing time', () => {
    const now = new Date('2026-11-09T08:00:00Z'); // Mon 09:00
    expect(statusSign(openStatus(HOURS, now), now)).toEqual({ word: 'Odprto', line: 'Pisarna do 19.00' });
  });

  it('closing soon: the minutes left', () => {
    const now = new Date('2026-11-13T13:45:00Z'); // Fri 14:45
    expect(statusSign(openStatus(HOURS, now), now)).toEqual({ word: 'Še 15 min', line: 'Zapremo ob 15.00' });
  });

  it('closed on Friday evening: opens on Monday', () => {
    const now = new Date('2026-11-13T15:00:00Z'); // Fri 16:00
    expect(statusSign(openStatus(HOURS, now), now)).toEqual({ word: 'Zaprto', line: 'Odpremo v ponedeljek ob 7.30' });
  });

  it('closed on a weekday evening: opens tomorrow', () => {
    const now = new Date('2026-11-10T20:00:00Z'); // Tue 21:00
    expect(statusSign(openStatus(HOURS, now), now)).toEqual({ word: 'Zaprto', line: 'Odpremo jutri ob 7.30' });
  });
});
