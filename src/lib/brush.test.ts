import { describe, expect, it } from 'vitest';
import { spiralBrush } from './brush';

function parse(d: string) {
  return [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
}

function distanceToSegment(px: number, py: number, [ax, ay]: readonly number[], [bx, by]: readonly number[]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

describe('spiralBrush', () => {
  it.each([
    [1440, 900],
    [1920, 1080],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 640],
    [844, 390],
  ])('covers a %i x %i screen when fully drawn', (width, height) => {
    const { strandWidth, paths } = spiralBrush(width, height);
    const lines = paths.map(parse);
    const reach = strandWidth / 2 - 1;
    const gaps: string[] = [];
    for (let y = 0; y <= height; y += 6) {
      for (let x = 0; x <= width; x += 6) {
        const covered = lines.some((pts) => pts.some((p, i) => i > 0 && distanceToSegment(x, y, pts[i - 1], p) <= reach));
        if (!covered) gaps.push(`${x},${y}`);
      }
    }
    expect(gaps.slice(0, 10)).toEqual([]);
  });
});
