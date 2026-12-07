// Builds the Maribor map meshes from the OSM data in maribor.bin: one merged geometry per material,
// with vertex colors, so the whole town is a handful of draw calls.
import { BufferGeometry, Color, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { ROOF, type MapData, type Polygon } from './dioramaData';
import { LANDMARKS, MAP } from './dioramaMap';

export const S = MAP.scale;
/** The Drava sits this far below the streets (m). */
export const WATER_DEPTH = 4;

export const PALETTE = {
  ground: '#e7e4dc',
  street: '#ffffff',
  paving: '#f4f0e7',
  grass: '#cfe1bf',
  wood: '#bad5a8',
  pitch: '#d9e9cc',
  bank: '#cfcabe',
  water: '#8fbfe0',
  building: '#eceae5',
  deck: '#f2f0ea',
  tree: ['#a6c78f', '#b4d19c', '#98bd84', '#bcd6a6'],
} as const;

const tmp = new Color();
const linear = (hex: string) => tmp.set(hex).toArray() as [number, number, number];

/** Collects non-indexed triangles with a normal and a color per vertex. */
class Mesh {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];

  /** Adds a triangle facing `n` (flipped if needed). Points are [x, y, z] in scene units. */
  tri(a: number[], b: number[], c: number[], n: number[], ca: number[], cb = ca, cc = ca) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * n[0] + gy * n[1] + gz * n[2] < 0) [b, c, cb, cc] = [c, b, cc, cb];
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.nor.push(n[0], n[1], n[2]);
    this.col.push(...ca, ...cb, ...cc);
  }

  /** A triangle with its own face normal (for sloped roofs). */
  face(a: number[], b: number[], c: number[], color: number[], up = true) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    if (up && ny < 0) (nx = -nx), (ny = -ny), (nz = -nz);
    this.tri(a, b, c, [nx / l, ny / l, nz / l], color);
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// --- Polygon helpers (metres) -------------------------------------------------------------------
const signedArea = (r: Float32Array) => {
  let a = 0;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
  return a / 2;
};
/**
 * Outline clockwise on the map (x right, z down), holes counter-clockwise: walls then face out
 * with (dz, -dx).
 */
function orient(poly: Polygon): Polygon {
  return poly.map((r, i) => {
    const cw = signedArea(r) > 0;
    if ((i === 0) === cw) return r;
    const out = new Float32Array(r.length);
    const n = r.length / 2;
    for (let k = 0; k < n; k++) (out[k * 2] = r[(n - 1 - k) * 2]), (out[k * 2 + 1] = r[(n - 1 - k) * 2 + 1]);
    return out;
  });
}
const vec2s = (r: Float32Array) => Array.from({ length: r.length / 2 }, (_, i) => new Vector2(r[i * 2], r[i * 2 + 1]));

/** Triangulates a polygon (plus optional Steiner points); returns points and index triples. */
function triangulate(poly: Polygon, steiner: Vector2[] = []) {
  const contour = vec2s(poly[0]);
  const holes = poly.slice(1).map(vec2s);
  // ShapeUtils passes every hole to earcut; a one-point hole is a Steiner point.
  const faces = ShapeUtils.triangulateShape(contour, [...holes, ...steiner.map((p) => [p])]);
  return { points: [...contour, ...holes.flat(), ...steiner], faces };
}

function distanceToEdges(p: Vector2, poly: Polygon) {
  let best = Infinity;
  for (const r of poly) {
    const n = r.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1];
      const dx = bx - ax, dz = bz - az;
      const l = dx * dx + dz * dz;
      const t = l ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - az) * dz) / l)) : 0;
      best = Math.min(best, Math.hypot(p.x - ax - t * dx, p.y - az - t * dz));
    }
  }
  return best;
}
function inside(x: number, z: number, r: Float32Array) {
  let c = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
  }
  return c;
}

