// The header: a small live Kmš logo in place of the flat one. Hover or a tap bursts a few tokens out
// of it that the pointer can push; they fly back in and hide. One canvas over the header row and a
// little below it, kept for the visit (`transition:persist` in Header.astro). It renders only while
// something moves.
import {
  CapsuleGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Shape,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import { BODY_HALF_DEPTH, buildLetterTokens, buildLogo, LOGO_HEIGHT } from './logoGeometry';
import { bakeStudio, type Panel } from './studio';
import { mulberry32, TokenSim, type TokenPointer } from './headerTokens';

const TAU = Math.PI * 2;
/** CSS px per world unit for tokens: the 0.34-unit letters come out about 20 px tall. */
const TOKEN_PX = 58;
const FOV = 24;
/** The burst, in launch order: kind (K, m, š, star, capsule) and color. */
const BURST = [
  { kind: 2, color: '#ffd400' },
  { kind: 1, color: '#e3241b' },
  { kind: 0, color: '#ff7ac3' },
  { kind: 3, color: '#ffd400' },
  { kind: 2, color: '#e3241b' },
  { kind: 4, color: '#f6f6f2' },
];
const SPIN_PER_WIDTH = Math.PI * 1.1;
const IDLE_FLIP_MS = 14000;

const PANELS: Panel[] = [
  { intensity: 2.6, position: [0, 6, 2], scale: [9, 3] },
  { intensity: 1.4, position: [-6, 1, 2], scale: [1.2, 7] },
  { intensity: 0.9, position: [6, 2, 3], scale: [1.6, 6] },
  { intensity: 2.2, position: [0, 2.5, 8], scale: [7, 3] },
  { intensity: 0.6, position: [0, -1, 8], scale: [6, 1.2], form: 'ring' },
  { color: '#e3241b', intensity: 7, position: [5, 0.5, -5], scale: [5, 2.2] },
  { color: '#e3241b', intensity: 3, position: [-5, -1, -5], scale: [2, 4] },
];

function addLights(scene: Scene) {
  const key = new DirectionalLight('#ffffff', 1.6);
  key.position.set(-3, 4, 5);
  const rim = new DirectionalLight('#e3241b', 5);
  rim.position.set(4, 1.5, -4);
  scene.add(key, rim);
}

/** The five-point star token. */
function starGeometry(outer: number, inner: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelOffset: -0.03,
    bevelSegments: 3,
  });
  g.translate(0, 0, -0.025);
  return g;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HeaderStats {
  frames: number;
  /** Burst tokens drawn in the last frame; 0 at rest. */
  shownTokens: number;
  firstFrameMs: number;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
}

