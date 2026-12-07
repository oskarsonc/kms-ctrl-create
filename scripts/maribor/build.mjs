// Turns the saved Overpass response into the compact map file that the diorama loads:
// src/components/three/maribor.bin. No network.
//
//   node scripts/maribor/build.mjs [--svg out.svg]
//
// Format: a little-endian uint32 with the JSON header length, the JSON header, then a stream of
// zigzag varints. Coordinates are local metres / MAP.step, as deltas from the previous point.
// Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { LANDMARKS, MAP, PISARNA } from '../../src/components/three/dioramaMap.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const osm = JSON.parse(readFileSync(here('./overpass.json'), 'utf8'));
const svgOut = process.argv.includes('--svg') ? process.argv[process.argv.indexOf('--svg') + 1] : null;

// --- Projection -------------------------------------------------------------------------------
const lat0 = (MAP.origin.lat * Math.PI) / 180;
const M_LAT = 111132.92 - 559.82 * Math.cos(2 * lat0) + 1.175 * Math.cos(4 * lat0);
const M_LON = 111412.84 * Math.cos(lat0) - 93.5 * Math.cos(3 * lat0);
const project = (lat, lon) => [(lon - MAP.origin.lon) * M_LON, -(lat - MAP.origin.lat) * M_LAT];
const ell = ([x, z]) => Math.hypot(x / MAP.radius.x, z / MAP.radius.z);

// --- Geometry helpers -------------------------------------------------------------------------
const area = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a / 2;
};
const centroid = (r) => {
  let x = 0, z = 0;
  for (const p of r) (x += p[0]), (z += p[1]);
  return [x / r.length, z / r.length];
};
const inside = (p, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
/** A landmark's box as a ring: walls at the given distances (m) from the point `at`. */
function boxRing({ west, east, north, south, turn }, at) {
  const t = (turn * Math.PI) / 180;
  const cos = Math.cos(t), sin = Math.sin(t);
  return [[-west, -north], [-west, south], [east, south], [east, -north]].map(([x, z]) => [at[0] + x * cos - z * sin, at[1] + x * sin + z * cos]);
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(pts[i], pts[a], pts[b]);
      if (d > best) (best = d), (bi = i);
    }
    if (best > tol) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
/** Simplifies a closed ring (no repeated end point); keeps at least a triangle. */
function simplifyRing(r, tol) {
  if (r.length <= 4) return r;
  // Split at the point farthest from the first one so both halves are open polylines.
  let far = 0, fd = 0;
  r.forEach((p, i) => {
    const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]);
    if (d > fd) (fd = d), (far = i);
  });
  const a = simplify(r.slice(0, far + 1), tol);
  const b = simplify([...r.slice(far), r[0]], tol);
  const out = [...a, ...b.slice(1, -1)];
  return out.length >= 3 ? out : r;
}
/** Clips a polygon ring to the convex map ellipse (Sutherland-Hodgman). */
function clipToEllipse(ring, s) {
  const n = 96;
  const clip = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * MAP.radius.x * s, Math.sin(a) * MAP.radius.z * s];
  });
  let out = ring;
  for (let i = 0; i < n && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % n];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const input = out;
    out = [];
    for (let k = 0; k < input.length; k++) {
      const p = input[k], q = input[(k + 1) % input.length];
      const sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
  }
  return out;
}

