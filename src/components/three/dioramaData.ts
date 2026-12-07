// Reads maribor.bin, written by scripts/maribor/build.mjs. Coordinates come out in metres.
import { MAP } from './dioramaMap';

/** `pitched` fits any outline; `hipped` is the exact hip roof of a four-corner box. */
export const ROOF = { flat: 0, pitched: 1, pyramid: 2, skillion: 3, hipped: 4 } as const;

/** Rings of [x0, z0, x1, z1, ...] in metres; the first is the outline, the rest are holes. */
export type Polygon = Float32Array[];

export interface Building {
  /** 0 for a plain building, else 1 + the index in LANDMARKS. */
  kind: number;
  height: number;
  minHeight: number;
  roof: number;
  roofHeight: number;
  /** Compass bearing (deg) the skillion roof slopes down to. */
  roofDir: number;
  poly: Polygon;
}

export interface Anchor {
  id: string;
  x: number;
  z: number;
  /** Top of the landmark (m). */
  y: number;
}

export interface MapData {
  landmarks: Anchor[];
  pin: { x: number; z: number; y: number };
  buildings: Building[];
  water: Polygon[];
  green: { kind: number; poly: Polygon }[];
  paving: { kind: number; poly: Polygon }[];
  decks: Polygon[];
  streets: { width: number; bridge: boolean; pts: Float32Array }[];
  trees: Float32Array;
}

export function decodeMap(buf: ArrayBuffer): MapData {
  const view = new DataView(buf);
  const jsonLength = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jsonLength)));
  const bytes = new Uint8Array(buf, 4 + jsonLength);
  let at = 0;
  const read = () => {
    let u = 0;
    let mul = 1;
    let b: number;
    do {
      b = bytes[at++];
      u += (b & 0x7f) * mul;
      mul *= 128;
    } while (b & 0x80);
    return u % 2 ? -(u + 1) / 2 : u / 2;
  };
  let cx = 0;
  let cz = 0;
  const points = (n: number) => {
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      cx += read();
      cz += read();
      out[i * 2] = cx * MAP.step;
      out[i * 2 + 1] = cz * MAP.step;
    }
    return out;
  };
  const polygon = (): Polygon => Array.from({ length: read() }, () => points(read()));
  const times = <T>(n: number, f: () => T) => Array.from({ length: n }, f);
  const c = header.counts;

  const buildings = times(c.buildings, () => ({
    kind: read(),
    height: read() / 10,
    minHeight: read() / 10,
    roof: read(),
    roofHeight: read() / 10,
    roofDir: read(),
    poly: polygon(),
  }));
  const water = times(c.water, polygon);
  const green = times(c.green, () => ({ kind: read(), poly: polygon() }));
  const paving = times(c.paving, () => ({ kind: read(), poly: polygon() }));
  const decks = times(c.decks, polygon);
  const streets = times(c.streets, () => {
    const width = read() / 10;
    const bridge = read() === 1;
    return { width, bridge, pts: points(read()) };
  });
  const trees = points(c.trees);
  return { landmarks: header.landmarks, pin: header.pin, buildings, water, green, paving, decks, streets, trees };
}