// --- Buildings ----------------------------------------------------------------------------------
function addBuilding(mesh: Mesh, b: MapData['buildings'][number], base: number[], rand: () => number) {
  const poly = orient(b.poly);
  const top = b.height * S;
  const bottom = b.minHeight * S;
  const roofH = Math.min(b.roofHeight, b.height - b.minHeight) * S;
  const pitched = b.roof !== ROOF.flat && roofH > 0;
  const eave = pitched ? top - roofH : top;

  // Height of the roof surface at a point, for flat, skillion and pitched roofs.
  let roofAt: (x: number, z: number) => number = () => top;
  const steiner: Vector2[] = [];
  if (pitched && b.roof === ROOF.skillion) {
    const a = (b.roofDir * Math.PI) / 180;
    const dx = Math.sin(a), dz = -Math.cos(a);
    const r = poly[0];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < r.length; i += 2) {
      const p = r[i] * dx + r[i + 1] * dz;
      lo = Math.min(lo, p);
      hi = Math.max(hi, p);
    }
    roofAt = (x, z) => top - roofH * ((x * dx + z * dz - lo) / (hi - lo || 1));
  } else if (pitched && b.roof === ROOF.pitched) {
    // A hipped roof over any footprint: the roof rises with the distance to the nearest wall.
    const r = poly[0];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < r.length; i += 2) {
      minX = Math.min(minX, r[i]), maxX = Math.max(maxX, r[i]);
      minZ = Math.min(minZ, r[i + 1]), maxZ = Math.max(maxZ, r[i + 1]);
    }
    const step = Math.max(1.2, Math.min(maxX - minX, maxZ - minZ) / 10);
    let dMax = 0;
    for (let x = minX + step / 2; x < maxX; x += step) {
      for (let z = minZ + step / 2; z < maxZ; z += step) {
        if (!inside(x, z, r) || poly.slice(1).some((h) => inside(x, z, h))) continue;
        const p = new Vector2(x, z);
        const d = distanceToEdges(p, poly);
        if (d < step * 0.3) continue;
        steiner.push(p);
        dMax = Math.max(dMax, d);
      }
    }
    const dm = dMax || 1;
    roofAt = (x, z) => eave + roofH * Math.min(1, distanceToEdges(new Vector2(x, z), poly) / dm);
  }

  // Walls, darker at the foot for a soft contact-shadow look.
  const shade = bottom === 0 ? 0.8 : 0.92;
  const foot = base.map((c) => c * shade);
  for (const r of poly) {
    const n = r.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
      const dx = bx - ax, dz = bz - az;
      const l = Math.hypot(dx, dz);
      if (l < 1e-3) continue;
      const nn = [dz / l, 0, -dx / l];
      const ta = b.roof === ROOF.skillion ? roofAt(ax, az) : eave;
      const tb = b.roof === ROOF.skillion ? roofAt(bx, bz) : eave;
      const A0 = [ax * S, bottom, az * S], B0 = [bx * S, bottom, bz * S];
      const A1 = [ax * S, ta, az * S], B1 = [bx * S, tb, bz * S];
      mesh.tri(A0, B0, B1, nn, foot, foot, base);
      mesh.tri(A0, B1, A1, nn, foot, base, base);
    }
  }

  // Roof.
  const roofColor = b.kind ? base.map((c) => c * 0.9) : base.map((c) => Math.min(1, c * (1.02 + rand() * 0.02)));
  if (pitched && b.roof === ROOF.pyramid) {
    const r = poly[0];
    const n = r.length / 2;
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) (cx += r[i * 2]), (cz += r[i * 2 + 1]);
    const apex = [(cx / n) * S, top, (cz / n) * S];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      mesh.face([r[i * 2] * S, eave, r[i * 2 + 1] * S], [r[j * 2] * S, eave, r[j * 2 + 1] * S], apex, roofColor);
    }
    return;
  }
  if (pitched && b.roof === ROOF.hipped) {
    // A four-corner box: a ridge along the long axis and four flat faces.
    const r = poly[0];
    const corner = (i: number) => [r[(i % 4) * 2], r[(i % 4) * 2 + 1]];
    const side = (i: number) => Math.hypot(corner(i + 1)[0] - corner(i)[0], corner(i + 1)[1] - corner(i)[1]);
    // Start on a short side, so the sides run short, long, short, long.
    const first = side(0) <= side(1) ? 0 : 1;
    const [c0, c1, c2, c3] = [0, 1, 2, 3].map((i) => corner(i + first));
    const inset = Math.min(0.5, side(first) / 2 / (side(first + 1) || 1));
    const m0 = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2], m1 = [(c2[0] + c3[0]) / 2, (c2[1] + c3[1]) / 2];
    const ridge = (t: number) => [(m0[0] + (m1[0] - m0[0]) * t) * S, top, (m0[1] + (m1[1] - m0[1]) * t) * S];
    const r0 = ridge(inset), r1 = ridge(1 - inset);
    const [A, B, C, D] = [c0, c1, c2, c3].map((p) => [p[0] * S, eave, p[1] * S]);
    mesh.face(A, B, r0, roofColor);
    mesh.face(C, D, r1, roofColor);
    mesh.face(B, C, r1, roofColor);
    mesh.face(B, r1, r0, roofColor);
    mesh.face(D, A, r0, roofColor);
    mesh.face(D, r0, r1, roofColor);
    return;
  }
  const { points, faces } = triangulate(poly, steiner);
  const ys = points.map((p) => (pitched ? roofAt(p.x, p.y) : top));
  // Outline points sit on the eave of a pitched roof.
  if (b.roof === ROOF.pitched) {
    const outline = poly.reduce((s, r) => s + r.length / 2, 0);
    for (let i = 0; i < outline; i++) ys[i] = eave;
  }
  for (const [i, j, k] of faces) {
    const P = (q: number) => [points[q].x * S, ys[q], points[q].y * S];
    if (pitched) mesh.face(P(i), P(j), P(k), roofColor);
    else mesh.tri(P(i), P(j), P(k), [0, 1, 0], roofColor);
  }
}

