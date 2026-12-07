// The Maribor map: its frame and its landmarks. Shared by the data script (scripts/maribor/build.mjs),
// the 3D scene and DioramaScene.astro, so names, colors and positions stay in one place.

/** Local metres: x east, z south (three.js -z is north), origin near Glavni trg. */
export const MAP = {
  origin: { lat: 46.5579, lon: 15.6463 },
  /** The map is an ellipse with these radii (m); it fades out between FADE_FROM and 1 of them. */
  radius: { x: 820, z: 620 },
  fadeFrom: 0.6,
  /** Scene units per metre. */
  scale: 0.01,
  /** Coordinates are stored in steps of this many metres. */
  step: 0.25,
} as const;

/** `pitched` fits any outline; `hipped` is the exact hip roof of a `box`. */
export type Roof = 'flat' | 'pitched' | 'pyramid' | 'hipped';

export interface Landmark {
  id: string;
  /** Label text (Slovenian). */
  name: string;
  /** OSM element, `w<id>` or `r<id>`. Its building:part elements belong to it too. */
  osm: string;
  color: string;
  /** Overrides for missing or wrong OSM heights (m). */
  height?: number;
  roof?: Roof;
  roofHeight?: number;
  /** Where the label sits, if not over the tallest part ([lat, lon]). */
  anchor?: [number, number];
  /**
   * Drawn as one plain block in place of the OSM outline: the distances (m) from `anchor` to its
   * four walls, turned clockwise by `turn` degrees.
   */
  box?: { west: number; east: number; north: number; south: number; turn: number };
}

/** Pisarna KMŠ: the "Pisarna - Coworking & coffee" node at Vetrinjska ulica 30 (OSM node 5226808319). */
export const PISARNA: [number, number] = [46.5595685, 15.6480449];

export const PISARNA_RED = '#e3241b';

/**
 * Vetrinjski dvor has two courtyards, a yard and a wing; as its true outline it reads as red
 * fragments. The map shows its main body as one block, along the walls of the Vetrinjska wing.
 */
const PISARNA_BOX = { west: 7, east: 85, north: 16.5, south: 42, turn: -1 };

export const LANDMARKS: Landmark[] = [
  { id: 'pisarna', name: 'Pisarna KMŠ', osm: 'r1630992', color: PISARNA_RED, height: 18, roof: 'hipped', roofHeight: 5, anchor: PISARNA, box: PISARNA_BOX },
  { id: 'stolnica', name: 'Stolnica', osm: 'w103104221', color: '#e9a23b' },
  { id: 'grad', name: 'Mariborski grad', osm: 'r2233620', color: '#d9835a', height: 24, roof: 'pitched', roofHeight: 9 },
  { id: 'rotovz', name: 'Rotovž', osm: 'w226259891', color: '#f2c14e', height: 18, roof: 'pitched', roofHeight: 6 },
  { id: 'vodni', name: 'Vodni stolp', osm: 'w121903446', color: '#cf6f4a', height: 19, roof: 'pyramid', roofHeight: 7 },
  { id: 'zidovski', name: 'Židovski stolp', osm: 'w171854182', color: '#c08552', height: 16, roof: 'pyramid', roofHeight: 6 },
  { id: 'sodni', name: 'Sodni stolp', osm: 'w158684490', color: '#d98f63', height: 18, roof: 'pyramid', roofHeight: 8 },
  { id: 'trta', name: 'Stara trta', osm: 'w505640288', color: '#b7a03e', height: 11, roof: 'pitched', roofHeight: 4 },
  { id: 'sng', name: 'SNG Maribor', osm: 'w159954898', color: '#f08aa8', height: 21, roof: 'flat' },
  { id: 'narodni', name: 'Narodni dom', osm: 'r1460862', color: '#e8b04f', height: 20, roof: 'pitched', roofHeight: 5, anchor: [46.5575822, 15.6494903] },
  { id: 'univerza', name: 'Univerza v Mariboru', osm: 'w159333167', color: '#e59a6b', height: 17, roof: 'pitched', roofHeight: 6 },
];
