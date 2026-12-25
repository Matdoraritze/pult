// Raumbilder für die Trophäen: die Nische mit dem Podest und ein Regalbrett. Weiches Licht entsteht, indem viele Bilder mit
// leicht versetzten Lampen gemittelt werden (Schatten und Kanten werden dabei von selbst glatt).
// Nur für die Entwicklung; Aufruf über grafik/trophaeen.mjs.
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, FloatType, Group, LatheGeometry, Mesh, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, Path, PointLight, RGBAFormat, Scene, Shape, SphereGeometry, SpotLight, TorusGeometry, Vector2, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const renderer = new WebGLRenderer({ antialias: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const WALL = 0x1f5f70;
const STONE = 0xd3c4ae;
const mat = (color: number, roughness = 0.9, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide });

/** Putz: winzige Helligkeitsunterschiede, damit große Flächen nicht nach Kunststoff aussehen */
function plaster(m: MeshStandardMaterial, amount: number): MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vOrt;
float zufall(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float rausch(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(zufall(i), zufall(i + vec3(1,0,0)), f.x), mix(zufall(i + vec3(0,1,0)), zufall(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(zufall(i + vec3(0,0,1)), zufall(i + vec3(1,0,1)), f.x), mix(zufall(i + vec3(0,1,1)), zufall(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= 1. + ${amount.toFixed(3)} * (rausch(vOrt * 1.7) + .6 * rausch(vOrt * 6.3) + .4 * rausch(vOrt * 23.) - 1.);`);
  };
  return m;
}

/** Nische: halbrunde Rückwand, oben eine Viertelkugel */
function niche(r: number, spring: number, depth: number, m: MeshStandardMaterial): Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  const nU = 72;
  const nV = 56;
  for (let v = 0; v <= nV; v++)
    for (let u = 0; u <= nU; u++) {
      const a = (u / nU) * Math.PI;
      if (v <= 20) pos.push(-Math.cos(a) * r, (v / 20) * spring, -Math.sin(a) * depth);
      else {
        const b = ((v - 20) / (nV - 20)) * (Math.PI / 2);
        pos.push(-Math.cos(a) * r * Math.cos(b), spring + Math.sin(b) * r, -Math.sin(a) * depth * Math.cos(b));
      }
    }
  for (let v = 0; v < nV; v++)
    for (let u = 0; u < nU; u++) {
      const p = v * (nU + 1) + u;
      idx.push(p, p + 1, p + nU + 1, p + 1, p + nU + 2, p + nU + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new Mesh(g, m);
}

const arch = (r: number, spring: number, x: number, y0 = 0): Path => {
  const p = new Path();
  p.moveTo(x - r, y0);
  p.lineTo(x + r, y0);
  p.lineTo(x + r, spring);
  p.absarc(x, spring, r, 0, Math.PI, false);
  p.lineTo(x - r, y0);
  return p;
};

/** Rahmen um einen Bogen */
function frame(r: number, spring: number, x: number, w: number, d: number, m: MeshStandardMaterial): Mesh {
  const s = new Shape();
  s.moveTo(x - r - w, 0);
  s.lineTo(x - r - w, spring);
  s.absarc(x, spring, r + w, Math.PI, 0, true);
  s.lineTo(x + r + w, 0);
  s.lineTo(x + r, 0);
  s.lineTo(x + r, spring);
  s.absarc(x, spring, r, 0, Math.PI, false);
  s.lineTo(x - r, 0);
  s.closePath();
  return new Mesh(new ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 72 }), m);
}

interface Lamp {
  light: PointLight | SpotLight | DirectionalLight;
  move(): void;
}

/** Bild aus vielen Durchgängen; liefert lineares Licht je Pixel */
function collect(scene: Scene, camera: PerspectiveCamera, w: number, h: number, lamps: Lamp[], passes: number, extra = 0): Float32Array {
  const target = new WebGLRenderTarget(w, h, { type: FloatType, format: RGBAFormat });
  const sum = new Float32Array(w * h * 4);
  const one = new Float32Array(w * h * 4);
  renderer.setSize(w, h, false);
  for (let i = 0; i < passes; i++) {
    lamps.forEach((l) => l.move());
    camera.setViewOffset(w, h - extra, rnd() - 0.5, rnd() - 0.5 - extra, w, h);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, one);
    for (let k = 0; k < sum.length; k++) sum[k] += one[k];
  }
  renderer.setRenderTarget(null);
  for (let k = 0; k < sum.length; k++) sum[k] /= passes;
  target.dispose();
  return sum;
}

/** Filmkurve, sRGB und etwas Rauschen gegen Streifen */
function develop(lin: Float32Array, w: number, h: number, exposure: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  const film = (x: number) => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
  const srgb = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = ((h - 1 - y) * w + x) * 4;
      const t = (y * w + x) * 4;
      const n = (rnd() - 0.5) * 1.6;
      for (let k = 0; k < 3; k++) img.data[t + k] = srgb(film(lin[s + k] * exposure)) * 255 + n;
      img.data[t + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

const shadowed = <L extends PointLight | SpotLight | DirectionalLight>(l: L, size: number): L => {
  l.castShadow = true;
  l.shadow.mapSize.set(size, size);
  l.shadow.bias = -0.0015;
  l.shadow.normalBias = 0.03;
  return l;
};

/** Himmel aus zufälligen Richtungen: ergibt das weiche Grundlicht mit dunkleren Ecken */
function sky(scene: Scene, color: number, power: number, reach: number, y: number): Lamp {
  const l = shadowed(new DirectionalLight(color, power), 1024);
  Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
  l.target.position.set(0, y, 0);
  scene.add(l, l.target);
  return {
    light: l,
    move() {
      const a = rnd() * Math.PI * 2;
      const up = 0.1 + rnd() * 0.9;
      const out = Math.sqrt(1 - up * up);
      l.position.set(Math.cos(a) * out * 25, y + up * 22 - 4, 6 + Math.abs(Math.sin(a)) * out * 25);
    },
  };
}

function shade(g: Group | Scene) {
  g.traverse((o) => {
    if ((o as Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
}

function hall(): HTMLCanvasElement {
  // Oben 240 Bildpunkte Wand extra: Dort liegen später Titel und Leiste
  const [w, h] = [2640, 1200];
  const extra = 240;
  const scene = new Scene();
  scene.background = new Color(0x061716);
  const wall = plaster(mat(WALL), 0.16);
  const stone = plaster(mat(STONE, 0.62), 0.12);
  const brass = mat(0xe0a94a, 0.28, 0.85);
  const inside = plaster(mat(0x2c7588), 0.14);
  const front = new Shape();
  front.moveTo(-9, 0);
  front.lineTo(9, 0);
  front.lineTo(9, 12);
  front.lineTo(-9, 12);
  front.closePath();
  const SIDE = 3.75;
  front.holes.push(arch(1.62, 2.3, 0), arch(0.92, 1.95, -SIDE), arch(0.92, 1.95, SIDE));
  scene.add(new Mesh(new ExtrudeGeometry(front, { depth: 0.12, bevelEnabled: false, curveSegments: 96 }), wall));
  const mid = niche(1.62, 2.3, 1.3, inside);
  scene.add(mid, frame(1.62, 2.3, 0, 0.17, 0.2, stone));
  for (const x of [-SIDE, SIDE]) {
    const n = niche(0.92, 1.95, 0.8, inside);
    n.position.x = x;
    scene.add(n, frame(0.92, 1.95, x, 0.1, 0.17, stone));
  }
  // Sims, auf dem alles steht
  const ledge = new Mesh(new RoundedBoxGeometry(20, 0.3, 3.1, 5, 0.05), stone);
  ledge.position.set(0, -0.15, 0.05);
  const lip = new Mesh(new RoundedBoxGeometry(20, 0.05, 0.06, 3, 0.02), brass);
  lip.position.set(0, -0.2, 1.61);
  const under = new Mesh(new BoxGeometry(20, 4, 0.1), wall);
  under.position.set(0, -2.3, 0.07);
  scene.add(ledge, lip, under);
  // Podest: gedrehter Stein mit Messingring
  const profile = [[0, 0], [0.98, 0], [1.0, 0.03], [1.0, 0.1], [0.95, 0.14], [0.86, 0.17], [0.84, 0.2], [0.84, 0.5], [0.86, 0.53], [0.93, 0.56], [0.95, 0.6], [0.95, 0.66], [0.92, 0.69], [0, 0.69]];
  const plinth = new Mesh(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 96), stone);
  const band = new Mesh(new CylinderGeometry(0.852, 0.852, 0.05, 96, 1, true), brass);
  band.position.y = 0.35;
  const stand = new Group();
  stand.add(plinth, band);
  stand.position.z = 0.35;
  scene.add(stand);
  // links ein Bücherstapel, rechts ein Globus
  let y = 0;
  for (const [bw, bh, turn, color] of [[1.2, 0.2, 0.12, 0xd9532b], [1.05, 0.16, -0.2, 0xe9b949], [0.98, 0.18, 0.28, 0x23404c], [0.8, 0.13, -0.05, 0xe9e2d2]] as const) {
    const b = new Group();
    const cover = mat(color, 0.55);
    for (const k of [0.014, bh - 0.014]) {
      const c = new Mesh(new RoundedBoxGeometry(bw, 0.028, 0.72, 3, 0.012), cover);
      c.position.y = k;
      b.add(c);
    }
    const spine = new Mesh(new RoundedBoxGeometry(bw, bh, 0.04, 3, 0.018), cover);
    spine.position.set(0, bh / 2, 0.35);
    const pages = new Mesh(new BoxGeometry(bw - 0.05, bh - 0.04, 0.68), mat(0xf4ead8));
    pages.position.y = bh / 2;
    b.add(spine, pages);
    b.position.set(-SIDE, y, 0.1);
    b.rotation.y = turn;
    y += bh;
    scene.add(b);
  }
  const globe = new Group();
  const land = mat(0xe3d3a8, 0.5);
  land.onBeforeCompile = (o) => {
    o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = position;');
    o.fragmentShader = o.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vOrt;
float w3(vec3 p) { return sin(p.x * 5.1 + 1.3 * sin(p.y * 6.)) + sin(p.y * 6.7 + 1.7 * sin(p.z * 5.)) + sin(p.z * 5.9 + 1.1 * sin(p.x * 9.)); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(.05, .27, .36), diffuseColor.rgb, smoothstep(.35, .5, w3(vOrt * 1.9) + .25 * w3(vOrt * 7.)));');
  };
  const ball = new Mesh(new SphereGeometry(0.46, 64, 40), land);
  const ring = new Mesh(new TorusGeometry(0.53, 0.02, 12, 96, Math.PI * 1.15), brass);
  ring.rotation.z = -Math.PI * 0.62;
  const tilt = new Group();
  tilt.add(ball, ring);
  tilt.position.y = 0.78;
  tilt.rotation.set(0, 0.35, -0.4);
  const foot = new Mesh(new LatheGeometry([[0, 0], [0.34, 0], [0.35, 0.03], [0.3, 0.07], [0.08, 0.1], [0.045, 0.16], [0.045, 0.26], [0, 0.26]].map(([a, b]) => new Vector2(a, b)), 64), brass);
  globe.add(tilt, foot);
  globe.position.set(SIDE, 0, 0.1);
  scene.add(globe);
  shade(scene);

  const spot = shadowed(new SpotLight(0xffe8cc, 290, 22, 0.44, 0.75, 2), 2048);
  spot.target.position.set(0, 1.1, 0.1);
  const glow = shadowed(new PointLight(0xffd2a0, 5.5, 9, 2), 512);
  const sides = [-SIDE, SIDE].map((x) => {
    const s = shadowed(new SpotLight(0xffe0bd, 78, 12, 0.4, 0.9, 2), 1024);
    s.target.position.set(x, 0.7, 0);
    scene.add(s, s.target);
    return { light: s, move: () => void s.position.set(x + (rnd() - 0.5) * 0.6, 5.2, 3.7 + (rnd() - 0.5) * 0.5) };
  });
  const wash = new PointLight(0xffb978, 5, 7, 2);
  scene.add(spot, spot.target, glow, wash);
  const lamps: Lamp[] = [
    { light: spot, move: () => void spot.position.set(-0.7 + (rnd() - 0.5) * 1.1, 6.6, 4.3 + (rnd() - 0.5) * 1.1) },
    { light: glow, move: () => void glow.position.set((rnd() - 0.5) * 1.5, 3.05 + rnd() * 0.35, -0.1 - rnd() * 0.3) },
    { light: wash, move: () => void wash.position.set((rnd() - 0.5) * 14, -0.55, 0.9) },
    ...sides,
    sky(scene, 0xb4cfe2, 1.35, 9, 2),
  ];
  const camera = new PerspectiveCamera(20, w / (h - extra), 1, 60);
  camera.position.set(0, 2.15, 14.4);
  camera.lookAt(0, 1.72, 0);
  return develop(collect(scene, camera, w, h, lamps, 48, extra), w, h, 1.0);
}

/** Ein Regalfeld: Wand, Brett mit Messingkante, darunter die Lichtleiste. Steht mehrfach untereinander. */
function shelf(): HTMLCanvasElement {
  const [w, h] = [1200, 480];
  const scene = new Scene();
  const wall = plaster(mat(WALL), 0.14);
  const stone = plaster(mat(STONE, 0.62), 0.12);
  const back = new Mesh(new BoxGeometry(40, 40, 0.1), wall);
  back.position.z = -0.05;
  scene.add(back);
  const STEP = 4.8;
  for (let i = -2; i <= 2; i++) {
    const board = new Mesh(new RoundedBoxGeometry(11.6, 0.2, 1.5, 5, 0.04), stone);
    board.position.set(0, i * STEP, 0.75);
    const lip = new Mesh(new RoundedBoxGeometry(11.6, 0.035, 0.05, 3, 0.015), mat(0xe0a94a, 0.28, 0.85));
    lip.position.set(0, i * STEP - 0.04, 1.505);
    scene.add(board, lip);
  }
  shade(scene);
  // Licht aus dem Raum, damit die Bretter vorn nicht im Dunkeln liegen
  const room = shadowed(new DirectionalLight(0xffe9d2, 0.9), 1024);
  Object.assign(room.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  scene.add(room);
  const lamps: Lamp[] = [sky(scene, 0xbcd3e2, 1.4, 14, 0), { light: room, move: () => void room.position.set((rnd() - 0.5) * 16, 13 + rnd() * 8, 22) }];
  // Lichtleiste unter jedem Brett: beleuchtet Wand und Trophäen darunter
  for (let i = -1; i <= 2; i++) {
    const l = shadowed(new PointLight(0xffdcb4, 17, 9, 2), 512);
    scene.add(l);
    let n = 0;
    lamps.push({ light: l, move: () => void l.position.set((((n++ * 0.618) % 1) - 0.5) * 11, i * STEP - 0.24, 0.85) });
  }
  const camera = new PerspectiveCamera(6, w / h, 1, 200);
  // Ein Feld reicht von knapp über dem Brett darüber bis unter das eigene Brett
  const high = STEP;
  const far = high / 2 / Math.tan((3 * Math.PI) / 180);
  camera.position.set(0, 1.5 + far * 0.055, far);
  camera.lookAt(0, 1.5, 0);
  return develop(collect(scene, camera, w, h, lamps, 60), w, h, 1.0);
}

declare global {
  interface Window {
    __raum: Record<string, () => HTMLCanvasElement>;
  }
}
window.__raum = { nische: hall, regal: shelf };