// --- Flat layers ----------------------------------------------------------------------------------
function addFlat(mesh: Mesh, poly: Polygon, y: number, color: number[]) {
  const { points, faces } = triangulate(orient(poly));
  for (const [i, j, k] of faces) {
    const P = (q: number) => [points[q].x * S, y, points[q].y * S];
    mesh.tri(P(i), P(j), P(k), [0, 1, 0], color);
  }
}

/** A street as flat quads with round-ish joints. */
function addStreet(mesh: Mesh, pts: Float32Array, width: number, y: number, color: number[]) {
  const h = (width / 2) * S;
  const n = pts.length / 2;
  const up = [0, 1, 0];
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2] * S, az = pts[i * 2 + 1] * S, bx = pts[i * 2 + 2] * S, bz = pts[i * 2 + 3] * S;
    const dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    const ox = (-dz / l) * h, oz = (dx / l) * h;
    const a0 = [ax + ox, y, az + oz], a1 = [ax - ox, y, az - oz], b0 = [bx + ox, y, bz + oz], b1 = [bx - ox, y, bz - oz];
    mesh.tri(a0, a1, b1, up, color);
    mesh.tri(a0, b1, b0, up, color);
  }
  const seg = 8;
  for (let i = 0; i < n; i++) {
    const cx = pts[i * 2] * S, cz = pts[i * 2 + 1] * S;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, b = ((k + 1) / seg) * Math.PI * 2;
      mesh.tri([cx, y, cz], [cx + Math.cos(a) * h, y, cz + Math.sin(a) * h], [cx + Math.cos(b) * h, y, cz + Math.sin(b) * h], up, color);
    }
  }
}

/** A slab under a bridge street, from just above the water to the deck. */
function addDeck(mesh: Mesh, pts: Float32Array, width: number, color: number[]) {
  const n = pts.length / 2;
  const h = (width / 2 + 0.8) * S;
  const top = 0.5 * S, bottom = -1.4 * S;
  const under = color.map((c) => c * 0.82);
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2] * S, az = pts[i * 2 + 1] * S, bx = pts[i * 2 + 2] * S, bz = pts[i * 2 + 3] * S;
    const dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    const ox = (-dz / l) * h, oz = (dx / l) * h;
    for (const s of [1, -1]) {
      const nn = [(-dz / l) * s, 0, (dx / l) * s];
      const A0 = [ax + ox * s, bottom, az + oz * s], B0 = [bx + ox * s, bottom, bz + oz * s];
      const A1 = [ax + ox * s, top, az + oz * s], B1 = [bx + ox * s, top, bz + oz * s];
      mesh.tri(A0, B0, B1, nn, under, under, color);
      mesh.tri(A0, B1, A1, nn, under, color, color);
    }
    const t0 = [ax + ox, top, az + oz], t1 = [ax - ox, top, az - oz], t2 = [bx + ox, top, bz + oz], t3 = [bx - ox, top, bz - oz];
    mesh.tri(t0, t1, t3, [0, 1, 0], color);
    mesh.tri(t0, t3, t2, [0, 1, 0], color);
    const u0 = [ax + ox, bottom, az + oz], u1 = [ax - ox, bottom, az - oz], u2 = [bx + ox, bottom, bz + oz], u3 = [bx - ox, bottom, bz - oz];
    mesh.tri(u0, u1, u3, [0, -1, 0], under);
    mesh.tri(u0, u3, u2, [0, -1, 0], under);
  }
}

