// Spring and collision step for the few tokens that burst out of the header logo. Units are CSS
// pixels of the header canvas, y down. Nothing here moves on its own: the tokens come to a full
// stop, so the header can stop rendering (`resting`).

export interface TokenSpec {
  radius: number;
  /** Letters turn back to face the viewer, so they stay readable. */
  upright: boolean;
}

export interface TokenPointer {
  active: boolean;
  x: number;
  y: number;
  /** Pixels per second. */
  vx: number;
  vy: number;
}

const K = 10; // spring toward home, 1/s^2
const C = 3.4; // damping, 1/s: one small overshoot, then rest
const PUSH_RADIUS = 72;
const PUSH = 2600; // px/s^2 at the pointer
const DRAG_COUPLING = 9;
const RESTITUTION = 0.45;
const SPIN_DAMP = 2.2;
const UPRIGHT = 18;
const UPRIGHT_DAMP = 5;
const SCALE_IN = 16;
const SCALE_OUT = 6;

export class TokenSim {
  readonly n: number;
  readonly pos: Float32Array;
  readonly vel: Float32Array;
  readonly home: Float32Array;
  readonly quat: Float32Array;
  readonly spin: Float32Array;
  readonly scale: Float32Array;
  readonly target: Float32Array;
  width = 1;
  height = 1;

  constructor(readonly specs: TokenSpec[], seed = 5) {
    const n = (this.n = specs.length);
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.home = new Float32Array(n * 3);
    this.quat = new Float32Array(n * 4);
    this.spin = new Float32Array(n * 3);
    this.scale = new Float32Array(n);
    this.target = new Float32Array(n);
    const rand = mulberry32(seed);
    specs.forEach((s, i) => {
      const t = s.upright ? 0.2 : 1;
      setQuat(this.quat, i, (rand() - 0.5) * t, (rand() - 0.5) * t, (rand() - 0.5) * 0.6 * t, 1);
    });
  }

  setHome(i: number, x: number, y: number, z: number) {
    this.home[i * 3] = x;
    this.home[i * 3 + 1] = y;
    this.home[i * 3 + 2] = z;
  }

  place(i: number, x: number, y: number, z: number) {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel.fill(0, i * 3, i * 3 + 3);
  }

  /** Shows or hides a token; it grows from or shrinks to nothing. */
  show(i: number, on: boolean, instant = false) {
    this.target[i] = on ? 1 : 0;
    if (instant) this.scale[i] = this.target[i];
  }

  kick(i: number, vx: number, vy: number, vz = 0) {
    this.vel[i * 3] += vx;
    this.vel[i * 3 + 1] += vy;
    this.vel[i * 3 + 2] += vz;
    this.spin[i * 3] += vy * 0.02;
    this.spin[i * 3 + 1] += -vx * 0.02;
  }

  step(dt: number, pointer: TokenPointer) {
    const h = 1 / 120;
    let left = Math.min(dt, 1 / 20);
    while (left > 1e-6) {
      const s = Math.min(h, left);
      this.sub(s, pointer);
      left -= s;
    }
  }

  private live(i: number) {
    return this.scale[i] > 0 || this.target[i] > 0;
  }

