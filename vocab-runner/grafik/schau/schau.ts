// Schaufenster: zeigt einzelne Modelle und Weltabschnitte im echten Spiellicht. Nur für die Entwicklung.
import '@fontsource-variable/inter';
// Aufruf: /grafik/schau/index.html?was=probe&stimmung=0&kam=x,y,z&ziel=x,y,z&fov=50
import { Color, Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { Geo } from '../../src/game/view/mesh';
import { MOODS } from '../../src/game/view/moods';
import { Pipeline, defaultLook, hdrSupported } from '../../src/game/view/pipeline';
import { U, setFeatures, solidMaterial } from '../../src/game/view/shading';
import { CAST_LEAVES, CAST_STATIC, SunShadow } from '../../src/game/view/shadows';
import { Sky } from '../../src/game/view/sky';
import { Surfaces } from '../../src/game/view/surfaces';
import { LEAF_TEX, clearMaterial, glassMaterial, leafMaterial, loadLeaves, signMaterial, waterMaterial } from '../../src/game/view/materials';
import { buildCity, cityBase } from '../../src/game/view/world/city';
import { buildBridge } from '../../src/game/view/world/bridge';
import { horizonMesh } from '../../src/game/view/world/horizon';
import { buildPark, buildParkEdge, parkBase } from '../../src/game/view/world/park';
import { buildStation } from '../../src/game/view/world/station';
import { buildTunnel } from '../../src/game/view/world/tunnel';
import { Kit } from '../../src/game/view/world/kit';
import { goldMaterial } from '../../src/game/view/materials';
import { coinGeo } from '../../src/game/view/models/coin';
import { buildBarrier, buildCart, buildOverhead, buildTarp } from '../../src/game/view/models/obstacles';
import { LIVERIES, buildTram } from '../../src/game/view/models/tram';
import { signTexture } from '../../src/game/view/world/signs';

const q = new URLSearchParams(location.search);
const vec = (s: string | null, d: [number, number, number]) => (s ? (s.split(',').map(Number) as [number, number, number]) : d);

function probe(scene: Scene) {
  const g = new Geo();
  g.use('schotter').quad([-3.75, 0, 0], [3.75, 0, 0], [3.75, 0, -48], [-3.75, 0, -48]);
  for (let z = -0.3; z > -48; z -= 0.6) for (const x of [-2.5, 0, 2.5]) g.use('beton', { tint: 0xcfc8be }).bevel(x - 1.1, 0, z - 0.13, x + 1.1, 0.12, z + 0.13, 0.03, 'b');
  for (const l of [-2.5, 0, 2.5])
    for (const s of [-0.72, 0.72]) {
      g.use('metall', { metal: 1, gloss: 0.35, turn: false, tint: 0xd8d8dc }).extrude([[l + s + 0.036, 0.25], [l + s + 0.03, 0.262], [l + s - 0.03, 0.262], [l + s - 0.036, 0.25]], -48, 0);
      g.use('lack', { tint: 0x7a5a45 }).extrude([[l + s + 0.07, 0.12], [l + s + 0.012, 0.15], [l + s + 0.012, 0.21], [l + s + 0.036, 0.225], [l + s + 0.036, 0.25]], -48, 0, { smooth: 30 });
      g.extrude([[l + s - 0.036, 0.25], [l + s - 0.036, 0.225], [l + s - 0.012, 0.21], [l + s - 0.012, 0.15], [l + s - 0.07, 0.12]], -48, 0, { smooth: 30 });
    }
  g.use('platten').box(-8, 0, -48, -4.15, 0.2, 0, 'b').box(4.15, 0, -48, 8, 0.2, 0, 'b');
  g.use('ziegel').box(-14, 0.2, -30, -8, 9, 0, 'b');
  g.use('putz', { tint: 0xf0d9b8 }).box(8, 0.2, -20, 14, 7, 0, 'b');
  g.use('quader', { tint: 0xe9dcc6 }).box(8, 0.2, -48, 14, 11, -24, 'b');
  g.use('dachziegel').quad([-7.6, 9, 0], [-7.6, 9, -30], [-11, 12, -30], [-11, 12, 0]);
  g.use('lack', { tint: 0xc43c2c, gloss: 0.4 }).bevel(-0.9, 0.3, -8.3, 0.9, 1.1, -8.1, 0.04);
  g.use('metall', { metal: 1, tint: 0xffd27a, gloss: 0.4 }).lathe(2.5, 0.3, -6, [[0.02, 0], [0.4, 0.02], [0.45, 0.3], [0.3, 0.6], [0.32, 0.9], [0.02, 1]], 24);
  g.use('holz').bevel(5, 0.6, -10, 7, 0.7, -8, 0.03);
  g.use('laub').bevel(4.6, 0.2, -20, 5.6, 1.3, -12, 0.2);
  g.use('gras').quad([4.4, 0.21, -21], [7.8, 0.21, -21], [7.8, 0.21, -40], [4.4, 0.21, -40]);
  const geo = g.build(64);
  const m = new Mesh(geo, solidMaterial());
  m.scale.setScalar(64);
  m.layers.enable(CAST_STATIC);
  scene.add(m);
}

type Mats = { solid: ReturnType<typeof solidMaterial>; glass: ReturnType<typeof glassMaterial>; leaf: ReturnType<typeof leafMaterial>; sign: ReturnType<typeof signMaterial>; clear: ReturnType<typeof clearMaterial>; water: ReturnType<typeof waterMaterial> };
let mats: Mats;
function place(scene: Scene, k: Kit, z: number, mirror = false) {
  const add = (geo: Geo, m: Mats[keyof Mats], cast: number) => {
    if (!geo.ni) return;
    const mesh = new Mesh(geo.build(64), m);
    mesh.scale.set(mirror ? -64 : 64, 64, 64);
    mesh.position.z = z;
    if (cast) mesh.layers.enable(cast);
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  add(k.g, mats.solid, CAST_STATIC);
  add(k.glass, mats.glass, 0);
  add(k.leaf, mats.leaf, CAST_LEAVES);
  add(k.clear, mats.clear, 0);
  add(k.water, mats.water, 0);
  add(mirror ? k.signMirrored : k.sign, mats.sign, 0);
}

/** Stadtstraße: ?folge=0,1,2 – Varianten hintereinander, ab dem vierten Abschnitt einfache Fassung. */
function stadt(scene: Scene) {
  const list = (q.get('folge') ?? '0,1,2,3,4,5').split(',');
  const nah = Number(q.get('nah') ?? 3);
  const t0 = performance.now();
  let n0 = 0;
  let n1 = 0;
  list.forEach((s, i) => {
    const mirror = s.endsWith('m');
    const v = parseInt(s);
    const far = i >= nah;
    const base = new Kit(5, far);
    cityBase(base);
    const k = new Kit(100 + v, far);
    buildCity(k, v);
    if (far) n1 += k.triangles + base.triangles;
    else n0 += k.triangles + base.triangles;
    if (i < 1) console.log('Abschnitt', v, 'fest', k.g.triangles, 'Glas', k.glass.triangles, 'Laub', k.leaf.triangles, 'Schilder', k.sign.triangles, 'Grund', base.triangles, 'Punkte', k.g.nv);
    place(scene, base, -i * 24);
    place(scene, k, -i * 24, mirror);
  });
  console.log('Bauzeit', Math.round(performance.now() - t0), 'ms', 'nah', n0, 'fern', n1);
}

/** Beliebige Abschnitte: ?folge=c0,c3m,si,s0,se,ti,t1,to,bi,b0,bo,pi0,p1,po1 */
function zone(scene: Scene) {
  const list = (q.get('folge') ?? 'c0').split(',');
  const nah = Number(q.get('nah') ?? 3);
  const t0 = performance.now();
  let n0 = 0;
  let n1 = 0;
  const T = { entry: -1e6, exit: 1e6 };
  list.forEach((s, i) => {
    const mirror = s.endsWith('m');
    const v = parseInt(s.replace(/\D/g, '')) || 0;
    const far = i >= nah;
    const kind = s.replace(/\d|m$/g, '');
    const k = new Kit(100 + v + kind.length * 17, far);
    const base = new Kit(5, far);
    if (kind === 'c') { cityBase(base); buildCity(k, v); }
    else if (kind === 'p') { parkBase(base); buildPark(k, v); }
    else if (kind === 'pi' || kind === 'po') { parkBase(base); buildParkEdge(k, kind === 'pi', v); }
    else if (kind[0] === 's') buildStation(k, kind === 'si' ? 'start' : kind === 'se' ? 'end' : 'mid', v);
    else if (kind[0] === 't') { buildTunnel(k, kind === 'ti' ? 'in' : kind === 'to' ? 'out' : 'mid', v); if (kind === 'ti') T.entry = -(i * 24 + 8); if (kind === 'to') T.exit = -(i * 24 + 16); }
    else if (kind[0] === 'b') buildBridge(k, kind === 'bi' ? 'in' : kind === 'bo' ? 'out' : 'mid', v);
    if (far) n1 += k.triangles + base.triangles;
    else n0 += k.triangles + base.triangles;
    console.log(s, far ? 'fern' : 'nah', 'fest', k.g.triangles, 'Glas', k.glass.triangles, 'Laub', k.leaf.triangles, 'Schilder', k.sign.triangles, 'klar', k.clear.triangles, 'Wasser', k.water.triangles, 'Grund', base.triangles);
    place(scene, base, -i * 24);
    place(scene, k, -i * 24, mirror);
  });
  if (T.entry > -1e5 || T.exit < 1e5) U.uTunnel.value.set(T.entry > -1e5 ? T.entry : 1e6, T.exit < 1e5 ? T.exit : -1e6, -1e6, 1e6);
  console.log('Bauzeit', Math.round(performance.now() - t0), 'ms', 'nah', n0, 'fern', n1);
}

/** Modelle nebeneinander: ?modell=bahn,sperre,wagen,balken,plane,muenze&fern=1 */
function modelle(scene: Scene) {
  const far = q.has('fern');
  const g = new Kit(1, false);
  g.g.use('pflaster').quad([-30, 0, 20], [30, 0, 20], [30, 0, -40], [-30, 0, -40]);
  place(scene, g, 0);
  const list = (q.get('modell') ?? 'bahn0').split(',');
  const gap = Number(q.get('abstand') ?? 2.9);
  list.forEach((name, i) => {
    const k = new Kit(3, far);
    const v = parseInt(name.replace(/\D/g, '')) || 0;
    const n = name.replace(/\d/g, '');
    if (n === 'bahn') buildTram(k, LIVERIES[v]);
    if (n === 'sperre') buildBarrier(k);
    if (n === 'wagen') buildCart(k);
    if (n === 'balken') buildOverhead(k);
    if (n === 'plane') buildTarp(k);
    console.log(name, 'fest', k.g.triangles, 'Glas', k.glass.triangles, 'Schilder', k.sign.triangles);
    const x = (i - (list.length - 1) / 2) * gap;
    if (n === 'muenze') {
      const m = new Mesh(coinGeo(far).build(), goldMaterial());
      m.position.set(x, 0.95, -0.5);
      m.rotation.y = 0.5 + i * 0.5;
      m.layers.enable(CAST_STATIC);
      scene.add(m);
      console.log('Münze', coinGeo(far).triangles);
      return;
    }
    const place1 = (geo: Geo, m: Mats[keyof Mats], cast: number) => {
      if (!geo.ni) return;
      const mesh = new Mesh(geo.build(), m);
      mesh.position.set(x, 0, 0);
      if (cast) mesh.layers.enable(cast);
      mesh.frustumCulled = false;
      scene.add(mesh);
    };
    place1(k.g, mats.solid, CAST_STATIC);
    place1(k.glass, mats.glass, 0);
    place1(k.sign, mats.sign, 0);
  });
}

const SCENES: Record<string, (s: Scene) => void | Promise<void>> = { probe, stadt, zone, modelle };

async function main() {
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  document.body.appendChild(renderer.domElement);
  const W = innerWidth;
  const H = innerHeight;
  const pr = devicePixelRatio;
  renderer.setPixelRatio(pr);
  renderer.setSize(W, H, false);
  renderer.info.autoReset = false;
  const low = q.get('stufe') === 'low';
  const hdr = hdrSupported(renderer) && !low;
  setFeatures({ shadow: low ? 0 : 5, normalMaps: !low, direct: !hdr });
  const scene = new Scene();
  const surf = new Surfaces(renderer, low ? 256 : 512, !low);
  const sky = new Sky(hdr);
  await Promise.all([surf.load(), sky.load(), loadLeaves(renderer), document.fonts.load('700 40px "Inter Variable"')]);
  const signs = { value: signTexture() };
  mats = { solid: solidMaterial(), glass: glassMaterial(), leaf: leafMaterial(hdr), sign: signMaterial(signs), clear: clearMaterial(), water: waterMaterial() };
  scene.add(sky.mesh);
  const mood = MOODS[Number(q.get('stimmung') ?? 0)];
  U.uSunDir.value.copy(mood.sunDir);
  U.uSunCol.value.copy(mood.sunCol);
  U.uAmbSky.value.copy(mood.ambSky);
  U.uAmbGround.value.copy(mood.ambGround);
  U.uAmbSun.value.copy(mood.ambSun);
  U.uFogA.value.copy(mood.fogA);
  U.uFogB.value.copy(mood.fogB);
  U.uFogP.value.set(mood.fogStart, mood.fogDensity, 0.03, 1);
  U.uLamp.value.set(1, mood.lamps, mood.windows, mood.wet);
  sky.apply(mood, 0);
  sky.capture(renderer);
  await (SCENES[q.get('was') ?? 'probe'] ?? probe)(scene);
  if (q.get('was') !== 'probe') scene.add(horizonMesh());
  const cam = new PerspectiveCamera(Number(q.get('fov') ?? 64), W / H, 0.1, 1200);
  cam.position.set(...vec(q.get('kam'), [0, 6, 9]));
  cam.lookAt(new Vector3(...vec(q.get('ziel'), [0, 1.4, -12])));
  cam.updateMatrixWorld();
  const licht = Number(q.get('licht') ?? 1);
  const look = { ...defaultLook(), exposure: mood.exposure * licht, contrast: mood.contrast, saturation: mood.saturation, bloom: mood.bloom, vignette: mood.vignette };
  look.shadowTint = mood.shadowTint as Color;
  look.lightTint = mood.lightTint as Color;
  U.uExposure.value = mood.exposure;
  const shadow = low ? null : new SunShadow(1280, 2560, 105, LEAF_TEX);
  const pipe = hdr ? new Pipeline(renderer, { samples: 4, bloom: true, shafts: true }) : null;
  pipe?.setSize(W * pr, H * pr);
  const t0 = performance.now();
  renderer.info.reset();
  shadow?.render(renderer, scene, cam.position.z);
  if (pipe) pipe.render(scene, cam, look);
  else renderer.render(scene, cam);
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  console.log('Bild', Math.round(performance.now() - t0), 'ms', renderer.info.render.calls, 'Aufrufe', renderer.info.render.triangles, 'Dreiecke', 'GL-Fehler', gl.getError());
  (window as unknown as { __fertig: boolean }).__fertig = true;
}
main().catch((e) => {
  console.error(e);
  (window as unknown as { __fertig: boolean }).__fertig = true;
});