// --- OSM access -------------------------------------------------------------------------------
const byKey = new Map(osm.elements.map((e) => [`${e.type[0]}${e.id}`, e]));
const toRing = (geom) => {
  const pts = geom.filter(Boolean).map((g) => project(g.lat, g.lon));
  if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
  return pts;
};
/** Joins member ways into closed rings by their end points. */
function assemble(ways) {
  const open = ways.map((w) => w.filter(Boolean)).filter((w) => w.length > 1);
  const rings = [];
  const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
  while (open.length) {
    let ring = open.shift();
    let grew = true;
    while (!same(ring[0], ring.at(-1)) && grew) {
      grew = false;
      for (let i = 0; i < open.length; i++) {
        const w = open[i];
        if (same(ring.at(-1), w[0])) ring = [...ring, ...w.slice(1)];
        else if (same(ring.at(-1), w.at(-1))) ring = [...ring, ...[...w].reverse().slice(1)];
        else continue;
        open.splice(i, 1);
        grew = true;
        break;
      }
    }
    rings.push(ring);
  }
  return rings;
}
/** [outer, ...holes] polygons in metres. Clipped geometry (nulls outside the bbox) is dropped. */
function polygons(e) {
  if (e.type === 'way') return e.geometry ? [[toRing(e.geometry)]] : [];
  const outer = assemble(e.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry)).map(toRing);
  const inner = assemble(e.members.filter((m) => m.role === 'inner' && m.geometry).map((m) => m.geometry)).map(toRing);
  return outer
    .filter((r) => r.length >= 3)
    .map((o) => [o, ...inner.filter((h) => h.length >= 3 && inside(h[0], o))]);
}
const hasNulls = (e) =>
  e.type === 'way' ? e.geometry?.some((g) => !g) : e.members?.some((m) => m.geometry?.some((g) => !g));

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// --- Buildings ----------------------------------------------------------------------------------
const LEVEL = 3.2;
function heights(t) {
  const levels = num(t['building:levels']);
  const roofLevels = num(t['roof:levels']) ?? 0;
  let h = num(t.height);
  if (h === null || (levels && h < levels * 2)) h = (levels ?? 3) * LEVEL + roofLevels * 1.6;
  const min = num(t.min_height) ?? (num(t['building:min_level']) ?? 0) * LEVEL;
  return { h, min };
}
const ROOF = { flat: 0, pitched: 1, pyramid: 2, skillion: 3, hipped: 4 };

const elements = osm.elements;
const buildingEls = elements.filter((e) => e.type !== 'node' && e.tags?.building && e.tags.building !== 'construction' && e.tags.building !== 'roof');
const partEls = elements.filter((e) => e.type !== 'node' && e.tags?.['building:part'] && e.tags['building:part'] !== 'no');

const landmarkOf = new Map(LANDMARKS.map((l, i) => [l.osm, i]));
const buildings = [];
const parts = partEls.flatMap((e) => polygons(e).map((poly) => ({ e, poly, c: centroid(poly[0]), a: Math.abs(area(poly[0])) })));

for (const e of buildingEls) {
  if (hasNulls(e)) continue;
  const key = `${e.type[0]}${e.id}`;
  const li = landmarkOf.get(key);
  const lm = li !== undefined ? LANDMARKS[li] : null;
  for (const shape of polygons(e)) {
    // A boxed landmark is one plain block in place of its outline, courtyards and wings.
    const poly = lm?.box ? [boxRing(lm.box, project(...lm.anchor))] : shape;
    const outer = poly[0];
    const a = Math.abs(area(outer)) - poly.slice(1).reduce((s, h) => s + Math.abs(area(h)), 0);
    if (a < 8 || ell(centroid(outer)) > 1) continue;
    const mine = parts.filter((p) => !p.used && inside(p.c, outer) && poly.slice(1).every((h) => !inside(p.c, h)));
    mine.forEach((p) => (p.used = true));
    const covered = mine.reduce((s, p) => s + p.a, 0);
    const { h, min } = heights(e.tags);
    const base = {
      kind: lm ? li + 1 : 0,
      h: lm?.height ?? h,
      min,
      roof: lm ? ROOF[lm.roof ?? 'pitched'] : ROOF.flat,
      roofH: lm?.roofHeight ?? 0,
      dir: 0,
    };
    // OSM Simple 3D: when parts describe the building, draw the parts instead of the outline.
    // Parts without a height (the castle's) only add detail, so the outline stays.
    const described = covered >= a * 0.6 && mine.every((p) => p.e.tags.height || p.e.tags['building:levels'] || p.e.tags['building:part'] === 'steps');
    if (!described) buildings.push({ ...base, poly, osm: key });
    for (const p of mine) {
      const t = p.e.tags;
      if (t['building:part'] === 'steps') continue;
      const ph = heights(t);
      let roof = ROOF.flat, roofH = 0, dir = 0;
      if (lm) {
        const shape = t['roof:shape'];
        roofH = num(t['roof:height']) ?? 0;
        if (shape === 'skillion') (roof = ROOF.skillion), (dir = num(t['roof:direction']) ?? 0);
        else if (/^(pyramidal|onion|dome|conical)$/.test(shape)) roof = ROOF.pyramid;
        else if (/^(hipped|gabled|half-hipped|gambrel|mansard)$/.test(shape)) roof = ROOF.pitched;
        else if (t.man_made === 'tower') (roof = ROOF.pyramid), (roofH = Math.min(12, ph.h * 0.22));
        else roofH = 0;
        if (!roofH && roof !== ROOF.flat) roofH = Math.min(6, ph.h * 0.3);
      }
      buildings.push({ kind: base.kind, h: ph.h, min: ph.min, roof, roofH, dir, poly: p.poly, osm: `${p.e.type[0]}${p.e.id}` });
    }
  }
}
const found = new Set(buildings.filter((b) => b.kind).map((b) => b.kind - 1));
LANDMARKS.forEach((l, i) => {
  if (!found.has(i)) throw new Error(`landmark ${l.id} (${l.osm}) not found in the map frame`);
});

