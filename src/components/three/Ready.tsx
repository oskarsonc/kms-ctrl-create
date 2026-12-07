import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';

/** Calls `onReady` once `frames` frames have rendered. */
export function Ready({ frames, onReady }: { frames: number; onReady: () => void }) {
  const count = useRef(0);
  useFrame(() => {
    if (++count.current !== frames) return;
    // The frame from this tick is drawn by the time the next animation frame starts.
    requestAnimationFrame(onReady);
  });
  return null;
}
