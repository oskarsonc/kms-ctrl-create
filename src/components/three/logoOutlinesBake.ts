// Bake entry for bake-logo-outlines.mjs. It runs in a browser, because SVGLoader needs DOMParser.
import { ShapeUtils, type Vector2 } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import svg from '../../../public/brand/kms-logo-outline.svg?raw';

// potrace leaves near-duplicate points and could leave specks; both break the bevel.
const MIN_STEP = 0.6; // SVG units
const MIN_AREA = 400; // SVG units squared

function clean(points: Vector2[]): Vector2[] {
  const out: Vector2[] = [];
  for (const p of points) if (!out.length || out[out.length - 1].distanceTo(p) > MIN_STEP) out.push(p);
  if (out.length > 2 && out[0].distanceTo(out[out.length - 1]) <= MIN_STEP) out.pop();
  return out;
}

const flat = (pts: Vector2[]) => pts.flatMap((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]);

export function bake() {
  const data = new SVGLoader().parse(svg);
  const result: Record<string, number[][][]> = {};
  for (const id of ['outline', 'letters']) {
    const path = data.paths.find((p) => (p.userData?.node as Element | undefined)?.id === id);
    if (!path) throw new Error(`logo path #${id} missing`);
    // Every traced part is a separate solid, drawn with the same winding: no holes to detect.
    result[id] = path
      .toShapes()
      .map((shape) => {
        const { shape: outer, holes } = shape.extractPoints(8);
        return {
          outer: clean(outer),
          holes: holes.map(clean).filter((h) => h.length > 2 && Math.abs(ShapeUtils.area(h)) > MIN_AREA),
        };
      })
      .filter((o) => o.outer.length > 2 && Math.abs(ShapeUtils.area(o.outer)) > MIN_AREA)
      .map((o) => [flat(o.outer), ...o.holes.map(flat)]);
  }
  return result;
}
