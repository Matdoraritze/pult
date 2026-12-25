/** @jsxImportSource preact */
// Trophäen für den Trophäenraum: Aus jedem Symbol wird eine kleine Metallarbeit – eine Scheibe je Stufe (Bronze rund,
// Silber sechseckig, Gold als Sonne), darauf das Symbol als polierter Draht, darunter ein Sockel je Bereich
// (Lernen: Bücher, Laufen: Laufbahn, Entdecken: Fels). Nur für die Entwicklung; Aufruf über grafik/trophaeen.mjs.
import { h, render } from 'preact';
import {
  ACESFilmicToneMapping, BoxGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PMREMGenerator, PerspectiveCamera, Scene, Shape, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { ACHIEVEMENTS, type AchievementDef, type Shelf, type Tier } from '../../src/vocab/achievements';
import { Badge } from '../../src/ui/parts/Badge';

const W = 1680;
const H = 1904;
const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
document.body.append(renderer.domElement);

// Umgebung zum Spiegeln: großes warmes Licht links oben, schmaler kühler Streifen rechts, sonst Dämmerung
const studio = new Scene();
const lamp = (color: number, power: number, w: number, hh: number, at: [number, number, number]) => {
  const m = new Mesh(new BoxGeometry(w, hh, 0.1), new MeshBasicMaterial({ color }));
  m.material.color.multiplyScalar(power);
  m.position.set(...at);
  m.lookAt(0, 0, 0);
  studio.add(m);
};
const dusk = new Mesh(new SphereGeometry(30, 32, 16), new MeshBasicMaterial({ color: 0x736d80, side: 1 }));
studio.add(dusk);
lamp(0xffe6c4, 9, 12, 10, [-10, 9, 8]);
lamp(0xfff2dc, 5, 16, 6, [0, 11, 11]);
lamp(0xffe2c0, 4, 4, 14, [-15, 0, 1]);
lamp(0xffffff, 6, 14, 3, [2, 14, 2]);
lamp(0x8fe3dc, 5, 4, 14, [13, 1, 3]);
lamp(0xffb27a, 2.6, 10, 2, [0, -9, 9]);
lamp(0xffffff, 3, 3, 9, [-3, 2, 15]);
const env = new PMREMGenerator(renderer).fromScene(studio, 0.02).texture;

const METAL: Record<Tier, { face: number; wire: number }> = {
  bronze: { face: 0x7c3d1c, wire: 0xf2ac78 },
  silver: { face: 0x5e6b7c, wire: 0xf4f8fc },
  gold: { face: 0xa9640a, wire: 0xffd968 },
};
const metal = (color: number, roughness: number) => new MeshPhysicalMaterial({ color, metalness: 1, roughness, envMapIntensity: 1.15, clearcoat: roughness < 0.25 ? 0.5 : 0, clearcoatRoughness: 0.1 });

/** Draht: Zylinder mit Kugeln an jedem Knick – runde Enden wie beim gezeichneten Symbol */
function wire(points: Vector3[], r: number, mat: Material, into: Group) {
  points.forEach((p, i) => {
    const s = new Mesh(new SphereGeometry(r, 18, 12), mat);
    s.position.copy(p);
    into.add(s);
    const n = points[i + 1];
    if (!n) return;
    const d = n.clone().sub(p);
    if (d.length() < 1e-4) return;
    const c = new Mesh(new CylinderGeometry(r, r, d.length(), 18, 1, true), mat);
    c.position.copy(p).addScaledVector(d, 0.5);
    c.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
    into.add(c);
  });
}

function symbol(a: AchievementDef, mat: Material): Group {
  const host = document.getElementById('symbol')!;
  render(h(Badge, { a }), host);
  const svg = host.querySelector('svg')!;
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const g = new Group();
  const k = 1.24 / 18.4;
  for (const path of new SVGLoader().parse(svg.outerHTML.replaceAll('currentColor', '#000')).paths)
    for (const sub of path.subPaths) {
      const pts = sub.getPoints(14).map((p) => new Vector3((p.x - 12) * k, (12 - p.y) * k, 0));
      if ((sub as { autoClose?: boolean }).autoClose && pts.length) pts.push(pts[0].clone());
      wire(pts, 0.062, mat, g);
    }
  render(null, host);
  return g;
}

function outline(tier: Tier): Shape {
  const s = new Shape();
  if (tier === 'bronze') {
    s.absarc(0, 0, 1, 0, Math.PI * 2);
  } else if (tier === 'silver') {
    // Sechseck mit weichen Ecken
    const at = (i: number, r = 1.1) => new Vector2(Math.cos(((i + 0.5) * Math.PI) / 3) * r, Math.sin(((i + 0.5) * Math.PI) / 3) * r);
    for (let i = 0; i < 6; i++) {
      const [p, c, n] = [at(i - 1), at(i), at(i + 1)];
      const from = c.clone().lerp(p, 0.22);
      const to = c.clone().lerp(n, 0.22);
      if (i) s.lineTo(from.x, from.y);
      else s.moveTo(from.x, from.y);
      s.quadraticCurveTo(c.x, c.y, to.x, to.y);
    }
    s.closePath();
  } else {
    // Sonne: sechzehn sanfte Wellen
    for (let i = 0; i <= 320; i++) {
      const t = (i / 320) * Math.PI * 2;
      const r = 1.06 + 0.055 * Math.cos(t * 16);
      if (i) s.lineTo(Math.cos(t) * r, Math.sin(t) * r);
      else s.moveTo(r, 0);
    }
  }
  return s;
}

function disc(a: AchievementDef): Group {
  const g = new Group();
  const m = METAL[a.tier];
  const shine = metal(m.wire, 0.17);
  const dull = metal(m.face, 0.46);
  const body = new Mesh(new ExtrudeGeometry(outline(a.tier), { depth: 0.13, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 6, curveSegments: 96 }), shine);
  body.position.z = -0.13;
  // vertiefte, mattere Fläche mit eigenem Rand
  const inner = new Mesh(new LatheGeometry([new Vector2(0.001, 0.0), new Vector2(0.62, 0.012), new Vector2(0.83, 0.03)], 96), dull);
  inner.rotation.x = Math.PI / 2;
  inner.position.z = 0.055;
  const ring = new Mesh(new LatheGeometry([new Vector2(0.82, 0.02), new Vector2(0.84, 0.06), new Vector2(0.88, 0.075), new Vector2(0.92, 0.06), new Vector2(0.94, 0.0)], 96), shine);
  ring.rotation.x = Math.PI / 2;
  ring.position.z = 0.05;
  ring.material.side = 2;
  dull.side = 2;
  const sign = symbol(a, shine);
  sign.position.z = 0.115;
  sign.scale.setScalar(0.94);
  g.add(body, inner, ring, sign);
  return g;
}

const paint = (color: number, roughness = 0.55, metalness = 0) => new MeshPhysicalMaterial({ color, roughness, metalness, clearcoat: roughness < 0.5 ? 0.6 : 0.15, clearcoatRoughness: 0.25 });

function book(w: number, hh: number, d: number, color: number): Group {
  const g = new Group();
  const cover = paint(color, 0.42);
  const top = new Mesh(new RoundedBoxGeometry(w, 0.045, d, 4, 0.02), cover);
  const low = top.clone();
  top.position.y = hh - 0.022;
  low.position.y = 0.022;
  const spine = new Mesh(new RoundedBoxGeometry(0.06, hh, d, 4, 0.028), cover);
  spine.position.set(-w / 2 + 0.02, hh / 2, 0);
  const pages = new Mesh(new BoxGeometry(w - 0.1, hh - 0.07, d - 0.09), paint(0xf5ead6, 0.9));
  pages.position.y = hh / 2;
  g.add(top, low, spine, pages);
  return g;
}

function stand(shelf: Shelf, tier: Tier): Group {
  const g = new Group();
  const shine = metal(METAL[tier].wire, 0.2);
  if (shelf === 'lernen') {
    const low = book(1.62, 0.23, 1.0, 0x0e6f69);
    low.rotation.y = 0.1;
    const top = book(1.38, 0.2, 0.86, 0xe2582c);
    top.position.y = 0.23;
    top.rotation.y = -0.16;
    g.add(low, top);
  } else if (shelf === 'spiel') {
    const dark = paint(0x23262f, 0.34);
    const lane = paint(0xe2582c, 0.6);
    g.add(new Mesh(new LatheGeometry([[0, 0], [0.84, 0], [0.86, 0.03], [0.86, 0.17], [0.83, 0.2], [0, 0.2]].map(([x, y]) => new Vector2(x, y)), 96), dark));
    const ring = new Mesh(new LatheGeometry([[0.48, 0.2], [0.48, 0.235], [0.78, 0.235], [0.79, 0.2]].map(([x, y]) => new Vector2(x, y)), 96), lane);
    ring.material.side = 2;
    g.add(ring);
    for (const r of [0.58, 0.68]) {
      const line = new Mesh(new LatheGeometry([[r - 0.007, 0.238], [r + 0.007, 0.238]].map(([x, y]) => new Vector2(x, y)), 96), paint(0xffffff, 0.8));
      line.material.side = 2;
      g.add(line);
    }
    const block = new Mesh(new LatheGeometry([[0, 0.2], [0.46, 0.2], [0.44, 0.4], [0.41, 0.43], [0, 0.43]].map(([x, y]) => new Vector2(x, y)), 96), dark);
    g.add(block);
  } else {
    // Fels: abgeflachtes Vieleck, jede Ecke fest verrückt
    const geo = new IcosahedronGeometry(1, 2);
    const p = geo.getAttribute('position');
    const jitter = (x: number, y: number, z: number) => Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 0.5;
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i);
      const j = 1 + 0.16 * jitter(Math.round(v.x * 50) / 50, Math.round(v.y * 50) / 50, Math.round(v.z * 50) / 50);
      p.setXYZ(i, v.x * 0.86 * j, Math.max(0, Math.min(0.43, v.y * 0.62 * j + 0.22)), v.z * 0.62 * j);
    }
    geo.computeVertexNormals();
    g.add(new Mesh(geo, new MeshStandardMaterial({ color: 0x75654f, roughness: 0.92, flatShading: true })));
  }
  // Halterung: kurzer Hals und Schale, in der die Scheibe sitzt
  const neck = new Mesh(new LatheGeometry([[0, 0.42], [0.3, 0.42], [0.3, 0.455], [0.12, 0.5], [0.09, 0.6], [0.16, 0.68], [0, 0.7]].map(([x, y]) => new Vector2(x, y)), 64), shine);
  g.add(neck);
  return g;
}

const camera = new PerspectiveCamera(17, W / H, 0.1, 60);
camera.position.set(0, 2.15, 12.2);
camera.lookAt(0, 1.4, 0);

function build(a: AchievementDef): Scene {
  const scene = new Scene();
  scene.environment = env;
  const key = new DirectionalLight(0xffecd2, 2.4);
  key.position.set(-4, 6, 6);
  const rim = new DirectionalLight(0x9fe9e2, 1.5);
  rim.position.set(6, 3, -4);
  scene.add(key, rim);
  const all = new Group();
  const d = disc(a);
  d.position.y = 0.64 + (a.tier === 'silver' ? 0.98 : a.tier === 'gold' ? 1.06 : 1.02);
  all.add(stand(a.shelf, a.tier), d);
  all.rotation.y = -0.3;
  scene.add(all);
  return scene;
}

declare global {
  interface Window {
    __ids: string[];
    __male: (id: string) => void;
  }
}
window.__male = (id) => {
  const scene = build(ACHIEVEMENTS.find((a) => a.id === id)!);
  renderer.setClearColor(0, 0);
  renderer.render(scene, camera);
  scene.traverse((o) => (o as Mesh).geometry?.dispose());
};
window.__ids = ACHIEVEMENTS.map((a) => a.id);
