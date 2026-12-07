import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  Vector2,
  Vector3,
  type Camera,
} from 'three';
import mapUrl from './maribor.bin?url';
import { decodeMap, type MapData } from './dioramaData';
import { edgeFade, pohorjeGeometry, pohorjeMaterial, SUN, withEdgeFade } from './dioramaLook';
import { PISARNA_RED } from './dioramaMap';
import { buildDiorama, PALETTE, S } from './dioramaModel';
import { DPR_CAP, type SceneProps } from './gate';
import { Ready } from './Ready';

// Starts with the chunk, so the data and the code download side by side.
let mapData: Promise<MapData> | null = null;
const loadMap = () =>
  (mapData ??= fetch(mapUrl)
    .then((r) => r.arrayBuffer())
    .then(decodeMap));

/** The default view: from the north-north-east over the old town, the Drava and Pohorje behind. */
const VIEW = {
  target: new Vector3(-0.3, 0, 1.5),
  azimuth: Math.PI - 0.38,
  elevation: 0.62,
  distance: 21.5,
  fov: 30,
};
const LIMITS = { elevation: [0.32, 1.2], distance: [8, 24] } as const;
const ORBIT = { amplitude: 0.32, period: 46 };

function Town({ data }: { data: MapData }) {
  const { geos, mats } = useMemo(() => {
    const geos = buildDiorama(data);
    const mats = {
      ground: withEdgeFade(new MeshStandardMaterial({ vertexColors: true, roughness: 1 })),
      water: withEdgeFade(new MeshStandardMaterial({ color: PALETTE.water, roughness: 0.35 })),
      buildings: withEdgeFade(new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })),
    };
    return { geos, mats };
  }, [data]);
  const gl = useThree((t) => t.gl);
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl, geos]);
  useEffect(
    () => () => {
      for (const g of [geos.ground, geos.water, geos.buildings]) g.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geos, mats],
  );
  return (
    <>
      <mesh geometry={geos.ground} material={mats.ground} receiveShadow />
      <mesh geometry={geos.water} material={mats.water} receiveShadow />
      <mesh geometry={geos.buildings} material={mats.buildings} castShadow receiveShadow />
      <Trees trees={geos.trees} />
    </>
  );
}

function Trees({ trees }: { trees: Float32Array }) {
  const count = trees.length / 4;
  const { geo, mat } = useMemo(
    () => ({
      geo: new IcosahedronGeometry(1, 1),
      mat: withEdgeFade(new MeshStandardMaterial({ roughness: 1 })),
    }),
    [],
  );
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const c = new Color();
    for (let i = 0; i < count; i++) {
      const r = trees[i * 4 + 2];
      m.makeScale(r, r * 0.92, r).setPosition(trees[i * 4], r * 1.05, trees[i * 4 + 1]);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(PALETTE.tree[trees[i * 4 + 3]]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [trees, count]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  return <instancedMesh ref={ref} args={[geo, mat, count]} castShadow receiveShadow />;
}

function Pohorje() {
  const { geo, mat } = useMemo(() => ({ geo: pohorjeGeometry(), mat: pohorjeMaterial() }), []);
  useFrame(({ camera }) => {
    (mat.uniforms.uCam.value as Vector2).set(camera.position.x, camera.position.z).normalize();
  });
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  return <mesh geometry={geo} material={mat} renderOrder={10} frustumCulled={false} />;
}

/** Projects 3D points to % of the frame and writes them to CSS custom properties. */
function placeLabel(el: HTMLElement, p: Vector3, camera: Camera, cache: { x: number; y: number }) {
  p.project(camera);
  const x = Math.round((p.x + 1) * 5000) / 100;
  const y = Math.round((1 - p.y) * 5000) / 100;
  if (x === cache.x && y === cache.y) return false;
  cache.x = x;
  cache.y = y;
  el.style.setProperty('--x', `${x}%`);
  el.style.setProperty('--y', `${y}%`);
  return true;
}

function Pin({ data, frame, still }: { data: MapData; frame: HTMLElement; still: boolean }) {
  const group = useRef<Group>(null);
  const details = useMemo(() => frame.querySelector<HTMLDetailsElement>('.scene-pin'), [frame]);
  const tmp = useMemo(() => ({ p: new Vector3(), cache: { x: -1, y: -1 } }), []);
  const base = data.pin.y * S;

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = still ? 0 : state.clock.elapsedTime;
    g.position.set(data.pin.x * S, base + 0.06 + Math.sin(t * 2.1) * 0.025, data.pin.z * S);
    g.rotation.y = t * 0.8;
    if (!details) return;
    // The HTML label (a real <details>) hangs just above the pin head.
    tmp.p.set(data.pin.x * S, g.position.y + 0.42, data.pin.z * S);
    if (placeLabel(details, tmp.p, state.camera, tmp.cache) && still) {
      Object.assign(window, { __pinLabel: { ...tmp.cache } });
    }
  });

  const open = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || !details) return;
    e.stopPropagation();
    details.open = true;
  };
  return (
    <group ref={group} onClick={open} onPointerOver={() => (frame.dataset.hover = '')} onPointerOut={() => delete frame.dataset.hover}>
      <mesh position={[0, 0.27, 0]}>
        <sphereGeometry args={[0.1, 20, 14]} />
        <meshStandardMaterial color={PISARNA_RED} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.27, 0]} scale={[0.42, 0.42, 0.42]}>
        <sphereGeometry args={[0.1, 12, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.072, 0.22, 20]} />
        <meshStandardMaterial color={PISARNA_RED} roughness={0.45} />
      </mesh>
      {/* A larger, invisible target for fingers. */}
      <mesh position={[0, 0.2, 0]}>
        <sphereGeometry args={[0.3, 8, 6]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}

