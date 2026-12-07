import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { canRunLive, isStillCapture, type SceneProps } from './gate';

type Kind = 'diorama';

// The scene is its own dynamic chunk, so the island itself stays a few kB.
const loaders: Record<Kind, () => Promise<{ default: ComponentType<SceneProps> }>> = {
  diorama: () => import('./DioramaCanvas'),
};

class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    // Without WebGL the still image simply stays.
    return this.state.failed ? null : this.props.children;
  }
}

const idleNow = (cb: () => void) =>
  'requestIdleCallback' in window
    ? cancelIdleCallback.bind(window, requestIdleCallback(cb, { timeout: 1200 }))
    : clearTimeout.bind(window, setTimeout(cb, 200));

// Wait for the page transition to end, so the scene's first frames do not stall the brush.
const idle = (cb: () => void) => {
  const phase = document.getElementById('route-transition')?.dataset.phase;
  if (!phase || phase === 'idle') return idleNow(cb);
  let cancel = () => {};
  const start = () => {
    clearTimeout(timer);
    document.removeEventListener('kms:transition-end', start);
    cancel = idleNow(cb);
  };
  const timer = setTimeout(start, 2500);
  document.addEventListener('kms:transition-end', start);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('kms:transition-end', start);
    cancel();
  };
};

export default function SceneIsland({ kind }: { kind: Kind }) {
  const root = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const [Scene, setScene] = useState<ComponentType<SceneProps> | null>(null);
  const [active, setActive] = useState(true);
  const [still] = useState(() => typeof location !== 'undefined' && isStillCapture());

  useEffect(() => {
    const el = root.current?.closest<HTMLElement>('[data-scene]');
    if (!el || (!still && !canRunLive())) return;
    performance.mark(`${kind}-island-start`);
    setFrame(el);
    let cancelled = false;
    const cancelIdle = idle(() =>
      loaders[kind]().then((m) => {
        if (!cancelled) setScene(() => m.default);
      }),
    );
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { rootMargin: '80px' });
    io.observe(el);
    return () => {
      cancelled = true;
      cancelIdle();
      io.disconnect();
      delete el.dataset.live;
    };
  }, [kind, still]);

  const onReady = () => {
    if (!frame) return;
    performance.mark(`${kind}-first-frame`);
    frame.dataset.live = '';
  };

  return (
    <div ref={root} className="scene-live" aria-hidden="true">
      {Scene && frame && (
        <Fallback>
          <Scene frame={frame} active={active || still} still={still} onReady={onReady} />
        </Fallback>
      )}
    </div>
  );
}
