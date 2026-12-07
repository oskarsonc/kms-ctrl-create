/** Decides if a 3D scene may replace its still image. Used by the map and the header logo (Header.astro repeats it inline). */

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

/** `?scene-still` renders a frozen frame for scripts/render-stills.mjs. */
export const isStillCapture = () => new URLSearchParams(location.search).has('scene-still');

export function canRunLive(): boolean {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const nav = navigator as Navigator & NavigatorHints;
  if (nav.connection?.saveData) return false;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) return false;
  return true;
}

export interface SceneProps {
  /** The `[data-scene]` frame that holds the still, the island and any HTML overlay. */
  frame: HTMLElement;
  /** False while the frame is offscreen: the scene stops rendering. */
  active: boolean;
  /** Frozen pose for the still-image capture. */
  still: boolean;
  /** Called once after the first frames are on screen. */
  onReady: () => void;
}

export const DPR_CAP = 1.75;