/** Keeps each landmark's HTML label over its roof, and lights it up on hover or tap. */
function Landmarks({ data, frame, still }: { data: MapData; frame: HTMLElement; still: boolean }) {
  const labels = useMemo(
    () =>
      data.landmarks
        .filter((a) => a.id !== 'pisarna')
        .map((a) => ({
          a,
          el: frame.querySelector<HTMLElement>(`[data-landmark="${a.id}"]`),
          p: new Vector3(),
          cache: { x: -1, y: -1 },
          shown: true,
          lift: 0,
          crowded: false,
          below: false,
          w: 0,
          h: 0,
        })),
    [data, frame],
  );
  const pinLabel = useMemo(() => ({ p: new Vector3(), summary: frame.querySelector<HTMLElement>('.scene-pin > summary'), w: 0, h: 0 }), [frame]);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  useFrame((state) => {
    // The canvas fills the frame; its size is known without asking the DOM for a layout.
    const { width: W, height: H } = state.size;
    for (const l of labels) {
      if (!l.el) continue;
      l.p.set(l.a.x * S, l.a.y * S + 0.05, l.a.z * S);
      placeLabel(l.el, l.p, state.camera, l.cache);
      const shown = edgeFade(l.a.x * S, l.a.z * S) > 0.5;
      if (shown !== l.shown) l.el.toggleAttribute('data-hidden', !(l.shown = shown));
      if (!l.w) {
        const name = l.el.firstElementChild as HTMLElement | null;
        l.w = name?.offsetWidth ?? 0;
        l.h = name?.offsetHeight ?? 0;
      }
    }
    // Lift name chips that would overlap a nearer one (or the Pisarna label) straight up.
    const boxes: { x: number; top: number; bottom: number; w: number }[] = [];
    if (pinLabel.summary) {
      if (!pinLabel.w) (pinLabel.w = pinLabel.summary.offsetWidth), (pinLabel.h = pinLabel.summary.offsetHeight);
      pinLabel.p.set(data.pin.x * S, data.pin.y * S + 0.48, data.pin.z * S).project(state.camera);
      const x = ((pinLabel.p.x + 1) / 2) * W, y = ((1 - pinLabel.p.y) / 2) * H;
      boxes.push({ x, top: y - pinLabel.h - 6, bottom: y + 30, w: pinLabel.w });
    }
    const hit = (x: number, w: number, top: number, bottom: number) =>
      boxes.find((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 4 && top < b.bottom + 2 && bottom > b.top - 2);
    const order = labels.filter((l) => l.el && l.shown && l.w).sort((a, b) => b.cache.y - a.cache.y);
    for (const l of order) {
      const x = (l.cache.x / 100) * W, y = (l.cache.y / 100) * H;
      let lift = 0;
      for (let pass = 0, h; pass < 4 && (h = hit(x, l.w, y - 14 - lift - l.h, y - 14 - lift)); pass++) lift = y - 14 - (h.top - 3);
      // No room above: try under the dot, else keep the dot and show the name on hover or tap.
      let below = false;
      let crowded = false;
      if (lift > 30) {
        lift = 0;
        below = !hit(x, l.w, y + 6, y + 6 + l.h);
        crowded = !below;
        if (below) boxes.push({ x, top: y + 6, bottom: y + 6 + l.h, w: l.w });
      } else {
        lift = Math.round(lift);
        boxes.push({ x, top: y - 14 - lift - l.h, bottom: y - 14 - lift, w: l.w });
      }
      if (crowded !== l.crowded) l.el!.toggleAttribute('data-crowded', (l.crowded = crowded));
      if (below !== l.below) l.el!.toggleAttribute('data-below', (l.below = below));
      if (lift !== l.lift) l.el!.style.setProperty('--lift', `${(l.lift = lift)}px`);
    }
    if (still) {
      const out = Object.fromEntries(labels.map((l) => [l.a.id, { ...l.cache, lift: l.lift, crowded: l.crowded, below: l.below }]));
      Object.assign(window, { __landmarkLabels: out });
    }
  });

  const activate = (id: string | null, hold = 0) => {
    clearTimeout(timer.current);
    for (const l of labels) l.el?.toggleAttribute('data-active', l.a.id === id);
    if (hold) timer.current = window.setTimeout(() => activate(null), hold);
  };
  const details = frame.querySelector<HTMLDetailsElement>('.scene-pin');

  return (
    <group>
      {data.landmarks.map((a) => {
        const r = (a.id === 'grad' || a.id === 'narodni' || a.id === 'pisarna' ? 32 : a.id === 'stolnica' ? 26 : 16) * S;
        return (
          <mesh
            key={a.id}
            position={[a.x * S, (a.y * S) / 2, a.z * S]}
            onPointerOver={(e) => {
              e.stopPropagation();
              frame.dataset.hover = '';
              activate(a.id);
            }}
            onPointerOut={() => {
              delete frame.dataset.hover;
              activate(null);
            }}
            onClick={(e) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              if (a.id === 'pisarna' && details) details.open = true;
              else activate(a.id, (e.nativeEvent as PointerEvent).pointerType === 'mouse' ? 0 : 2600);
            }}
          >
            <cylinderGeometry args={[r, r, a.y * S, 10]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Camera: a slow swing around the default view; drag (mouse or one finger sideways) turns it,
 * a vertical drag tilts it, the wheel (after a click in the map, or with Ctrl, which is also the
 * trackpad pinch) and a two-finger pinch zoom. A one-finger vertical swipe scrolls the page.
 */
function Rig({ frame, still }: { frame: HTMLElement; still: boolean }) {
  const s = useRef({
    home: VIEW.azimuth,
    el: VIEW.elevation,
    dist: VIEW.distance,
    cur: { az: VIEW.azimuth, el: VIEW.elevation, dist: VIEW.distance },
    phase: 0,
    swing: 1,
    idle: 99,
    engaged: false,
  }).current;

  useEffect(() => {
    if (still) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const touched = () => {
      s.idle = 0;
    };
    const turn = (dx: number, dy: number) => {
      const w = frame.clientWidth || 1;
      s.home -= (dx / w) * Math.PI * 1.1;
      s.el = Math.min(LIMITS.elevation[1], Math.max(LIMITS.elevation[0], s.el + (dy / w) * 1.6));
      touched();
    };
    const zoom = (factor: number) => {
      const next = Math.min(LIMITS.distance[1], Math.max(LIMITS.distance[0], s.dist * factor));
      const moved = next !== s.dist;
      s.dist = next;
      touched();
      return moved;
    };
    // Lenis (smooth scroll) would scroll the page under a zoom; it skips elements with this attribute.
    const engage = (on: boolean) => {
      s.engaged = on;
      frame.toggleAttribute('data-lenis-prevent-wheel', on);
    };
    const ignore = (e: Event) => (e.target as Element).closest?.('.scene-pin, .scene-attrib, .scene-label');

    const down = (e: PointerEvent) => {
      if (ignore(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerType === 'mouse') engage(true);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 1) {
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) return;
        if (!frame.hasAttribute('data-dragging') && Math.hypot(dx, dy) > 0) {
          frame.setAttribute('data-dragging', '');
          frame.setPointerCapture(e.pointerId);
        }
        // On touch the page owns vertical swipes; only the sideways part turns the map.
        turn(dx, e.pointerType === 'mouse' ? dy : 0);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoom(pinch / d);
        pinch = d;
        turn(dx / 2, dy / 2);
      }
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (frame.hasPointerCapture(e.pointerId)) frame.releasePointerCapture(e.pointerId);
      if (!pointers.size) frame.removeAttribute('data-dragging');
      pinch = 0;
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !pointers.size) engage(false);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !s.engaged) return;
      const factor = Math.exp(Math.max(-1, Math.min(1, e.deltaY / (e.ctrlKey ? 60 : 300))) * 0.35);
      // At a zoom limit the wheel scrolls the page again.
      if (zoom(factor)) e.preventDefault();
    };
    // Two fingers belong to the map: stop the page from scrolling under a pinch.
    const touchmove = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    frame.addEventListener('pointerdown', down);
    frame.addEventListener('pointermove', move);
    frame.addEventListener('pointerup', up);
    frame.addEventListener('pointercancel', up);
    frame.addEventListener('pointerleave', leave);
    frame.addEventListener('wheel', wheel, { passive: false });
    frame.addEventListener('touchmove', touchmove, { passive: false });
    return () => {
      frame.removeEventListener('pointerdown', down);
      frame.removeEventListener('pointermove', move);
      frame.removeEventListener('pointerup', up);
      frame.removeEventListener('pointercancel', up);
      frame.removeEventListener('pointerleave', leave);
      frame.removeEventListener('wheel', wheel);
      frame.removeEventListener('touchmove', touchmove);
      frame.removeAttribute('data-dragging');
      engage(false);
    };
  }, [frame, s, still]);

  useFrame((state, dt) => {
    const step = Math.min(dt, 0.1);
    if (!still) {
      // The swing pauses while the user drives and eases back in after a few quiet seconds.
      s.idle += step;
      const target = s.idle > 4 ? 1 : 0;
      s.swing += (target - s.swing) * (1 - Math.exp(-step * (target ? 0.6 : 6)));
      s.phase += (step / ORBIT.period) * Math.PI * 2 * s.swing;
    }
    const k = still ? 1 : 1 - Math.exp(-step * 8);
    const az = s.home + ORBIT.amplitude * Math.sin(s.phase);
    s.cur.az += (az - s.cur.az) * k;
    s.cur.el += (s.el - s.cur.el) * k;
    s.cur.dist += (s.dist - s.cur.dist) * k;
    const { az: a, el, dist } = s.cur;
    const t = VIEW.target;
    state.camera.position.set(t.x + dist * Math.cos(el) * Math.sin(a), t.y + dist * Math.sin(el), t.z + dist * Math.cos(el) * Math.cos(a));
    state.camera.lookAt(t);
  });
  return null;
}

/** The town never moves, so its shadow map is drawn once (see Town). */
function Sun({ frame }: { frame: HTMLElement }) {
  const [mapSize] = useState(() => (frame.clientWidth < 520 ? 1024 : 2048));
  return (
    <directionalLight
      position={SUN.toArray()}
      intensity={2.1}
      color="#fff4e3"
      castShadow
      shadow-mapSize={[mapSize, mapSize]}
      shadow-radius={3}
      shadow-bias={-0.0004}
      shadow-normalBias={0.015}
      shadow-camera-left={-9}
      shadow-camera-right={9}
      shadow-camera-top={9}
      shadow-camera-bottom={-9}
      shadow-camera-near={1}
      shadow-camera-far={30}
    />
  );
}

export default function DioramaCanvas({ frame, active, still, onReady }: SceneProps) {
  const [data, setData] = useState<MapData | null>(null);
  useEffect(() => {
    let live = true;
    loadMap()
      .then((d) => live && setData(d))
      // Without the data the still image simply stays; a later visit tries again.
      .catch(() => (mapData = null));
    return () => {
      live = false;
    };
  }, []);

  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={[1, still ? 2 : DPR_CAP]}
      shadows={{ type: PCFShadowMap }}
      camera={{ position: [0, 8, -12], fov: VIEW.fov, near: 1, far: 80 }}
      gl={{ antialias: true, alpha: true, toneMapping: NeutralToneMapping, powerPreference: 'high-performance' }}
    >
      <hemisphereLight args={['#ffffff', '#d9d3c5', 1.75]} />
      <Sun frame={frame} />
      {data && (
        <>
          <Town data={data} />
          <Pohorje />
          <Pin data={data} frame={frame} still={still} />
          <Landmarks data={data} frame={frame} still={still} />
          <Ready frames={still ? 30 : 2} onReady={onReady} />
        </>
      )}
      <Rig frame={frame} still={still} />
    </Canvas>
  );
}
