import { describe, expect, it } from 'vitest';
import { TokenSim, type TokenPointer } from './headerTokens';

const still: TokenPointer = { active: false, x: 0, y: 0, vx: 0, vy: 0 };

function setup() {
  const sim = new TokenSim([
    { radius: 10, upright: true },
    { radius: 9, upright: false },
    { radius: 9, upright: false },
  ]);
  sim.width = 600;
  sim.height = 150;
  const homes = [
    { x: 200, y: 40, z: 10 },
    { x: 320, y: 70, z: -15 },
    { x: 450, y: 100, z: 5 },
  ];
  homes.forEach((h, i) => {
    sim.setHome(i, h.x, h.y, h.z);
    sim.place(i, h.x, h.y, h.z);
    sim.show(i, true, true);
  });
  return { sim, homes };
}

/** Steps at 60 fps until the sim reports rest; returns the seconds it took. */
function settle(sim: TokenSim, pointer = still, max = 10) {
  for (let t = 0; t < max; t += 1 / 60) {
    sim.step(1 / 60, pointer);
    if (sim.resting()) return t;
  }
  return Infinity;
}

describe('TokenSim', () => {
  it('comes to a full stop after a push, so the header can stop rendering', () => {
    const { sim, homes } = setup();
    const push: TokenPointer = { active: true, x: homes[0].x - 20, y: homes[0].y, vx: 900, vy: 0 };
    for (let i = 0; i < 20; i++) sim.step(1 / 60, push);
    expect(sim.pos[0]).toBeGreaterThan(homes[0].x + 5);
    const t = settle(sim);
    expect(t).toBeLessThan(4);
    expect(sim.pos[0]).toBeCloseTo(homes[0].x, 0);
  });

  it('keeps tokens inside the canvas', () => {
    const { sim } = setup();
    sim.kick(1, 5000, -5000);
    for (let i = 0; i < 120; i++) {
      sim.step(1 / 60, still);
      expect(sim.pos[3]).toBeLessThanOrEqual(600 - 9 + 1e-3);
      expect(sim.pos[4]).toBeGreaterThanOrEqual(9 - 1e-3);
    }
  });

  it('shrinks a hidden token to nothing and then rests', () => {
    const { sim } = setup();
    sim.show(2, false);
    expect(settle(sim)).toBeLessThan(2);
    expect(sim.scale[2]).toBe(0);
  });
});
