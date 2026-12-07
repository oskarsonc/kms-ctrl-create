import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeMap } from './dioramaData';
import { LANDMARKS, MAP } from './dioramaMap';
import { buildDiorama } from './dioramaModel';

const file = readFileSync(new URL('./maribor.bin', import.meta.url));
const data = decodeMap(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const ell = (x: number, z: number) => Math.hypot(x / MAP.radius.x, z / MAP.radius.z);

describe('maribor.bin', () => {
  it('has every landmark, in order, inside the solid part of the map', () => {
    expect(data.landmarks.map((l) => l.id)).toEqual(LANDMARKS.map((l) => l.id));
    for (const l of data.landmarks) expect(ell(l.x, l.z)).toBeLessThan(MAP.fadeFrom);
    for (const [i] of LANDMARKS.entries()) expect(data.buildings.some((b) => b.kind === i + 1)).toBe(true);
  });

  it('puts the pin on Vetrinjska ulica 30, north-east of Glavni trg', () => {
    // 46.5595685 N, 15.6480449 E is about 134 m east and 186 m north of the map origin.
    expect(data.pin.x).toBeCloseTo(133.8, 0);
    expect(data.pin.z).toBeCloseTo(-185.5, 0);
  });

  it('draws Pisarna as one four-corner block under the pin', () => {
    const blocks = data.buildings.filter((b) => b.kind === 1);
    expect(blocks.map((b) => b.poly.map((r) => r.length / 2))).toEqual([[4]]);
    const ring = blocks[0].poly[0];
    const xs = ring.filter((_, i) => i % 2 === 0), zs = ring.filter((_, i) => i % 2 === 1);
    // The block is turned by one degree only, so its bounds are its walls to within 2 m.
    expect(data.pin.x).toBeGreaterThan(Math.min(...xs) + 2);
    expect(data.pin.x).toBeLessThan(Math.max(...xs) - 2);
    expect(data.pin.z).toBeGreaterThan(Math.min(...zs) + 2);
    expect(data.pin.z).toBeLessThan(Math.max(...zs) - 2);
  });

  it('turns the walls of the Pisarna block outward, so the near ones are drawn', () => {
    const block = data.buildings.find((b) => b.kind === 1)!;
    const g = buildDiorama({ ...data, buildings: [block], streets: [] }).buildings;
    const pos = g.getAttribute('position').array;
    const nor = g.getAttribute('normal').array;
    const centre = [0, 0];
    for (let i = 0; i < pos.length; i += 3) (centre[0] += pos[i] / (pos.length / 3)), (centre[1] += pos[i + 2] / (pos.length / 3));
    let walls = 0;
    for (let t = 0; t < pos.length; t += 9) {
      if (nor[t + 1] !== 0) continue;
      walls++;
      const x = (pos[t] + pos[t + 3] + pos[t + 6]) / 3 - centre[0];
      const z = (pos[t + 2] + pos[t + 5] + pos[t + 8]) / 3 - centre[1];
      expect(nor[t] * x + nor[t + 2] * z).toBeGreaterThan(0);
      // The triangle winds counter-clockwise seen from its normal: three.js draws that side.
      const ux = pos[t + 3] - pos[t], uy = pos[t + 4] - pos[t + 1], uz = pos[t + 5] - pos[t + 2];
      const vx = pos[t + 6] - pos[t], vy = pos[t + 7] - pos[t + 1], vz = pos[t + 8] - pos[t + 2];
      expect((uy * vz - uz * vy) * nor[t] + (ux * vy - uy * vx) * nor[t + 2]).toBeGreaterThan(0);
    }
    expect(walls).toBe(8);
  });

  it('keeps the town inside the map ellipse and the Drava across it', () => {
    for (const b of data.buildings) {
      const r = b.poly[0];
      expect(ell(r[0], r[1])).toBeLessThan(1.1);
      expect(b.height).toBeGreaterThan(b.minHeight);
    }
    expect(data.water.length).toBeGreaterThan(0);
    const xs = data.water[0][0].filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(MAP.radius.x * 1.5);
    expect(data.streets.some((s) => s.bridge)).toBe(true);
  });

  it('builds closed, finite meshes', () => {
    const d = buildDiorama(data);
    for (const g of [d.ground, d.water, d.buildings]) {
      const pos = g.getAttribute('position').array;
      expect(pos.length % 9).toBe(0);
      expect(pos.every(Number.isFinite)).toBe(true);
    }
    expect(d.buildings.getAttribute('position').count).toBeGreaterThan(50_000);
    expect(d.trees.length / 4).toBe(data.trees.length / 2);
  });
});