export interface HeaderScene {
  /** Binds to the header of the current page (call after every navigation). */
  attach(header: HTMLElement): void;
  stats: HeaderStats;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function mountHeaderScene(layer: HTMLElement): HeaderScene {
  const t0 = performance.now();
  const canvas = document.createElement('canvas');
  canvas.className = 'header-3d-canvas';
  layer.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  const env = bakeStudio(renderer, PANELS);

  // Logo: its own perspective camera and viewport over the logo link.
  const logoScene = new Scene();
  logoScene.environment = env.texture;
  addLights(logoScene);
  const geo = buildLogo();
  const bodyMat = new MeshPhysicalMaterial({
    color: '#0b0b0c',
    roughness: 0.17,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
  });
  const lettersMat = new MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.32,
    envMapIntensity: 1.3,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
  });
  const tilt = new Group();
  const spin = new Group();
  spin.add(new Mesh(geo.body, bodyMat), new Mesh(geo.letters, lettersMat));
  tilt.add(spin);
  logoScene.add(tilt);
  const logoCam = new PerspectiveCamera(FOV, 1, 0.1, 80);

  // Tokens: an orthographic camera in CSS pixels over the whole canvas (world y = -css y).
  const tokenScene = new Scene();
  tokenScene.environment = env.texture;
  addLights(tokenScene);
  const tokenCam = new OrthographicCamera(0, 1, 0, -1, -400, 400);
  const geos: BufferGeometry[] = [...buildLetterTokens(0.34), starGeometry(0.19, 0.085), new CapsuleGeometry(0.075, 0.2, 6, 14)];
  geos.forEach((g) => g.computeBoundingSphere());
  const radii = geos.map((g, i) => (i < 3 ? g.boundingSphere!.radius * 0.82 : i === 3 ? 0.17 : 0.16) * TOKEN_PX);
  const kinds = BURST.map((t) => t.kind);
  const sim = new TokenSim(kinds.map((k) => ({ radius: radii[k], upright: k < 3 })));
  const rand = mulberry32(17);
  const tokenMat = new MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
  const byKind = geos.map((_, k) => kinds.map((_, i) => i).filter((i) => kinds[i] === k));
  const meshes = geos.map((g, k) => {
    const mesh = new InstancedMesh(g, tokenMat, Math.max(byKind[k].length, 1));
    mesh.frustumCulled = false;
    const c = new Color();
    byKind[k].forEach((id, slot) => mesh.setColorAt(slot, c.set(BURST[id].color)));
    tokenScene.add(mesh);
    return mesh;
  });
  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();

  // Layout, measured from the DOM on attach and on resize.
  let width = 1;
  let height = 1;
  let rowH = 64;
  let logoBox: Box = { x: 16, y: 5, w: 100, h: 54 };
  let header: HTMLElement | null = null;
  let link: HTMLAnchorElement | null = null;
  let inks: HTMLElement[] = [];

  const pointer: TokenPointer & { lastT: number } = { active: false, x: 0, y: 0, vx: 0, vy: 0, lastT: 0 };
  const logo = { angle: 0, omega: 0, target: 0 as number | null, dir: 1, tiltX: 0, tiltY: 0, pop: 1, popV: 0 };
  const drag = { down: false, active: false, startX: 0, lastX: 0, lastT: 0, pendingDx: 0, vel: 0, id: -1 };
  let burstLeft = 0;
  let lastBurst = -1e9;
  const stats: HeaderStats = { frames: 0, shownTokens: 0, firstFrameMs: 0, gl: renderer.getContext(), canvas };

  function measure() {
    if (!header) return;
    const base = layer.getBoundingClientRect();
    width = Math.max(1, base.width);
    height = Math.max(1, base.height);
    rowH = header.getBoundingClientRect().height || 64;
    renderer.setSize(width, height, false);
    tokenCam.right = width;
    tokenCam.bottom = -height;
    tokenCam.updateProjectionMatrix();
    sim.width = width;
    sim.height = height;

    const rel = (el: Element | null): Box | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width) return null;
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    };
    const img = link?.querySelector('img');
    logoBox = rel(img ?? link) ?? logoBox;
    for (let i = 0; i < BURST.length; i++) if (sim.target[i] === 0) hideAtLogo(i);
    inks = [...document.querySelectorAll<HTMLElement>('[data-world="ink"]')];
    checkInk();
  }

  const logoCenter = () => ({ x: logoBox.x + logoBox.w / 2, y: logoBox.y + logoBox.h / 2 });
  function hideAtLogo(i: number) {
    const c = logoCenter();
    sim.setHome(i, c.x, c.y, -30);
    sim.place(i, c.x, c.y, -30);
  }

  function burst() {
    const c = logoCenter();
    for (let i = 0; i < BURST.length; i++) {
      sim.place(i, c.x + (rand() - 0.5) * logoBox.w * 0.4, c.y + (rand() - 0.5) * logoBox.h * 0.3, -20);
      // Mostly out to the right and down, past the header's lower edge.
      const a = -0.5 + (i / (BURST.length - 1)) * 1.9 + (rand() - 0.5) * 0.3;
      const speed = 420 + rand() * 320;
      sim.kick(i, Math.cos(a) * speed, Math.sin(a) * speed, 30);
      const hx = c.x + logoBox.w * 0.25 + 26 * i + rand() * 12;
      const hy = rowH + 6 + (i % 3) * 16 + rand() * 8;
      sim.setHome(i, hx, Math.min(hy, height - 14), (rand() - 0.5) * 30);
      sim.show(i, true);
    }
    burstLeft = 1.25;
  }

  // Logo motion: free spin with friction, then a springy settle back to the front (a small wobble).
  function stepLogo(dt: number) {
    if (drag.active) {
      logo.angle += (drag.pendingDx / Math.max(logoBox.w, 1)) * SPIN_PER_WIDTH;
      drag.pendingDx = 0;
      if (performance.now() - drag.lastT > 60) drag.vel *= Math.exp(-12 * dt);
      logo.omega = clamp(drag.vel, -16, 16);
      logo.target = null;
    } else if (Math.abs(logo.omega) > 2.6 && logo.target === null) {
      logo.omega *= Math.exp(-1.1 * dt);
      logo.angle += logo.omega * dt;
    } else {
      if (logo.target === null) logo.target = Math.round((logo.angle + logo.omega * 0.35) / TAU) * TAU;
      logo.omega += (26 * (logo.target - logo.angle) - 5.5 * logo.omega) * dt;
      logo.angle += logo.omega * dt;
    }
    if (Math.abs(logo.omega) > 0.3) logo.dir = Math.sign(logo.omega);
    const c = logoCenter();
    let tx = 0;
    let ty = 0;
    if (pointer.active) {
      tx = clamp((pointer.y - c.y) / 110, -1, 1) * 0.3;
      ty = clamp((pointer.x - c.x) / 320, -1, 1) * 0.45;
    }
    const k = 1 - Math.exp(-7 * dt);
    logo.tiltX += (tx - logo.tiltX) * k;
    logo.tiltY += (ty - logo.tiltY) * k;
    logo.popV += (220 * (1 - logo.pop) - 15 * logo.popV) * dt;
    logo.pop += logo.popV * dt;
    return { tx, ty };
  }

  function logoResting(tx: number, ty: number) {
    if (drag.active || logo.target === null) return false;
    if (Math.abs(logo.target - logo.angle) > 0.004 || Math.abs(logo.omega) > 0.03) return false;
    if (Math.abs(logo.tiltX - tx) > 0.002 || Math.abs(logo.tiltY - ty) > 0.002) return false;
    if (Math.abs(logo.pop - 1) > 0.002 || Math.abs(logo.popV) > 0.02) return false;
    logo.angle = logo.target = 0;
    logo.omega = 0;
    logo.tiltX = tx;
    logo.tiltY = ty;
    logo.pop = 1;
    logo.popV = 0;
    return true;
  }

  function render() {
    for (let k = 0; k < meshes.length; k++) {
      const mesh = meshes[k];
      byKind[k].forEach((id, slot) => {
        p.set(sim.pos[id * 3], -sim.pos[id * 3 + 1], sim.pos[id * 3 + 2]);
        q.fromArray(sim.quat, id * 4);
        const sc = sim.scale[id] * TOKEN_PX;
        s.set(sc, sc, sc);
        mesh.setMatrixAt(slot, m4.compose(p, q, s));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    stats.shownTokens = sim.scale.reduce((n, sc) => n + (sc > 0 ? 1 : 0), 0);
    renderer.setViewport(0, 0, width, height);
    renderer.clear();
    renderer.render(tokenScene, tokenCam);

    // The logo viewport: the logo box with room for tilt and the pop.
    const vw = logoBox.w * 1.6;
    const vh = logoBox.h * 2;
    const c = logoCenter();
    logoCam.aspect = vw / vh;
    const visibleH = (LOGO_HEIGHT * vh) / logoBox.h;
    // Frame the front face (not the centre plane), so the first frame matches the flat SVG.
    logoCam.position.set(0, 0, BODY_HALF_DEPTH + visibleH / 2 / Math.tan(((FOV / 2) * Math.PI) / 180));
    logoCam.updateProjectionMatrix();
    tilt.rotation.set(logo.tiltX, logo.tiltY, 0);
    tilt.scale.setScalar(logo.pop);
    spin.rotation.y = logo.angle;
    renderer.clearDepth();
    renderer.setViewport(c.x - vw / 2, height - (c.y + vh / 2), vw, vh);
    renderer.render(logoScene, logoCam);
    stats.frames++;
  }

  // The loop runs only while something moves.
  let raf = 0;
  let last = 0;
  let flipTimer = 0;
  let flipsLeft = 3;
  function wake() {
    if (raf || document.hidden) return;
    clearTimeout(flipTimer);
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    raf = 0;
    // The rAF timestamp can be older than the performance.now() taken in wake().
    const dt = clamp((now - last) / 1000, 0, 1 / 20);
    last = now;
    pointer.vx *= Math.exp(-10 * dt);
    pointer.vy *= Math.exp(-10 * dt);
    if (burstLeft > 0) {
      burstLeft -= dt;
      if (burstLeft <= 0) {
        const c = logoCenter();
        for (let i = 0; i < BURST.length; i++) {
          sim.setHome(i, c.x, c.y, -30);
          sim.show(i, false);
        }
      }
    }
    const { tx, ty } = stepLogo(dt);
    sim.step(dt, pointer);
    render();
    const rest = burstLeft <= 0 && logoResting(tx, ty) && sim.resting();
    if (!rest) {
      raf = requestAnimationFrame(tick);
      return;
    }
    render();
    for (let i = 0; i < BURST.length; i++) hideAtLogo(i);
    // A playful flip now and then while nobody touches anything, a few times at most.
    if (flipsLeft > 0) flipTimer = window.setTimeout(flip, IDLE_FLIP_MS);
  }

  function flip() {
    flipsLeft--;
    logo.omega += 7.4 * logo.dir;
    logo.target = null;
    logo.popV += 1.2;
    wake();
  }

  function interacted() {
    flipsLeft = 3;
    wake();
  }

  // Pointer anywhere near the header pushes burst tokens and turns the logo toward it.
  const onMove = (e: PointerEvent) => {
    if (drag.down) {
      const dx = e.clientX - drag.lastX;
      if (!drag.active && Math.abs(e.clientX - drag.startX) > 6) {
        drag.active = true;
        link?.setPointerCapture(drag.id);
      }
      if (drag.active) {
        const ddt = Math.max((e.timeStamp - drag.lastT) / 1000, 1 / 240);
        drag.pendingDx += dx;
        drag.vel += (((dx / logoBox.w) * SPIN_PER_WIDTH) / ddt - drag.vel) * 0.5;
        wake();
      }
      drag.lastX = e.clientX;
      drag.lastT = e.timeStamp;
    }
    const r = layer.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const near = y > -24 && y < rowH + 110 && x >= -24 && x <= r.width + 24;
    if (!near) {
      if (pointer.active) {
        pointer.active = false;
        wake();
      }
      return;
    }
    const dt = Math.max((e.timeStamp - pointer.lastT) / 1000, 1 / 240);
    if (pointer.active && dt < 0.2) {
      const kv = 0.5;
      pointer.vx += ((x - pointer.x) / dt - pointer.vx) * kv;
      pointer.vy += ((y - pointer.y) / dt - pointer.vy) * kv;
    } else pointer.vx = pointer.vy = 0;
    pointer.x = x;
    pointer.y = y;
    pointer.lastT = e.timeStamp;
    pointer.active = true;
    interacted();
  };
  const onLeaveWindow = (e: PointerEvent) => {
    if (e.relatedTarget || !pointer.active) return;
    pointer.active = false;
    wake();
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeaveWindow);
  window.addEventListener('pointerup', (e) => onUp(e));
  window.addEventListener('pointercancel', (e) => onUp(e));

  // Link handlers: hover spins and bursts, drag spins, a drag never follows the link.
  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    poke();
  };
  function poke() {
    const now = performance.now();
    if (now - lastBurst < 1400) return;
    lastBurst = now;
    if (!drag.active) {
      logo.omega += 8.5 * logo.dir;
      logo.target = null;
    }
    logo.popV += 2.6;
    burst();
    interacted();
  }
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.down = true;
    drag.active = false;
    drag.startX = drag.lastX = e.clientX;
    drag.lastT = e.timeStamp;
    drag.vel = 0;
    drag.id = e.pointerId;
    if (e.pointerType !== 'mouse') poke();
  };
  const onUp = (e: PointerEvent) => {
    if (!drag.down) return;
    drag.down = false;
    if (drag.active) {
      if (e.timeStamp - drag.lastT > 80) drag.vel = 0;
      logo.omega = clamp(drag.vel, -16, 16);
      logo.target = null;
      if (link?.hasPointerCapture(e.pointerId)) link.releasePointerCapture(e.pointerId);
      // The click that ends a drag must not navigate.
      link?.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => link?.removeEventListener('click', swallow, { capture: true }), 0);
    }
    drag.active = false;
    wake();
  };
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const noNativeDrag = (e: Event) => e.preventDefault();

  function bindLink(on: boolean) {
    if (!link) return;
    const fn = on ? link.addEventListener.bind(link) : link.removeEventListener.bind(link);
    fn('pointerenter', onEnter as EventListener);
    fn('pointerdown', onDown as EventListener);
    fn('dragstart', noNativeDrag);
  }

  // Over an ink section the black logo needs a light edge; CSS draws it (see header-3d.css).
  let inkQueued = false;
  function checkInk() {
    inkQueued = false;
    const on = inks.some((el) => {
      const r = el.getBoundingClientRect();
      return r.top < rowH && r.bottom > 0;
    });
    if (on) layer.dataset.ink = '';
    else delete layer.dataset.ink;
  }
  const onScroll = () => {
    if (inkQueued) return;
    inkQueued = true;
    requestAnimationFrame(checkInk);
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  new ResizeObserver(() => {
    if (!header) return;
    measure();
    render();
    wake();
  }).observe(layer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(flipTimer);
    } else wake();
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    delete layer.dataset.live;
  });

  let first = true;
  return {
    stats,
    attach(next: HTMLElement) {
      bindLink(false);
      header = next;
      link = next.querySelector<HTMLAnchorElement>('.header-logo');
      bindLink(true);
      measure();
      if (first) {
        first = false;
        for (let i = 0; i < BURST.length; i++) sim.show(i, false, true);
        render();
        stats.firstFrameMs = performance.now() - t0;
        performance.mark('header-3d-first-frame');
        requestAnimationFrame(() => {
          layer.dataset.live = '';
          // The flat logo and this frame match; a first flip shows it is alive.
          setTimeout(() => {
            logo.omega += 7.4;
            logo.target = null;
            wake();
          }, 700);
          wake();
        });
      } else wake();
    },
  };
}
