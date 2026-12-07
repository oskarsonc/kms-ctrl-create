import { describe, expect, it } from 'vitest';
import { FACULTIES } from './faculties';

describe('faculties', () => {
  it('has the 17 UM faculties and secondary school, with unique ids and short names', () => {
    expect(FACULTIES).toHaveLength(18);
    expect(new Set(FACULTIES.map((f) => f.id)).size).toBe(18);
    expect(new Set(FACULTIES.map((f) => f.short)).size).toBe(18);
  });
});
