// Extrudes the traced Kmš logo (public/brand/kms-logo-outline.svg) into a die-cut sticker:
// a thick black outline body with the white letters raised on both faces. It reads the outlines
// that bake-logo-outlines.mjs extracted from the SVG, so it runs anywhere: in the header scene
// on the page, and in Node for the tests.
import {
  BufferGeometry,
  ExtrudeGeometry,
  Path,
  Shape,
  ShapeUtils,
  Vector2,
  type ExtrudeGeometryOptions,
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import traced from './logoOutlines.json';

/** Logo width in world units. */
export const LOGO_WIDTH = 2.55;
/** The traced logo's viewBox in SVG units (public/brand/kms-logo-outline.svg). */
const VIEW = { x: 297, y: 225, w: 1934, h: 1037 };
export const LOGO_HEIGHT = (VIEW.h * LOGO_WIDTH) / VIEW.w;
/** Outline body depth (without bevel) and the extra depth of its bevel on each face. */
const BODY = { depth: 0.2, bevel: 0.05 };
export const BODY_HALF_DEPTH = BODY.depth / 2 + BODY.bevel;

const SCALE = LOGO_WIDTH / VIEW.w;

type Outline = { outer: Vector2[]; holes: Vector2[][] };

const points = (flat: number[]) => Array.from({ length: flat.length / 2 }, (_, i) => new Vector2(flat[i * 2], flat[i * 2 + 1]));

/** One path of the trace as outlines in SVG units (y down); each part is `[outer, ...holes]`. */
function outlines(id: 'outline' | 'letters'): Outline[] {
  return (traced[id] as number[][][]).map(([outer, ...holes]) => ({ outer: points(outer), holes: holes.map(points) }));
}

/** Converts SVG units to a centered, y-up three.js Shape with consistent winding. */
function toShape({ outer, holes }: Outline, cx: number, cy: number, scale: number): Shape {
  const map = (pts: Vector2[]) => pts.map((p) => new Vector2((p.x - cx) * scale, -(p.y - cy) * scale));
  const o = map(outer);
  if (ShapeUtils.isClockWise(o)) o.reverse();
  const shape = new Shape(o);
  for (const h of holes) {
    const m = map(h);
    if (!ShapeUtils.isClockWise(m)) m.reverse();
    shape.holes.push(new Path(m));
  }
  return shape;
}

function extrude(shapes: Shape[], depth: number, bevel: number, bevelSize: number, segments: number) {
  const opts: ExtrudeGeometryOptions = {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize,
    // Bevel inward so the silhouette stays the traced one.
    bevelOffset: -bevelSize,
    bevelSegments: segments,
    curveSegments: 1,
  };
  const geo = new ExtrudeGeometry(shapes, opts);
  geo.translate(0, 0, -depth / 2);
  // Smooth the rounded bevel, keep the flat faces flat.
  const smooth = toCreasedNormals(geo, Math.PI / 5);
  geo.dispose();
  return smooth;
}

/** Reverses triangle order of a non-indexed geometry after a mirror transform. */
function flipWinding(geo: BufferGeometry) {
  for (const name of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(name);
    for (let i = 0; i < attr.count; i += 3) {
      for (let c = 0; c < attr.itemSize; c++) {
        const a = attr.getComponent(i + 1, c);
        attr.setComponent(i + 1, c, attr.getComponent(i + 2, c));
        attr.setComponent(i + 2, c, a);
      }
    }
    attr.needsUpdate = true;
  }
  return geo;
}

export interface LogoGeometry {
  body: BufferGeometry;
  letters: BufferGeometry;
}

export function buildLogo(): LogoGeometry {
  const cx = VIEW.x + VIEW.w / 2;
  const cy = VIEW.y + VIEW.h / 2;
  const body = extrude(
    outlines('outline').map((o) => toShape(o, cx, cy, SCALE)),
    BODY.depth,
    BODY.bevel,
    0.035,
    5,
  );

  const letterShapes = outlines('letters').map((o) => toShape(o, cx, cy, SCALE));
  const LETTER = { depth: 0.04, bevel: 0.022 };
  const front = extrude(letterShapes, LETTER.depth, LETTER.bevel, 0.012, 4);
  // Sink the letters a little into the body so no gap shows at grazing angles.
  const z = BODY_HALF_DEPTH + LETTER.depth / 2 + LETTER.bevel - 0.04;
  front.translate(0, 0, z);
  const back = flipWinding(front.clone().scale(1, 1, -1));
  const letters = mergeGeometries([front, back]);
  front.dispose();
  back.dispose();
  return { body, letters };
}

/** A chunky slanted K. The traced K carries the long swoosh, which reads badly as a token. */
function kShape(height: number) {
  const pts = [
    [0, 0], [0.3, 0], [0.3, 0.36], [0.6, 0], [0.98, 0], [0.54, 0.52], [0.94, 1],
    [0.58, 1], [0.3, 0.66], [0.3, 1], [0, 1],
  ];
  const slant = 0.18;
  const shape = new Shape(pts.map(([x, y]) => new Vector2((x - 0.5 + (y - 0.5) * slant) * height, (y - 0.5) * height)));
  return shape;
}

/** Small glossy letter tokens K, m and š (the last two cut from the trace), about `height` tall. */
export function buildLetterTokens(height = 0.34): BufferGeometry[] {
  const parts = outlines('letters')
    .map((o) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of o.outer) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      return { o, minX, maxX, minY, maxY };
    })
    .sort((a, b) => a.minX - b.minX);
  // Left to right: K (skipped), m, then the š body and its caron (similar x, grouped together).
  const traced = [[parts[1]], parts.slice(2)].map((group) => {
    const minX = Math.min(...group.map((p) => p.minX));
    const maxX = Math.max(...group.map((p) => p.maxX));
    const minY = Math.min(...group.map((p) => p.minY));
    const maxY = Math.max(...group.map((p) => p.maxY));
    const scale = height / (maxY - minY);
    const shapes = group.map((p) => toShape(p.o, (minX + maxX) / 2, (minY + maxY) / 2, scale));
    return extrude(shapes, 0.06, 0.03, 0.012, 3);
  });
  return [extrude([kShape(height * 0.9)], 0.06, 0.03, 0.018, 3), ...traced];
}