// --- Ground layers ------------------------------------------------------------------------------
const WATER_CLIP = 0.985;
const water = [];
const green = [];
const paving = [];
const decks = [];
const streets = [];

const clipPoly = (poly, s = 1) => {
  const outer = clipToEllipse(poly[0], s);
  if (outer.length < 3) return null;
  const holes = poly.slice(1).filter((h) => h.every((p) => ell(p) < s * 0.99));
  return [outer, ...holes];
};

for (const e of elements) {
  if (e.type === 'node' || !e.tags) continue;
  const t = e.tags;
  if (t.natural === 'water' || t.waterway === 'riverbank' || (t.water && t.natural !== 'wetland')) {
    for (const p of polygons(e)) {
      const c = clipPoly(p, WATER_CLIP);
      if (c && Math.abs(area(c[0])) > 50) water.push(c);
    }
    continue;
  }
  const greenKind =
    t.leisure === 'pitch' || t.leisure === 'playground'
      ? 2
      : t.landuse === 'forest' || t.natural === 'wood' || t.natural === 'scrub'
        ? 1
        : /^(park|garden)$/.test(t.leisure) || /^(grass|meadow|village_green|recreation_ground|cemetery|allotments|vineyard)$/.test(t.landuse) || t.natural === 'grassland'
          ? 0
          : -1;
  if (greenKind >= 0 && !hasNulls(e)) {
    for (const p of polygons(e)) {
      const c = clipPoly(p);
      if (c && Math.abs(area(c[0])) > 25) green.push({ kind: greenKind, poly: c, park: /^(park|garden)$/.test(t.leisure) || greenKind === 1 });
    }
    continue;
  }
  const pave =
    t.place === 'square' || (t.highway === 'pedestrian' && t.area === 'yes') || /^(pedestrian|footway)$/.test(t['area:highway'] ?? '')
      ? 0
      : /^(yes|residential|tertiary|secondary|junction|crossing)$/.test(t['area:highway'] ?? '')
        ? 1
        : -1;
  if (pave >= 0 && !hasNulls(e)) {
    for (const p of polygons(e)) {
      const c = clipPoly(p);
      if (c) paving.push({ kind: pave, poly: c });
    }
    continue;
  }
  if (t.man_made === 'bridge') {
    for (const p of polygons(e)) if (!hasNulls(e)) decks.push(p);
    continue;
  }
  if (e.type === 'way' && t.highway && t.area !== 'yes') {
    const bridge = t.bridge && t.bridge !== 'no';
    if (t.tunnel && t.tunnel !== 'no') continue;
    const W = {
      primary: 14, secondary: 13, tertiary: 11, secondary_link: 8, tertiary_link: 8, residential: 8, unclassified: 8,
      living_street: 7, busway: 7, pedestrian: 6, service: t.service ? 3.5 : 4.5,
    };
    let w = W[t.highway];
    if (!w && bridge && /^(footway|path|cycleway)$/.test(t.highway)) w = 4;
    if (!w) continue;
    // Split into runs inside the map.
    let run = [];
    const pts = e.geometry.map((g) => (g ? project(g.lat, g.lon) : null));
    const flush = () => {
      if (run.length > 1) streets.push({ w, bridge, pts: simplify(run, 0.8) });
      run = [];
    };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p) {
        flush();
        continue;
      }
      const near = ell(p) < 1.02 || (pts[i - 1] && ell(pts[i - 1]) < 1.02) || (pts[i + 1] && ell(pts[i + 1]) < 1.02);
      if (near) run.push(p);
      else flush();
    }
    flush();
  }
}

