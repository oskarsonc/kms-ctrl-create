// Materials for the Maribor map: the soft edge fade, and Pohorje as a hazy rise behind the town.
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  OneFactor,
  OneMinusDstAlphaFactor,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { MAP } from './dioramaMap';

const S = MAP.scale;
export const SUN = new Vector3(-6, 9, -4.5);

/**
 * Fades a material to transparent towards the edge of the map ellipse, so the town reads as a
 * cut-out on the page. Opaque materials draw without blending, so the faded alpha (premultiplied)
 * goes straight to the transparent canvas.
 */
export function withEdgeFade<T extends Material>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMapRadius = { value: new Vector2(MAP.radius.x * S, MAP.radius.z * S) };
    shader.uniforms.uFadeFrom = { value: MAP.fadeFrom };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMapXZ;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 mapWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mapWorld = instanceMatrix * mapWorld;
        #endif
        vMapXZ = (modelMatrix * mapWorld).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMapXZ;\nuniform vec2 uMapRadius;\nuniform float uFadeFrom;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float mapEdge = smoothstep(uFadeFrom, 1.0, length(vMapXZ / uMapRadius));
        gl_FragColor *= 1.0 - mapEdge * mapEdge * (3.0 - 2.0 * mapEdge);`,
      );
  };
  m.customProgramCacheKey = () => 'map-edge-fade';
  return m;
}

/** Fade at a map point (x, z in scene units): 1 inside, 0 past the edge. Matches the shader. */
export function edgeFade(x: number, z: number) {
  const d = Math.hypot(x / (MAP.radius.x * S), z / (MAP.radius.z * S));
  const t = Math.min(1, Math.max(0, (d - MAP.fadeFrom) / (1 - MAP.fadeFrom)));
  const e = t * t * (3 - 2 * t);
  return 1 - e * e * (3 - 2 * e);
}

// --- Pohorje ------------------------------------------------------------------------------------
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A band of hills from south-south-east round to west-north-west, highest to the south-west. */
export function pohorjeGeometry() {
  const nu = 120;
  const nv = 28;
  const from = 140, to = 305; // compass bearings
  const span = 18;
  const pos: number[] = [];
  const fade: number[] = [];
  for (let v = 0; v <= nv; v++) {
    for (let u = 0; u <= nu; u++) {
      const bearing = from + ((to - from) * u) / nu;
      const a = (bearing * Math.PI) / 180;
      // The hills start where the map ellipse fades out.
      const dx = Math.sin(a) / (MAP.radius.x * S), dz = Math.cos(a) / (MAP.radius.z * S);
      const r0 = 0.74 / Math.hypot(dx, dz);
      const r = r0 + span * Math.pow(v / nv, 1.25);
      const ridge = r0 + 5 + 1.2 * Math.sin(a * 3.1 + 0.6) + 0.7 * Math.sin(a * 7.3);
      const height =
        0.9 * Math.exp(-(((bearing - 228) / 50) ** 2)) +
        0.35 +
        0.14 * Math.sin(a * 9.1 + 1.3) +
        0.09 * Math.sin(a * 17 + 0.4) +
        0.05 * Math.sin(r * 1.4 + a * 5);
      // From the valley floor up to the ridge, then a long slope away.
      const y = r < ridge ? height * smooth(r0, ridge, r) : height * Math.exp(-(((r - ridge) / 6) ** 2));
      pos.push(Math.sin(a) * r, y, -Math.cos(a) * r);
      fade.push(smooth(from, from + 30, bearing) * (1 - smooth(to - 35, to, bearing)) * (1 - smooth(ridge + 0.3, ridge + 3, r)));
    }
  }
  const index: number[] = [];
  for (let v = 0; v < nv; v++) {
    for (let u = 0; u < nu; u++) {
      const a = v * (nu + 1) + u, b = a + 1, c = a + nu + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('fade', new Float32BufferAttribute(fade, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Drawn behind whatever is already on the canvas (destination-over), with no depth test. */
export function pohorjeMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uLow: { value: new Color('#7fae72') },
      uHigh: { value: new Color('#a3c497') },
      uHaze: { value: new Color('#e9eee6') },
      uSun: { value: SUN.clone().normalize() },
      uCam: { value: new Vector2(0, -1) },
    },
    vertexShader: /* glsl */ `
      attribute float fade;
      varying float vFade;
      varying float vY;
      varying vec3 vNormal;
      varying vec2 vDir;
      void main() {
        vFade = fade;
        vDir = position.xz;
        vY = position.y;
        vNormal = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLow;
      uniform vec3 uHigh;
      uniform vec3 uHaze;
      uniform vec3 uSun;
      uniform vec2 uCam;
      varying float vFade;
      varying float vY;
      varying vec3 vNormal;
      varying vec2 vDir;
      void main() {
        // Only the hills behind the town (as seen from the camera) show.
        float facing = 1.0 - smoothstep(-0.4, 0.05, dot(normalize(vDir), uCam));
        float h = clamp(vY / 1.2, 0.0, 1.0);
        vec3 c = mix(uLow, uHigh, h);
        vec3 n = normalize(vNormal);
        if (n.y < 0.0) n = -n;
        c *= 0.78 + 0.32 * max(dot(n, uSun), 0.0);
        c = mix(c, uHaze, 0.1 + 0.22 * h);
        float a = vFade * smoothstep(0.0, 0.25, vY) * facing;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        // Premultiply after the sRGB encode, or thin haze turns white.
        gl_FragColor *= a;
      }`,
    transparent: true,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneMinusDstAlphaFactor,
    blendDst: OneFactor,
    blendSrcAlpha: OneMinusDstAlphaFactor,
    blendDstAlpha: OneFactor,
  });
}
