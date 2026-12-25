// Schaufenster: zeigt einzelne Modelle und Weltabschnitte im echten Spiellicht. Nur für die Entwicklung.
import '@fontsource-variable/inter';
// Aufruf: /grafik/schau/index.html?was=probe&stimmung=0&kam=x,y,z&ziel=x,y,z&fov=50
import { Color, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three';
import { Geo } from '../../src/game/view/mesh';
import { moodsOf } from '../../src/game/view/moods';
import { buildKit } from '../../src/game/view/world/parts';
import { baseOf, keyOf } from '../../src/game/view/world/names';
import type { ChunkKind } from '../../src/game/view/world/sequence';
import type { WorldId } from '../../src/modi/welten';
import { Pipeline, defaultLook, hdrSupported } from '../../src/game/view/pipeline';
import { U, setFeatures, solidMaterial } from '../../src/game/view/shading';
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
import { buildCrates, buildJars } from '../../src/game/view/models/kisten';
import { buildBarrier, buildCart, buildOverhead, buildTarp } from '../../src/game/view/models/obstacles';
import { SERPENTS, buildBlock, buildDrum, buildLintel, buildSerpent, buildTempleGate, buildTemplePanels, buildTrunk } from '../../src/game/view/models/tempel';
import { mat4 } from '../../src/game/view/mesh';
import { CHEST_HINGE, buildChest, buildKey, buildLid } from '../../src/game/view/models/schatz';
import { buildFist, buildGuardian } from '../../src/game/view/models/waechter';
import { LIVERIES, buildTram } from '../../src/game/view/models/tram';
import { signTexture } from '../../src/game/view/world/signs';
import { SkinnedMesh } from 'three';
import { loadFigure } from '../../src/game/view/figur/datei';
import { figureMaterial, figureUniforms } from '../../src/game/view/figur/material';
import { Rig } from '../../src/game/view/figur/skelett';
import { CAST_FIXED, CAST_MOVING, SunShadow } from '../../src/game/view/shadows';
import { Motion, type Gesture } from '../../src/game/view/figur/bewegung';
import { Runner, type Action } from '../../src/game/runner';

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
  m.layers.enable(CAST_FIXED);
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
  add(k.g, mats.solid, CAST_FIXED);
  add(k.glass, mats.glass, 0);
  add(k.leaf, mats.leaf, CAST_FIXED);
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
  g.g.use(q.get('welt') === 'tempel' ? 'tempelboden' : 'pflaster').quad([-30, 0, 20], [30, 0, 20], [30, 0, -40], [-30, 0, -40]);
  place(scene, g, 0);
  const list = (q.get('modell') ?? 'bahn0').split(',');
  const gap = Number(q.get('abstand') ?? 2.9);
  list.forEach((name, i) => {
    const k = new Kit(3, far);
    const v = parseInt(name.replace(/\D/g, '')) || 0;
    const n = name.replace(/\d/g, '');
    if (n === 'bahn') buildTram(k, LIVERIES[v]);
    if (n === 'kisten') buildCrates(k);
    if (n === 'kruege') buildJars(k);
    if (n === 'sperre') buildBarrier(k);
    if (n === 'wagen') buildCart(k);
    if (n === 'balken') buildOverhead(k);
    if (n === 'plane') buildTarp(k);
    if (n === 'block') buildBlock(k);
    if (n === 'trommel') buildDrum(k);
    if (n === 'sturz') buildLintel(k);
    if (n === 'stamm') buildTrunk(k);
    if (n === 'schlange') buildSerpent(k, SERPENTS[v]);
    if (n === 'waechter') {
      const w = v ? 'tempel' : 'stadt';
      k.push(mat4.move(0, 3.6, 0));
      buildGuardian(k, w);
      for (const s of [-1, 1]) {
        k.push(mat4.move(s * 2.8, -1.3, 0.8));
        buildFist(k, w, s);
        k.pop();
      }
      k.pop();
    }
    if (n === 'schluessel') {
      k.push(mat4.move(0, 0.8, 0).multiply(mat4.rotY(v)));
      buildKey(k);
      k.pop();
    }
    if (n === 'truhe') {
      buildChest(k);
      k.push(mat4.move(0, CHEST_HINGE.y, CHEST_HINGE.z).multiply(mat4.rotX(v * -1.95)));
      buildLid(k);
      k.pop();
    }
    if (n === 'tempeltor') {
      buildTempleGate(k);
      k.push(mat4.move(0, 3.84, 0));
      buildTemplePanels(k, [-2.5, 0, 2.5], 2.42, 1.42);
      k.pop();
    }
    console.log(name, 'fest', k.g.triangles, 'Glas', k.glass.triangles, 'Schilder', k.sign.triangles);
    const x = (i - (list.length - 1) / 2) * gap;
    if (n === 'muenze') {
      const m = new Mesh(coinGeo(far).build(), goldMaterial());
      m.position.set(x, 0.95, -0.5);
      m.rotation.y = 0.5 + i * 0.5;
      m.layers.enable(CAST_FIXED);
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
    place1(k.g, mats.solid, CAST_FIXED);
    place1(k.glass, mats.glass, 0);
    place1(k.sign, mats.sign, 0);
  });
}

/** Figuren in Grundhaltung von mehreren Seiten: ?id=juna&dreh=0,45,90,180&abstand=1.4 */
async function figur(scene: Scene) {
  const ground = new Kit(1, false);
  ground.g.use('pflaster').quad([-30, 0, 20], [30, 0, 20], [30, 0, -40], [-30, 0, -40]);
  place(scene, ground, 0);
  const ids = (q.get('id') ?? 'juna').split(',');
  const turns = (q.get('dreh') ?? '180,135,90,0').split(',').map(Number);
  const gap = Number(q.get('abstand') ?? 1.35);
  const all = ids.flatMap((id) => turns.map((t) => ({ id, t })));
  let i = 0;
  for (const { id, t } of all) {
    const d = await loadFigure(id, Number(q.get('tex') ?? 1024));
    const u = figureUniforms();
    u.uMapC.value = d.color;
    u.uMapN.value = d.relief;
    u.uMapP.value = d.params;
    if (d.head.eye) {
      u.uEye.value.set(d.head.eye.iris, d.head.eye.pupil, Number(q.get('lid') ?? 0), 0);
      u.uIris.value.fromArray(d.head.eye.color);
      u.uLid.value.fromArray(d.head.eye.lid);
    }
    u.uFill.value.setScalar(Number(q.get('fuell') ?? 0));
    const rig = new Rig(d.head);
    const m = new SkinnedMesh(d.geometry, figureMaterial(u));
    m.add(rig.root);
    m.skeleton = rig.skeleton;
    m.bindMatrix.makeScale(d.head.scale, d.head.scale, d.head.scale).setPosition(...d.head.lo);
    m.frustumCulled = false;
    m.layers.enable(CAST_MOVING);
    m.position.x = (i++ - (all.length - 1) / 2) * gap;
    m.rotation.y = (t * Math.PI) / 180;
    scene.add(m);
    console.log(id, d.geometry.index!.count / 3, 'Dreiecke', d.head.vertices, 'Punkte');
  }
}

/**
 * Bewegungen als Bilderreihe: ?id=juna&zeiten=1.0,1.1,…&tun=1.0:jump,1.5:slide&tempo=16&dreh=0&abstand=1.2&reihen=2
 * Jede Figur zeigt einen Zeitpunkt desselben Ablaufs – gerechnet mit der echten Spielfigur-Logik.
 * tun: jump, slide, left, right, crash, fist, both, magnet, shield, double, boost, wave, wrong, bump, coin
 */
async function bewegung(scene: Scene) {
  const ground = new Kit(1, false);
  ground.g.use('platten').quad([-60, 0, 20], [60, 0, 20], [60, 0, -40], [-60, 0, -40]);
  place(scene, ground, 0);
  const id = q.get('id') ?? 'juna';
  const times = (q.get('zeiten') ?? '1,1.05,1.1,1.15,1.2,1.25,1.3,1.35').split(',').map(Number);
  const acts = (q.get('tun') ?? '').split(',').filter(Boolean).map((a) => a.split(':')).map(([t, a]) => ({ t: Number(t), a }));
  const turn = (Number(q.get('dreh') ?? 0) * Math.PI) / 180;
  const gap = Number(q.get('abstand') ?? 1.25);
  const rows = Number(q.get('reihen') ?? 1);
  const speed = Number(q.get('tempo') ?? 16);
  const d = await loadFigure(id);
  const per = Math.ceil(times.length / rows);
  times.forEach((end, k) => {
    const u = figureUniforms();
    u.uMapC.value = d.color;
    u.uMapN.value = d.relief;
    u.uMapP.value = d.params;
    if (d.head.eye) {
      u.uEye.value.set(d.head.eye.iris, d.head.eye.pupil, 0, 0);
      u.uIris.value.fromArray(d.head.eye.color);
      u.uLid.value.fromArray(d.head.eye.lid);
    }
    u.uFill.value.setScalar(Number(q.get('fuell') ?? 0));
    const rig = new Rig(d.head);
    const motion = new Motion(rig);
    const runner = new Runner();
    let crash = -1;
    let boost = 0;
    const h = 1 / 60;
    for (let t = 0; t < end - 1e-6; t += h) {
      for (const a of acts) {
        if (a.t < t - 1e-6 || a.t >= t + h - 1e-6) continue;
        if (['jump', 'slide', 'left', 'right'].includes(a.a)) runner.input(a.a as Action);
        else if (a.a === 'crash') crash = 0;
        else if (a.a === 'bump') motion.bumped(1);
        else if (a.a === 'coin') motion.coin(1);
        else {
          motion.play(a.a as Gesture);
          if (a.a === 'boost') boost = 1;
        }
      }
      runner.update(h);
      if (crash >= 0) crash += h;
      if (crash > 1.25 && !q.has('aus')) crash = -1;
      motion.update({ dt: h, speed: crash >= 0 ? 0 : speed + boost * 6, moving: 1, x: runner.x, y: runner.y, vx: runner.vx, vy: runner.vy, airborne: runner.airborne, airTime: runner.airTime, fastFall: runner.fastFall, sliding: runner.sliding, slideLeft: runner.slideLeft, crashT: crash, over: q.has('aus'), relaxed: q.has('ruhig'), boost });
    }
    const m = new SkinnedMesh(d.geometry, figureMaterial(u));
    m.add(rig.root);
    m.skeleton = rig.skeleton;
    m.bindMatrix.makeScale(d.head.scale, d.head.scale, d.head.scale).setPosition(...d.head.lo);
    m.frustumCulled = false;
    m.layers.enable(CAST_MOVING);
    const row = Math.floor(k / per);
    m.position.set(((k % per) - (per - 1) / 2) * gap + (q.has('spur') ? runner.x : 0), runner.y, -row * Number(q.get('tiefe') ?? 3));
    m.rotation.y = turn;
    scene.add(m);
  });
}

/** Hintergrundfarbe der Porträts – abgestimmt auf Kleidung und Haare, alle in derselben Helligkeit. */
const BACKDROP: Record<string, [string, string]> = {
  juna: ['#a9dcd6', '#5fb3ad'],
  ben: ['#ffdf9a', '#f0b04a'],
  lia: ['#ffc4d2', '#ef7f9b'],
  kenji: ['#b5dcf7', '#6aaee0'],
  zoe: ['#ffc9a8', '#f2915f'],
  flinn: ['#c4e8c0', '#7fc088'],
  robo: ['#9db7dc', '#5b7bb0'],
  nova: ['#8d8ad6', '#4a4796'],
};

/** Porträt für Auswahl und Bestenliste: ?id=juna&dreh=205&kopf=-12,4 (Kopf drehen/neigen in Grad) */
async function portraet(scene: Scene) {
  const id = q.get('id') ?? 'juna';
  const d = await loadFigure(id);
  const u = figureUniforms();
  u.uMapC.value = d.color;
  u.uMapN.value = d.relief;
  u.uMapP.value = d.params;
  if (d.head.eye) {
    u.uEye.value.set(d.head.eye.iris, d.head.eye.pupil, 0, 0);
    u.uIris.value.fromArray(d.head.eye.color);
    u.uLid.value.fromArray(d.head.eye.lid);
  }
  u.uFill.value.setScalar(Number(q.get('fuell') ?? 0.3));
  const rig = new Rig(d.head);
  const motion = new Motion(rig);
  for (let t = 0; t < 1.2; t += 1 / 60) motion.update({ dt: 1 / 60, speed: 0, moving: 0, x: 0, y: 0, vx: 0, vy: 0, airborne: false, airTime: 0, fastFall: false, sliding: false, slideLeft: 0, crashT: -1, over: false, relaxed: true, boost: 0 });
  const m = new SkinnedMesh(d.geometry, figureMaterial(u));
  m.add(rig.root);
  m.skeleton = rig.skeleton;
  m.bindMatrix.makeScale(d.head.scale, d.head.scale, d.head.scale).setPosition(...d.head.lo);
  m.frustumCulled = false;
  m.layers.enable(CAST_MOVING);
  m.rotation.y = (Number(q.get('dreh') ?? 205) * Math.PI) / 180;
  scene.add(m);
  const lin = (h: string) => new Color(h).multiplyScalar(Number(q.get('grund') ?? 1));
  const [a, b] = BACKDROP[id] ?? BACKDROP.juna;
  const back = new Mesh(
    new PlaneGeometry(6, 6),
    new ShaderMaterial({
      uniforms: { a: { value: lin(a) }, b: { value: lin(b) } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 v; uniform vec3 a, b; void main() { gl_FragColor = vec4(mix(a, b, smoothstep(0.0, 0.17, distance(v, vec2(0.485, 0.56)))), 1.0); }',
    }),
  );
  back.position.set(0, 1.3, -1.6);
  scene.add(back);
}

/** Abschnitte mit ihren Namen aus sequence.ts: ?was=strecke&welt=tempel&folge=hof0,hof1m,pfadIn,pfad2,hoehleIn */
function strecke(scene: Scene) {
  const nah = Number(q.get('nah') ?? 3);
  const T = { entry: -1e6, exit: 1e6 };
  (q.get('folge') ?? 'hof0').split(',').forEach((s, i) => {
    const mirror = /\dm$/.test(s);
    const kind = s.replace(/\d+m?$/, '') as ChunkKind;
    const v = Number(/(\d+)m?$/.exec(s)?.[1] ?? 0);
    const far = i >= nah;
    const k = buildKit(keyOf(kind, v, far));
    const b = baseOf(kind);
    let n = k.triangles;
    if (b) {
      const base = buildKit(keyOf(b, 0, far));
      n += base.triangles;
      place(scene, base, -i * 24);
    }
    place(scene, k, -i * 24, mirror);
    if (kind === 'hoehleIn' || kind === 'tunnelIn') T.entry = -(i * 24 + 8);
    if (kind === 'hoehleOut' || kind === 'tunnelOut') T.exit = -(i * 24 + 16);
    console.log(s, far ? 'fern' : 'nah', 'zusammen', n, 'fest', k.g.triangles, 'Laub', k.leaf.triangles, 'Wasser', k.water.triangles, 'klar', k.clear.triangles);
  });
  if (T.entry > -1e5 || T.exit < 1e5) U.uTunnel.value.set(T.entry > -1e5 ? T.entry : 1e6, T.exit < 1e5 ? T.exit : -1e6, -1e6, 1e6);
}

/**
 * Laufbilder für das Startbild: eine Figur vor durchsichtigem Grund (?was=laufbild&id=juna&frei=1). __pose(art, k) stellt
 * sie auf den k-ten Teil eines Doppelschritts (lauf) oder eines Sprungs (sprung) und zeichnet neu.
 */
async function laufbild(scene: Scene) {
  const d = await loadFigure(q.get('id') ?? 'juna');
  const u = figureUniforms();
  u.uMapC.value = d.color;
  u.uMapN.value = d.relief;
  u.uMapP.value = d.params;
  if (d.head.eye) {
    u.uEye.value.set(d.head.eye.iris, d.head.eye.pupil, 0, 0);
    u.uIris.value.fromArray(d.head.eye.color);
    u.uLid.value.fromArray(d.head.eye.lid);
  }
  u.uFill.value.setScalar(Number(q.get('fuell') ?? 0.3));
  const rig = new Rig(d.head);
  const m = new SkinnedMesh(d.geometry, figureMaterial(u));
  m.add(rig.root);
  m.skeleton = rig.skeleton;
  m.bindMatrix.makeScale(d.head.scale, d.head.scale, d.head.scale).setPosition(...d.head.lo);
  m.frustumCulled = false;
  m.rotation.y = (Number(q.get('dreh') ?? -90) * Math.PI) / 180;
  scene.add(m);
  const speed = Number(q.get('tempo') ?? 11);
  window.__pose = (kind, k) => {
    // Jedes Bild entsteht aus demselben Ablauf, von vorn gerechnet: gleiche Zufallszahlen, gleiche Haltung
    let seed = 1;
    const random = Math.random;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const motion = new Motion(rig);
    const runner = new Runner();
    const h = 1 / 240;
    let from = -1;
    let left = -1;
    let air = 0;
    for (let t = 0; t < 8; t += h) {
      if (kind === 'sprung' && t >= 1.3 && from < 0) {
        runner.input('jump');
        from = t;
      }
      runner.update(h);
      if (runner.airborne) air = t - from;
      motion.update({ dt: h, speed, moving: 1, x: 0, y: runner.y, vx: 0, vy: runner.vy, airborne: runner.airborne, airTime: runner.airTime, fastFall: false, sliding: false, slideLeft: 0, crashT: -1, over: false, relaxed: q.has('locker'), boost: 0 });
      if (kind === 'lauf') {
        if (t >= 1.2 && left < 0 && motion.phase % 1 < 0.02) left = motion.phase;
        if (left >= 0 && motion.phase - left >= k) break;
      } else if (from >= 0 && (t - from >= k * JUMP_TIME || (!runner.airborne && t - from > 0.1))) break;
    }
    Math.random = random;
    return air;
  };
}
const JUMP_TIME = Number(q.get('sprungzeit') ?? 0.62);

const SCENES: Record<string, (s: Scene) => void | Promise<void>> = { probe, stadt, zone, strecke, modelle, figur, bewegung, portraet, laufbild };

declare global {
  interface Window {
    __pose: (art: 'lauf' | 'sprung', k: number) => number;
    __zeichne: (dz?: number) => void;
  }
}

async function main() {
  const frei = q.has('frei');
  const renderer = new WebGLRenderer({ antialias: frei, alpha: frei, preserveDrawingBuffer: true });
  document.body.appendChild(renderer.domElement);
  const W = innerWidth;
  const H = innerHeight;
  const pr = devicePixelRatio;
  renderer.setPixelRatio(pr);
  renderer.setSize(W, H, false);
  renderer.info.autoReset = false;
  const low = q.get('stufe') === 'low';
  const hdr = hdrSupported(renderer) && !low && !frei;
  setFeatures({ shadow: low ? 0 : 5, normalMaps: !low, direct: !hdr, lite: low });
  const scene = new Scene();
  const welt = (q.get('welt') ?? 'stadt') as WorldId;
  if (welt === 'tempel') {
    U.uBore.value.set(8.6, 12.4);
    U.uTube.value.setRGB(0.36, 0.94, 1.0);
  }
  const surf = new Surfaces(renderer, low ? 256 : 512, !low, 8, welt);
  const sky = new Sky(hdr);
  await Promise.all([surf.fetch().then((x) => surf.upload(x)), sky.load(), loadLeaves(renderer, welt), document.fonts.load('700 40px "Inter Variable"')]);
  const signs = { value: signTexture() };
  mats = { solid: solidMaterial(), glass: glassMaterial(), leaf: leafMaterial(hdr), sign: signMaterial(signs), clear: clearMaterial(), water: waterMaterial() };
  if (!frei) scene.add(sky.mesh);
  else renderer.setClearColor(0, 0);
  const schnee = q.get('schnee') === '1' && welt === 'stadt';
  const mood = moodsOf(welt, schnee)[Number(q.get('stimmung') ?? 0)];
  U.uSnow.value.set(schnee ? 1 : 0, 0);
  U.uSunDir.value.copy(mood.sunDir);
  U.uSunSide.value.set(mood.sunDir.x, 0.25, mood.sunDir.z).normalize();
  U.uSunCol.value.copy(mood.sunCol);
  U.uAmbSky.value.copy(mood.ambSky);
  U.uAmbGround.value.copy(mood.ambGround);
  U.uAmbSun.value.copy(mood.ambSun);
  U.uFogA.value.copy(mood.fogA);
  U.uFogB.value.copy(mood.fogB);
  U.uFogP.value.set(mood.fogStart, mood.fogDensity * Number(q.get('nebel') ?? 1), 0.03, 1);
  U.uLamp.value.set(1, mood.lamps, mood.windows, mood.wet);
  sky.apply(mood, 0);
  sky.capture(renderer);
  await (SCENES[q.get('was') ?? 'probe'] ?? probe)(scene);
  if (q.get('horizont') !== '0' && !['probe', 'portraet', 'laufbild'].includes(q.get('was') ?? 'probe')) scene.add(horizonMesh(welt));
  const cam = new PerspectiveCamera(Number(q.get('fov') ?? 64), W / H, Number(q.get('ab') ?? 0.1), 1200);
  cam.position.set(...vec(q.get('kam'), [0, 6, 9]));
  cam.lookAt(new Vector3(...vec(q.get('ziel'), [0, 1.4, -12])));
  cam.updateMatrixWorld();
  const licht = Number(q.get('licht') ?? 1);
  if (q.has('rand')) mood.vignette = Number(q.get('rand'));
  const look = { ...defaultLook(), exposure: mood.exposure * licht, contrast: mood.contrast, saturation: mood.saturation, bloom: mood.bloom, vignette: mood.vignette };
  look.shadowTint = mood.shadowTint as Color;
  look.lightTint = mood.lightTint as Color;
  U.uExposure.value = mood.exposure;
  const shadow = low ? null : new SunShadow(1280, 2560, 105, LEAF_TEX);
  const pipe = hdr ? new Pipeline(renderer, { samples: 4, bloom: true, shafts: true }) : null;
  pipe?.setSize(W * pr, H * pr);
  U.uTime.value = Number(q.get('zeit') ?? 3);
  const t0 = performance.now();
  renderer.info.reset();
  scene.updateMatrixWorld();
  const fixed: Mesh[] = [];
  scene.traverse((o) => o instanceof Mesh && o.layers.isEnabled(CAST_FIXED) && fixed.push(o));
  shadow?.render(renderer, (_view, solid, leaves) => fixed.forEach((m) => (m.material === mats.leaf ? leaves : solid).push(m)), [scene], cam.position.z);
  if (frei) {
    // ohne Nachbearbeitung stimmen die Materialien die Farben selbst ab
    U.uGrade.value.set((look.contrast - 1) * 3, look.saturation, 0, 0);
    U.uLo.value.copy(look.shadowTint);
    U.uHi.value.copy(look.lightTint);
    U.uEdge.value.set(0, 0, 0, 0);
  }
  const draw = () => {
    scene.updateMatrixWorld();
    if (pipe) pipe.render(scene, cam, look);
    else renderer.render(scene, cam);
  };
  draw();
  // Nachträglich verschieben und neu zeichnen (Bildstreifen, Laufbilder)
  window.__zeichne = (dz = 0) => {
    cam.position.z += dz;
    cam.updateMatrixWorld();
    draw();
  };
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  console.log('Bild', Math.round(performance.now() - t0), 'ms', renderer.info.render.calls, 'Aufrufe', renderer.info.render.triangles, 'Dreiecke', 'GL-Fehler', gl.getError());
  (window as unknown as { __fertig: boolean }).__fertig = true;
}
main().catch((e) => {
  console.error(e);
  (window as unknown as { __fertig: boolean }).__fertig = true;
});