// --- Trees: mapped trees, plus a loose planting inside parks and woods. --------------------------
let seed = 7;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const trees = [];
for (const e of elements) {
  if (e.type === 'node' && e.tags?.natural === 'tree') {
    const p = project(e.lat, e.lon);
    if (ell(p) < 1) trees.push(p);
  }
}
const footprints = buildings.map((b) => b.poly[0]);
for (const g of green) {
  const outer = g.poly[0];
  const a = Math.abs(area(outer));
  if (!g.park && a < 1500) continue;
  const xs = outer.map((p) => p[0]), zs = outer.map((p) => p[1]);
  const step = g.kind === 1 ? 9 : 13;
  for (let x = Math.min(...xs); x < Math.max(...xs); x += step) {
    for (let z = Math.min(...zs); z < Math.max(...zs); z += step) {
      const p = [x + (rand() - 0.5) * step * 0.8, z + (rand() - 0.5) * step * 0.8];
      if (ell(p) > 0.98 || !inside(p, outer) || g.poly.slice(1).some((h) => inside(p, h))) continue;
      if (rand() < 0.3 || water.some((w) => inside(p, w[0]))) continue;
      if (footprints.some((f) => Math.abs(f[0][0] - p[0]) < 80 && inside(p, f))) continue;
      trees.push(p);
    }
  }
}

// --- Landmark anchors ---------------------------------------------------------------------------
const anchors = LANDMARKS.map((l, i) => {
  const mine = buildings.filter((b) => b.kind === i + 1);
  const top = mine.reduce((best, b) => (b.h > best.h ? b : best), mine[0]);
  const [x, z] = l.anchor ? project(...l.anchor) : centroid(top.poly[0]);
  return { id: l.id, x: +x.toFixed(1), z: +z.toFixed(1), y: Math.max(...mine.map((b) => b.h)) };
});
const pin = anchors[LANDMARKS.findIndex((l) => l.id === 'pisarna')];

// --- Encode -------------------------------------------------------------------------------------
const bytes = [];
const varint = (v) => {
  let u = v < 0 ? -v * 2 - 1 : v * 2;
  while (u >= 0x80) {
    bytes.push((u & 0x7f) | 0x80);
    u = Math.floor(u / 128);
  }
  bytes.push(u);
};
let cx = 0, cz = 0;
const point = (p) => {
  const qx = Math.round(p[0] / MAP.step), qz = Math.round(p[1] / MAP.step);
  varint(qx - cx);
  varint(qz - cz);
  cx = qx;
  cz = qz;
};
const ring = (r) => {
  // Drop points that quantize onto the previous one.
  const q = r.filter((p, i) => {
    const prev = r[(i + r.length - 1) % r.length];
    return Math.round(p[0] / MAP.step) !== Math.round(prev[0] / MAP.step) || Math.round(p[1] / MAP.step) !== Math.round(prev[1] / MAP.step);
  });
  varint(q.length);
  q.forEach(point);
};
const polygon = (poly, tol) => {
  const rings = poly.map((r) => simplifyRing(r, tol)).filter((r) => r.length >= 3);
  varint(rings.length);
  rings.forEach(ring);
};
const dm = (m) => Math.round(m * 10);