function ellipse(scale: number, seg = 128) {
  const r = new Float32Array(seg * 2);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    r[i * 2] = Math.cos(a) * MAP.radius.x * scale;
    r[i * 2 + 1] = Math.sin(a) * MAP.radius.z * scale;
  }
  return r;
}

export interface Diorama {
  ground: BufferGeometry;
  water: BufferGeometry;
  buildings: BufferGeometry;
  /** Tree positions in scene units: x, z, size, color index. */
  trees: Float32Array;
}

export function buildDiorama(data: MapData): Diorama {
  let seed = 11;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  // Ground: the map ellipse with the river cut out, then parks, squares and streets on top.
  const ground = new Mesh();
  const waterRings = data.water.map((p) => orient(p)[0]);
  addFlat(ground, [ellipse(1), ...waterRings], 0, linear(PALETTE.ground));
  const bank = linear(PALETTE.bank);
  const bankFoot = bank.map((c) => c * 0.82);
  const ell = (x: number, z: number) => Math.hypot(x / MAP.radius.x, z / MAP.radius.z);
  for (const r of waterRings) {
    const n = r.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
      // Skip where the river leaves the map.
      if (ell(ax, az) > 0.975 && ell(bx, bz) > 0.975) continue;
      const dx = bx - ax, dz = bz - az;
      const l = Math.hypot(dx, dz) || 1;
      // The ring is the outline of the water, so its outward side faces the land: flip it.
      const nn = [-dz / l, 0, dx / l];
      const y0 = -WATER_DEPTH * S;
      const A0 = [ax * S, y0, az * S], B0 = [bx * S, y0, bz * S], A1 = [ax * S, 0, az * S], B1 = [bx * S, 0, bz * S];
      ground.tri(A0, B0, B1, nn, bankFoot, bankFoot, bank);
      ground.tri(A0, B1, A1, nn, bankFoot, bank, bank);
    }
  }
  const greens = [linear(PALETTE.grass), linear(PALETTE.wood), linear(PALETTE.pitch)];
  for (const g of data.green) addFlat(ground, g.poly, 0.12 * S, greens[g.kind]);
  const paving = linear(PALETTE.paving);
  const street = linear(PALETTE.street);
  for (const p of data.paving) addFlat(ground, p.poly, (p.kind ? 0.25 : 0.18) * S, p.kind ? street : paving);
  for (const s of data.streets) addStreet(ground, s.pts, s.width, (s.bridge ? 0.55 : 0.25) * S, street);

  const water = new Mesh();
  for (const p of data.water) addFlat(water, p, -WATER_DEPTH * S * 0.85, [1, 1, 1]);

  // Buildings and bridge decks: one geometry, vertex colors.
  const buildings = new Mesh();
  const grey = linear(PALETTE.building);
  const accents = LANDMARKS.map((l) => linear(l.color));
  for (const b of data.buildings) {
    const v = 0.97 + rand() * 0.05;
    const base = b.kind ? accents[b.kind - 1] : grey.map((c) => Math.min(1, c * v));
    addBuilding(buildings, b, base, rand);
  }
  const deck = linear(PALETTE.deck);
  for (const s of data.streets) if (s.bridge) addDeck(buildings, s.pts, s.width, deck);

  const trees = new Float32Array((data.trees.length / 2) * 4);
  for (let i = 0; i < data.trees.length / 2; i++) {
    trees[i * 4] = data.trees[i * 2] * S;
    trees[i * 4 + 1] = data.trees[i * 2 + 1] * S;
    trees[i * 4 + 2] = (2.6 + rand() * 1.8) * S;
    trees[i * 4 + 3] = Math.floor(rand() * PALETTE.tree.length);
  }

  return { ground: ground.geometry(), water: water.geometry(), buildings: buildings.geometry(), trees };
}
