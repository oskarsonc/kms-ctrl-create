// The KMŠ brush, shared by the first-visit loader and the page transition: nine parallel strokes
// with small, uneven start delays (a ragged head that reads as bristles) and slight shade changes.
export const BRUSH_LAGS = [40, 0, 75, 18, 95, 30, 62, 8, 52];
export const BRUSH_SHADES = ['#e3241b', '#e3241b', '#d9221a', '#e3241b', '#ea2a20', '#e3241b', '#dc231a', '#e3241b', '#e3241b'];

export interface SpiralBrush {
  /** Stroke width of one strand, in px. */
  strandWidth: number;
  /** One path per strand, in px, for an SVG whose viewBox is `0 0 width height`. */
  paths: string[];
}

// Squircle exponent: below 1 the rings are boxy, so they reach into the screen corners.
const BOXY = 0.35;
const POINTS_PER_TURN = 120;
// The first part of the stroke runs around the screen edge before it starts to curl inward.
const EDGE_TURNS = 0.6;

const boxy = (t: number) => Math.sign(t) * Math.abs(t) ** BOXY;

/**
 * A thick brush stroke that enters at the top left, runs clockwise around the edges of a
 * `width` x `height` screen and spirals into the centre. Drawn to the end, it covers the screen.
 */
export function spiralBrush(width: number, height: number, strands = BRUSH_LAGS.length): SpiralBrush {
  const hw = width / 2;
  const hh = height / 2;
  const bundle = Math.max(200, Math.min(width, height) * 0.44);
  const strandWidth = (bundle / strands) * 2;
  const spread = bundle / 2 - strandWidth / 2;
  // Rings step inward by less than the bundle width, so they overlap and leave no gaps.
  const step = bundle * 0.8;
  const a0 = hw + bundle * 0.3;
  const b0 = hh + bundle * 0.3;
  // A short tail after the smaller axis reaches the centre fills the last gap there.
  const turns = EDGE_TURNS + Math.min(a0, b0) / step + 0.3;
  const count = Math.ceil(turns * POINTS_PER_TURN);
  const start = (-3 * Math.PI) / 4;

  const paths = Array.from({ length: strands }, (_, i) => {
    const offset = strands > 1 ? ((i - (strands - 1) / 2) / ((strands - 1) / 2)) * spread : 0;
    let d = '';
    for (let k = 0; k <= count; k++) {
      const turn = (k / count) * turns;
      const shrink = Math.max(0, turn - EDGE_TURNS) * step;
      const angle = start + turn * Math.PI * 2;
      const a = Math.max(0, a0 - shrink + offset);
      const b = Math.max(0, b0 - shrink + offset);
      const x = hw + a * boxy(Math.cos(angle));
      const y = hh + b * boxy(Math.sin(angle));
      d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d;
  });
  return { strandWidth, paths };
}