// Big buildings first, so the label hit-test order and draw order are stable.
buildings.sort((a, b) => a.kind - b.kind || b.h - a.h);
for (const b of buildings) {
  varint(b.kind);
  varint(dm(b.h));
  varint(dm(b.min));
  varint(b.roof);
  varint(dm(b.roofH));
  varint(Math.round(b.dir));
  polygon(b.poly, b.kind ? 0.25 : 0.45);
}
water.forEach((p) => polygon(p, 1));
for (const g of green) {
  varint(g.kind);
  polygon(g.poly, 0.8);
}
for (const p of paving) {
  varint(p.kind);
  polygon(p.poly, 0.6);
}
decks.forEach((p) => polygon(p, 0.4));
for (const s of streets) {
  varint(dm(s.w));
  varint(s.bridge ? 1 : 0);
  varint(s.pts.length);
  s.pts.forEach(point);
}
trees.forEach(point);

const header = {
  attribution: '© OpenStreetMap contributors, ODbL 1.0',
  counts: { buildings: buildings.length, water: water.length, green: green.length, paving: paving.length, decks: decks.length, streets: streets.length, trees: trees.length },
  landmarks: anchors,
  pin: { x: +project(...PISARNA)[0].toFixed(1), z: +project(...PISARNA)[1].toFixed(1), y: pin.y },
};
const json = Buffer.from(JSON.stringify(header));
const out = Buffer.alloc(4 + json.length + bytes.length);
out.writeUInt32LE(json.length, 0);
json.copy(out, 4);
Buffer.from(bytes).copy(out, 4 + json.length);
const file = here('../../src/components/three/maribor.bin');
writeFileSync(file, out);
console.log(header.counts);
console.log(`maribor.bin: ${(out.length / 1024).toFixed(1)} kB raw, ${(gzipSync(out, { level: 9 }).length / 1024).toFixed(1)} kB gzip`);
console.log('landmarks:');
for (const [i, l] of LANDMARKS.entries()) {
  const els = buildings.filter((b) => b.kind === i + 1).map((b) => b.osm);
  console.log(`  ${l.name.padEnd(22)} ${els.length} shape(s): ${els.slice(0, 4).join(' ')}${els.length > 4 ? ' …' : ''}  top ${anchors[i].y} m`);
}
console.log('pin (Vetrinjska ulica 30):', PISARNA, header.pin);

if (svgOut) {
  // A flat top-down preview, for checking the data by eye.
  const path = (poly) => poly.map((r) => `M${r.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L')}Z`).join('');
  const R = MAP.radius;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-R.x} ${-R.z} ${R.x * 2} ${R.z * 2}" width="${R.x * 2}" height="${R.z * 2}">`,
    `<ellipse rx="${R.x}" ry="${R.z}" fill="#ebe8e1"/>`,
    ...green.map((g) => `<path d="${path(g.poly)}" fill="${['#cfe3c0', '#b5d3a5', '#dcebd0'][g.kind]}" fill-rule="evenodd"/>`),
    ...water.map((p) => `<path d="${path(p)}" fill="#a9cbe6" fill-rule="evenodd"/>`),
    ...paving.map((p) => `<path d="${path(p.poly)}" fill="${p.kind ? '#fff' : '#f6f2ea'}" fill-rule="evenodd"/>`),
    ...streets.map((s) => `<polyline points="${s.pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${s.bridge ? '#999' : '#fff'}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"/>`),
    ...decks.map((p) => `<path d="${path(p)}" fill="#bbb"/>`),
    ...buildings.map((b) => `<path d="${path(b.poly)}" fill="${b.kind ? LANDMARKS[b.kind - 1].color : '#c9c6bf'}" fill-rule="evenodd"/>`),
    ...trees.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#8fb57c"/>`),
    ...anchors.map((a) => `<text x="${a.x}" y="${a.z}" font-size="14" font-family="sans-serif">${a.id}</text>`),
    '</svg>',
  ];
  writeFileSync(svgOut, svg.join('\n'));
}
