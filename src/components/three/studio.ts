// A local studio environment: a few emissive panels baked into a PMREM map. drei's <Environment>
// statically pulls the HDR, EXR and gain-map loaders into the chunk, which these scenes never use.
import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RingGeometry,
  Scene,
  type BufferGeometry,
  type WebGLRenderer,
} from 'three';

export interface Panel {
  /** `rect` (default) or `ring`. */
  form?: 'rect' | 'ring';
  color?: string;
  intensity: number;
  position: [number, number, number];
  scale: [number, number];
}

export function bakeStudio(gl: WebGLRenderer, panels: Panel[], background = '#000000') {
  const scene = new Scene();
  scene.background = new Color(background);
  const disposables: (BufferGeometry | MeshBasicMaterial)[] = [];
  for (const p of panels) {
    const geo = p.form === 'ring' ? new RingGeometry(0.5, 1, 48) : new PlaneGeometry(1, 1);
    const mat = new MeshBasicMaterial({
      color: new Color(p.color ?? '#ffffff').multiplyScalar(p.intensity),
      side: DoubleSide,
      toneMapped: false,
    });
    const mesh = new Mesh(geo, mat);
    mesh.position.set(...p.position);
    mesh.scale.set(p.scale[0], p.scale[1], 1);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    disposables.push(geo, mat);
  }
  const pmrem = new PMREMGenerator(gl);
  const target = pmrem.fromScene(scene, 0.015);
  pmrem.dispose();
  disposables.forEach((d) => d.dispose());
  return target;
}
