import { describe, expect, it } from 'vitest';
import { dateTile, formatPrice } from './format';

describe('dateTile', () => {
  it('reads the Ljubljana clock', () => {
    // 23:30 UTC on 10 Dec is already 11 Dec in Ljubljana (CET, UTC+1).
    expect(dateTile(new Date('2026-12-10T23:30:00Z'))).toEqual({ weekday: 'petek', day: '11', month: 'dec' });
  });

  it('works in summer time', () => {
    expect(dateTile(new Date('2026-07-01T20:00:00Z'))).toEqual({ weekday: 'sreda', day: '1', month: 'jul' });
  });
});

describe('formatPrice', () => {
  it('names the members when only their price is known', () => {
    expect(formatPrice(8, undefined)).toBe('Člani: 8 €');
    expect(formatPrice(undefined, 5)).toBe('5 €');
    expect(formatPrice(0, 3)).toBe('Člani: brezplačno · Ostali: 3 €');
    expect(formatPrice(0, 0)).toBe('Vstop prost');
  });
});
