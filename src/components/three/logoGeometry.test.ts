import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { BODY_HALF_DEPTH, buildLetterTokens, buildLogo, LOGO_HEIGHT, LOGO_WIDTH } from './logoGeometry';

// The header scene builds these from the baked outlines; they must not need a DOM.
function expectSound(geo: BufferGeometry) {
  const pos = geo.getAttribute('position').array;
  const nor = geo.getAttribute('normal').array;
  expect(pos.length).toBeGreaterThan(0);
  expect(Array.from(pos).every(Number.isFinite)).toBe(true);
  for (let i = 0; i < nor.length; i += 3 * 97) expect(Math.hypot(nor[i], nor[i + 1], nor[i + 2])).toBeCloseTo(1, 2);
}

describe('buildLogo', () => {
  const { body, letters } = buildLogo();

  it('builds the body and letters with finite positions and unit normals', () => {
    expectSound(body);
    expectSound(letters);
  });

  it('keeps the logo inside its declared size', () => {
    body.computeBoundingBox();
    const box = body.boundingBox!;
    expect(box.max.x - box.min.x).toBeCloseTo(LOGO_WIDTH, 1);
    expect(box.max.y - box.min.y).toBeLessThanOrEqual(LOGO_HEIGHT + 1e-3);
    expect(box.max.z).toBeCloseTo(BODY_HALF_DEPTH, 2);
  });
});

describe('buildLetterTokens', () => {
  it('builds K, m and š about the asked height', () => {
    const tokens = buildLetterTokens(0.34);
    expect(tokens).toHaveLength(3);
    for (const geo of tokens) {
      expectSound(geo);
      geo.computeBoundingBox();
      const box = geo.boundingBox!;
      expect(box.max.y - box.min.y).toBeLessThanOrEqual(0.34 + 0.01);
      expect(box.max.y - box.min.y).toBeGreaterThan(0.25);
    }
  });
});