  private sub(dt: number, p: TokenPointer) {
    const { pos, vel, home, n } = this;
    for (let i = 0; i < n; i++) {
      const goal = this.target[i];
      this.scale[i] += (goal - this.scale[i]) * (1 - Math.exp(-(goal > this.scale[i] ? SCALE_IN : SCALE_OUT) * dt));
      if (Math.abs(goal - this.scale[i]) < 0.004) this.scale[i] = goal;
      if (!this.live(i)) continue;
      const o = i * 3;
      for (let a = 0; a < 3; a++) vel[o + a] += (K * (home[o + a] - pos[o + a]) - C * vel[o + a]) * dt;
      if (p.active) {
        const dx = pos[o] - p.x;
        const dy = pos[o + 1] - p.y;
        const d = Math.hypot(dx, dy);
        if (d < PUSH_RADIUS && d > 1e-3) {
          const f = 1 - d / PUSH_RADIUS;
          const push = PUSH * f * f * dt;
          vel[o] += (dx / d) * push + p.vx * DRAG_COUPLING * f * dt;
          vel[o + 1] += (dy / d) * push + p.vy * DRAG_COUPLING * f * dt;
          this.spin[o] += (dy / d) * f * 60 * dt;
          this.spin[o + 1] += (-dx / d) * f * 60 * dt;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (!this.live(i)) continue;
      const o = i * 3;
      pos[o] += vel[o] * dt;
      pos[o + 1] += vel[o + 1] * dt;
      pos[o + 2] += vel[o + 2] * dt;
    }
    this.collide();
    for (let i = 0; i < n; i++) {
      if (!this.live(i)) continue;
      const r = this.specs[i].radius;
      this.wall(i * 3, r, this.width - r);
      this.wall(i * 3 + 1, r, this.height - r);
      this.wall(i * 3 + 2, -40, 40);
      this.turn(i, dt);
    }
  }

  private collide() {
    const { pos, vel, n, specs } = this;
    for (let i = 0; i < n; i++) {
      if (this.scale[i] < 0.4) continue;
      for (let j = i + 1; j < n; j++) {
        if (this.scale[j] < 0.4) continue;
        const a = i * 3;
        const b = j * 3;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const min = specs[i].radius + specs[j].radius;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d, nz = dz / d;
        const pen = (min - d) / 2;
        pos[a] -= nx * pen; pos[a + 1] -= ny * pen; pos[a + 2] -= nz * pen;
        pos[b] += nx * pen; pos[b + 1] += ny * pen; pos[b + 2] += nz * pen;
        const rv = (vel[b] - vel[a]) * nx + (vel[b + 1] - vel[a + 1]) * ny + (vel[b + 2] - vel[a + 2]) * nz;
        if (rv >= 0) continue;
        const imp = (-(1 + RESTITUTION) * rv) / 2;
        vel[a] -= nx * imp; vel[a + 1] -= ny * imp; vel[a + 2] -= nz * imp;
        vel[b] += nx * imp; vel[b + 1] += ny * imp; vel[b + 2] += nz * imp;
      }
    }
  }

  private wall(k: number, min: number, max: number) {
    const { pos, vel } = this;
    if (pos[k] > max) {
      pos[k] = max;
      if (vel[k] > 0) vel[k] *= -RESTITUTION;
    } else if (pos[k] < min) {
      pos[k] = min;
      if (vel[k] < 0) vel[k] *= -RESTITUTION;
    }
  }

  private turn(i: number, dt: number) {
    const o = i * 3;
    const q = i * 4;
    const { spin, quat } = this;
    const damp = Math.exp(-(this.specs[i].upright ? UPRIGHT_DAMP : SPIN_DAMP) * dt);
    const [x, y, z, w] = [quat[q], quat[q + 1], quat[q + 2], quat[q + 3]];
    if (this.specs[i].upright) {
      // Small-angle rotation vector of the orientation is about 2 * (x, y, z).
      const sgn = w < 0 ? -2 : 2;
      spin[o] -= UPRIGHT * sgn * x * dt;
      spin[o + 1] -= UPRIGHT * sgn * y * dt;
      spin[o + 2] -= UPRIGHT * sgn * z * dt;
    }
    for (let a = 0; a < 3; a++) spin[o + a] = clamp(spin[o + a] * damp, -14, 14);
    const wx = spin[o] * 0.5 * dt, wy = spin[o + 1] * 0.5 * dt, wz = spin[o + 2] * 0.5 * dt;
    setQuat(quat, i, x + wx * w + wy * z - wz * y, y + wy * w + wz * x - wx * z, z + wz * w + wx * y - wy * x, w - wx * x - wy * y - wz * z);
  }

  /** True when every token sits still at home (or is hidden). Then it snaps them exactly there. */
  resting(): boolean {
    const { pos, vel, home, spin } = this;
    for (let i = 0; i < this.n; i++) {
      if (this.scale[i] !== this.target[i]) return false;
      if (!this.live(i)) continue;
      const o = i * 3;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(vel[o + a]) > 3) return false;
        // Upright letters keep turning back to the front for a while after they stop.
        if (Math.abs(spin[o + a]) > 0.03) return false;
      }
    }
    for (let i = 0; i < this.n; i++) {
      if (!this.live(i)) continue;
      const o = i * 3;
      // A token held off home by a neighbour stays where it is.
      if (Math.hypot(home[o] - pos[o], home[o + 1] - pos[o + 1], home[o + 2] - pos[o + 2]) < 2) pos.set(home.subarray(o, o + 3), o);
      vel.fill(0, o, o + 3);
      spin.fill(0, o, o + 3);
    }
    return true;
  }
}

function setQuat(q: Float32Array, i: number, x: number, y: number, z: number, w: number) {
  const l = Math.hypot(x, y, z, w) || 1;
  q[i * 4] = x / l;
  q[i * 4 + 1] = y / l;
  q[i * 4 + 2] = z / l;
  q[i * 4 + 3] = w / l;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
