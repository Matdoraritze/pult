// Die Spielfigur: eine einzige SkinnedMesh (1 Draw Call) aus einfachen, runden Formen, prozedural animiert.
// Läuft in −z-Richtung; die Kamera sieht meist den Rücken. Aussehen je Figur aus characters.ts – alle Figuren
// teilen Skelett und Bewegungen.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  MeshLambertMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smoothstep } from '../util';
import { characterById, type Look } from '../characters';
import { GeoBuilder, at, rotX, rotY, rotZ } from './builder';

const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'] as const;
type BoneName = (typeof BONES)[number];

// Gelenkpositionen in der Grundhaltung (Modellraum, Füße bei y = 0)
const J = {
  hips: new Vector3(0, 0.9, 0),
  spine: new Vector3(0, 0.98, 0),
  chest: new Vector3(0, 1.18, 0),
  neck: new Vector3(0, 1.41, 0),
  head: new Vector3(0, 1.47, 0),
  armL: new Vector3(-0.235, 1.35, 0),
  foreL: new Vector3(-0.25, 1.08, 0),
  armR: new Vector3(0.235, 1.35, 0),
  foreR: new Vector3(0.25, 1.08, 0),
  thighL: new Vector3(-0.1, 0.88, 0),
  shinL: new Vector3(-0.1, 0.48, 0),
  footL: new Vector3(-0.1, 0.09, 0),
  thighR: new Vector3(0.1, 0.88, 0),
  shinR: new Vector3(0.1, 0.48, 0),
  footR: new Vector3(0.1, 0.09, 0),
};

const PARENT: Record<BoneName, BoneName | null> = {
  root: null,
  hips: 'root',
  spine: 'hips',
  chest: 'spine',
  neck: 'chest',
  head: 'neck',
  armL: 'chest',
  foreL: 'armL',
  armR: 'chest',
  foreR: 'armR',
  thighL: 'hips',
  shinL: 'thighL',
  footL: 'shinL',
  thighR: 'hips',
  shinR: 'thighR',
  footR: 'shinR',
};

function capsule(r: number, len: number) {
  return new CapsuleGeometry(r, len, 3, 10, 1);
}
const roundBox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);
const sphere = (r: number, ws = 14, hs = 10) => new SphereGeometry(r, ws, hs);
/** Obere Halbkugel (Mützen, Kappen). */
const dome = (r: number, ws = 18, hs = 8) => new SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2);
const cyl = (r: number, h: number, seg = 14) => new CylinderGeometry(r, r, h, seg);
const sm = (x: number, y: number, z: number, sx: number, sy: number, sz: number, r?: Matrix4) => {
  const t = new Matrix4().makeTranslation(x, y, z);
  if (r) t.multiply(r);
  return t.scale(new Vector3(sx, sy, sz));
};
const shade = (c: number, k: number) => new Color(c).multiplyScalar(k);

/** Teile der Figur je Knochen – Formen und Farben aus dem Aussehen (Look). */
function buildParts(L: Look): Map<BoneName, GeoBuilder> {
  const parts = new Map<BoneName, GeoBuilder>();
  const b = (n: BoneName) => {
    if (!parts.has(n)) parts.set(n, new GeoBuilder());
    return parts.get(n)!;
  };
  const m = (x: number, y: number, z: number, r?: Matrix4) => at(x, y, z, r);
  const robot = L.topStyle === 'robot';
  const fur = L.topStyle === 'fur';
  const suit = L.topStyle === 'suit';
  const jersey = L.topStyle === 'jersey';

  // Becken + Hose
  const hp = b('hips');
  hp.geometry(roundBox(0.33, 0.2, 0.21, 0.07), m(0, 0.88, 0), L.pants);
  if (robot || suit) hp.geometry(roundBox(0.355, 0.055, 0.23, 0.025), m(0, 0.965, 0), L.topDark);
  if (L.tail) {
    // buschiger Schwanz, schwingt mit der Hüfte
    hp.geometry(sphere(0.08, 12, 10), sm(0, 0.84, 0.19, 0.85, 0.85, 1.35, rotX(-0.35)), L.top);
    hp.geometry(sphere(0.1, 14, 10), sm(0, 0.92, 0.33, 0.9, 0.9, 1.4, rotX(-0.6)), L.top);
    hp.geometry(sphere(0.078, 12, 10), sm(0, 1.02, 0.45, 0.95, 0.95, 1.2, rotX(-0.8)), L.accent);
  }

  // Unterer Rumpf
  const sp = b('spine');
  sp.geometry(roundBox(0.37, 0.26, 0.23, 0.09), m(0, 1.04, 0), jersey ? L.top : L.topDark);
  if (L.topStyle === 'hoodie') sp.geometry(roundBox(0.24, 0.1, 0.05, 0.03), m(0, 1.02, -0.11), L.topDark); // Bauchtasche
  if (L.topStyle === 'jacket') sp.geometry(roundBox(0.018, 0.22, 0.02, 0.008), m(0, 1.05, -0.116), L.accent); // Reißverschluss
  if (fur) sp.geometry(sphere(0.12, 12, 8), sm(0, 1.05, -0.08, 1.1, 1.15, 0.5), L.accent); // Bauch
  if (robot) for (const y of [0.98, 1.06]) sp.geometry(roundBox(0.26, 0.018, 0.02, 0.008), m(0, y, -0.116), L.topDark);

  // Oberkörper
  const ch = b('chest');
  ch.geometry(roundBox(0.42, 0.3, 0.25, 0.1), m(0, 1.27, 0), L.top);
  switch (L.topStyle) {
    case 'hoodie':
      ch.geometry(sphere(0.13, 12, 8), sm(0, 1.4, 0.08, 1.25, 0.7, 0.9), L.topDark); // Kapuze
      for (const x of [-0.045, 0.045]) ch.geometry(capsule(0.008, 0.09), m(x, 1.32, -0.13), L.accent); // Kordeln
      break;
    case 'jacket':
      ch.geometry(roundBox(0.25, 0.075, 0.21, 0.035), m(0, 1.415, 0), L.topDark); // Kragen
      ch.geometry(roundBox(0.018, 0.27, 0.02, 0.008), m(0, 1.26, -0.126), L.accent);
      ch.geometry(roundBox(0.43, 0.035, 0.255, 0.015), m(0, 1.3, 0), L.accent); // Streifen
      break;
    case 'jersey':
      ch.geometry(roundBox(0.43, 0.055, 0.258, 0.025), m(0, 1.22, 0), L.accent);
      ch.geometry(roundBox(0.15, 0.13, 0.012, 0.03), m(0, 1.31, 0.127), L.accent); // Rückennummer-Feld
      ch.geometry(roundBox(0.06, 0.07, 0.014, 0.012), m(0, 1.31, 0.132), L.topDark);
      break;
    case 'fur':
      ch.geometry(sphere(0.13, 12, 10), sm(0, 1.25, -0.09, 1.1, 1.1, 0.5), L.accent);
      ch.geometry(sphere(0.12, 12, 8), sm(0, 1.4, 0.04, 1.3, 0.55, 1.0), L.topDark); // Nackenfell
      break;
    case 'robot':
      ch.geometry(cyl(0.07, 0.03, 18).rotateX(Math.PI / 2), m(0, 1.29, -0.123), L.topDark);
      ch.geometry(cyl(0.05, 0.04, 18).rotateX(Math.PI / 2), m(0, 1.29, -0.128), L.accent); // Leuchtkern
      for (const x of [-0.2, 0.2]) ch.geometry(sphere(0.055, 10, 8), m(x, 1.38, 0), L.topDark);
      ch.geometry(roundBox(0.22, 0.16, 0.03, 0.02), m(0, 1.27, 0.13), L.topDark);
      for (const y of [1.23, 1.27, 1.31]) ch.geometry(roundBox(0.16, 0.015, 0.012, 0.005), m(0, y, 0.147), L.accent);
      break;
    case 'suit':
      ch.geometry(roundBox(0.18, 0.1, 0.06, 0.02), m(0, 1.24, -0.13), L.topDark); // Bedienfeld
      [L.accent, 0x34c759, 0x0a84ff].forEach((c, i) => ch.geometry(cyl(0.014, 0.02, 10).rotateX(Math.PI / 2), m(-0.05 + i * 0.05, 1.245, -0.163), c));
      ch.geometry(cyl(0.135, 0.05, 22), m(0, 1.425, 0), L.topDark); // Helmring
      ch.geometry(roundBox(0.07, 0.045, 0.012, 0.01), m(-0.17, 1.34, -0.1, rotY(0.5)), L.accent); // Abzeichen
      break;
  }
  if (L.pack?.kind === 'backpack') {
    ch.geometry(roundBox(0.3, 0.36, 0.14, 0.06), m(0, 1.2, 0.18), L.pack.color);
    ch.geometry(roundBox(0.22, 0.14, 0.05, 0.03), m(0, 1.11, 0.26), L.pack.dark);
    ch.geometry(roundBox(0.06, 0.03, 0.02, 0.01), m(0, 1.36, 0.255), 0xf2f2f2);
    for (const x of [-0.12, 0.12]) ch.geometry(roundBox(0.045, 0.3, 0.03, 0.012), m(x, 1.29, -0.12), L.pack.dark);
  } else if (L.pack?.kind === 'tank') {
    ch.geometry(roundBox(0.34, 0.42, 0.16, 0.06), m(0, 1.21, 0.19), L.pack.color);
    for (const x of [-0.085, 0.085]) {
      ch.geometry(cyl(0.055, 0.34, 16), m(x, 1.21, 0.29), L.pack.dark);
      ch.geometry(cyl(0.035, 0.04, 12), m(x, 1.4, 0.29), 0x8a9199);
    }
    ch.geometry(roundBox(0.05, 0.03, 0.02, 0.008), m(0, 1.36, 0.275), L.accent);
  }

  // Hals + Kopf
  if (robot) b('neck').geometry(cyl(0.045, 0.09, 12), m(0, 1.44, 0), L.topDark);
  else b('neck').geometry(capsule(0.055, 0.06), m(0, 1.44, 0), L.skin);
  const hd = b('head');
  const H = 1.62;
  if (L.head === 'robot') {
    hd.geometry(roundBox(0.3, 0.27, 0.28, 0.08), m(0, H + 0.02, 0), L.headColor);
    hd.geometry(roundBox(0.25, 0.095, 0.03, 0.035), m(0, H + 0.035, -0.135), 0x1b2430); // Visier
    for (const x of [-0.056, 0.056]) hd.geometry(sphere(0.026, 10, 8), sm(x, H + 0.035, -0.15, 1.3, 0.75, 0.5), L.headColor2);
    hd.geometry(roundBox(0.1, 0.018, 0.012, 0.006), m(0, H - 0.065, -0.141), shade(L.headColor, 0.7));
    for (const x of [-0.158, 0.158]) hd.geometry(cyl(0.052, 0.04, 16).rotateZ(Math.PI / 2), m(x, H + 0.02, 0), L.topDark);
    hd.geometry(cyl(0.008, 0.13, 6), m(0.07, H + 0.21, 0.03), L.topDark);
    hd.geometry(sphere(0.026, 10, 8), m(0.07, H + 0.285, 0.03), 0xff453a);
  } else if (L.head === 'helmet') {
    hd.geometry(sphere(0.235, 22, 16), m(0, H + 0.025, 0), L.headColor);
    hd.geometry(sphere(0.19, 22, 14), sm(0, H + 0.02, -0.13, 1, 0.8, 0.6), L.headColor2); // goldenes Visier (ragt vorn heraus)
    hd.geometry(roundBox(0.05, 0.04, 0.05, 0.012), m(0.205, H + 0.09, -0.04), L.accent); // Lampe
    hd.geometry(cyl(0.006, 0.1, 6), m(-0.17, H + 0.2, 0.06, rotZ(0.3)), 0x8a9199); // Antenne
  } else if (L.head === 'fox') {
    hd.geometry(sphere(0.165, 18, 14), sm(0, H, 0, 1.0, 0.95, 1.05), L.skin);
    hd.geometry(sphere(0.085, 14, 10), sm(0, H - 0.045, -0.15, 0.9, 0.68, 1.3), L.headColor); // Schnauze
    hd.geometry(sphere(0.026, 10, 8), m(0, H - 0.03, -0.255), L.headColor2); // Nase
    for (const x of [-0.085, 0.085]) hd.geometry(sphere(0.07, 12, 8), sm(x, H - 0.065, -0.085, 1, 0.8, 0.9), L.headColor);
    for (const sd of [-1, 1]) {
      hd.geometry(new ConeGeometry(0.065, 0.16, 12), m(sd * 0.1, H + 0.17, 0.01, rotZ(-sd * 0.32)), L.skin);
      hd.geometry(new ConeGeometry(0.04, 0.1, 10), m(sd * 0.097, H + 0.16, -0.022, rotZ(-sd * 0.32)), L.headColor);
      hd.geometry(new ConeGeometry(0.034, 0.055, 10), m(sd * 0.125, H + 0.245, 0.01, rotZ(-sd * 0.32)), L.headColor2);
    }
    for (const x of [-0.064, 0.064]) hd.geometry(sphere(0.024, 8, 6), sm(x, H + 0.03, -0.148, 0.85, 1.15, 0.5), L.eye);
  } else {
    hd.geometry(sphere(0.165, 18, 14), m(0, H, 0), L.skin);
    // Haare
    if (L.hairStyle === 'short' || L.hairStyle === 'ponytail') {
      hd.geometry(sphere(0.172, 18, 12), sm(0, H + 0.045, 0.022, 1.0, 0.86, 1.0), L.hair);
      if (L.hairStyle === 'short') hd.geometry(sphere(0.07, 10, 8), sm(0.05, H + 0.15, -0.09, 1.6, 0.55, 1), L.hair); // Strähne
      else {
        hd.geometry(sphere(0.06, 10, 8), m(0, H + 0.08, 0.17), L.accent); // Haargummi
        hd.geometry(capsule(0.05, 0.16), m(0, H - 0.03, 0.22, rotX(0.45)), L.hair);
        hd.geometry(sphere(0.045, 10, 8), m(0, H - 0.12, 0.26), L.hair);
      }
    } else if (L.hairStyle === 'curly') {
      hd.geometry(sphere(0.18, 18, 12), sm(0, H + 0.05, 0.02, 1.02, 0.9, 1.02), L.hair);
      const puffs: [number, number, number][] = [
        [0, 0.2, 0.02], [0.1, 0.17, -0.06], [-0.1, 0.17, -0.06], [0.13, 0.12, 0.08], [-0.13, 0.12, 0.08], [0, 0.15, 0.13], [0.15, 0.04, 0.02], [-0.15, 0.04, 0.02], [0.07, 0.08, 0.16], [-0.07, 0.08, 0.16],
      ];
      for (const [x, y, z] of puffs) hd.geometry(sphere(0.075, 10, 8), m(x, H + y, z), L.hair);
    }
    if (L.head !== 'headphones') for (const x of [-0.158, 0.158]) hd.geometry(sphere(0.04, 8, 6), m(x, H - 0.02, 0.005), L.skin); // Ohren
    for (const x of [-0.058, 0.058]) hd.geometry(sphere(0.024, 8, 6), sm(x, H - 0.005, -0.152, 0.8, 1.15, 0.5), L.eye);
    hd.geometry(sphere(0.02, 8, 6), sm(0, H - 0.055, -0.16, 1.6, 0.6, 0.6), shade(L.skin, 0.82)); // Mund
    if (L.glasses) {
      for (const x of [-0.058, 0.058]) hd.geometry(new TorusGeometry(0.036, 0.008, 6, 18), m(x, H - 0.003, -0.166), 0x1d1d1f);
      hd.geometry(roundBox(0.04, 0.008, 0.008, 0.003), m(0, H + 0.004, -0.168), 0x1d1d1f);
      for (const x of [-0.15, 0.15]) hd.geometry(roundBox(0.008, 0.008, 0.15, 0.003), m(x, H, -0.09), 0x1d1d1f);
    }
    switch (L.head) {
      case 'cap':
        hd.geometry(dome(0.18), sm(0, H + 0.05, 0.005, 1.0, 0.78, 1.0), L.headColor);
        hd.geometry(roundBox(0.2, 0.022, 0.14, 0.01), m(0, H + 0.06, 0.2, rotX(-0.18)), L.headColor2); // Schirm nach hinten
        hd.geometry(sphere(0.02, 8, 6), m(0, H + 0.19, 0.005), L.headColor2);
        hd.geometry(roundBox(0.1, 0.035, 0.02, 0.01), m(0, H + 0.07, 0.17), shade(L.headColor, 0.8)); // Verschluss
        break;
      case 'beanie':
        hd.geometry(dome(0.183), sm(0, H + 0.03, 0.005, 1.0, 1.02, 1.0), L.headColor);
        hd.geometry(new TorusGeometry(0.172, 0.032, 8, 26).rotateX(Math.PI / 2), m(0, H + 0.045, 0.005), shade(L.headColor, 0.88));
        hd.geometry(sphere(0.052, 10, 8), m(0, H + 0.225, 0.005), L.headColor2);
        break;
      case 'headphones':
        hd.geometry(new TorusGeometry(0.188, 0.018, 8, 24, Math.PI), m(0, H + 0.0, 0.0), L.headColor);
        for (const x of [-0.178, 0.178]) {
          hd.geometry(cyl(0.066, 0.055, 18).rotateZ(Math.PI / 2), m(x, H - 0.01, 0), L.headColor);
          hd.geometry(cyl(0.045, 0.06, 16).rotateZ(Math.PI / 2), m(x * 1.06, H - 0.01, 0), L.headColor2);
        }
        break;
      case 'headband':
        hd.geometry(new TorusGeometry(0.168, 0.024, 8, 28).rotateX(Math.PI / 2), m(0, H + 0.075, 0.0), L.headColor);
        hd.geometry(roundBox(0.06, 0.03, 0.02, 0.008), m(0, H + 0.075, -0.17), L.headColor2);
        break;
    }
  }

  // Arme
  for (const [side, up, fo] of [[-1, 'armL', 'foreL'], [1, 'armR', 'foreR']] as const) {
    const u = b(up);
    const f = b(fo);
    if (jersey) {
      u.geometry(capsule(0.068, 0.06), m(side * 0.245, 1.285, 0), L.top); // kurzer Ärmel
      u.geometry(capsule(0.052, 0.15), m(side * 0.245, 1.2, 0), L.skin);
      f.geometry(capsule(0.048, 0.15), m(side * 0.25, 0.955, 0), L.skin);
      f.geometry(capsule(0.052, 0.02), m(side * 0.25, 0.86, 0), L.accent); // Schweißband
    } else {
      u.geometry(capsule(0.062, 0.17), m(side * 0.245, 1.215, 0), L.top);
      f.geometry(capsule(0.054, 0.15), m(side * 0.25, 0.955, 0), L.top);
      if (!fur) f.geometry(capsule(0.058, 0.02), m(side * 0.25, 0.86, 0), suit ? L.accent : L.topDark); // Bündchen
    }
    if (L.topStyle === 'jacket') u.geometry(capsule(0.012, 0.15), m(side * 0.302, 1.215, 0), L.accent);
    if (robot) {
      u.geometry(sphere(0.07, 12, 8), m(side * 0.245, 1.33, 0), L.topDark); // Schultergelenk
      f.geometry(sphere(0.06, 12, 8), m(side * 0.25, 1.075, 0), L.topDark); // Ellbogen
    }
    const hand = suit ? L.shoe : fur ? L.headColor2 : L.skin;
    f.geometry(sphere(suit ? 0.06 : 0.052, 10, 8), m(side * 0.25, 0.8, -0.005), hand);
  }
  // Beine
  for (const [side, th, sh, ft] of [[-1, 'thighL', 'shinL', 'footL'], [1, 'thighR', 'shinR', 'footR']] as const) {
    const x = side * 0.1;
    const t = b(th);
    const s = b(sh);
    if (L.shorts) {
      t.geometry(capsule(0.088, 0.15), m(x, 0.74, 0), L.pants);
      t.geometry(capsule(0.07, 0.2), m(x, 0.62, 0), L.skin);
      s.geometry(capsule(0.062, 0.27), m(x, 0.29, 0), L.skin);
      s.geometry(capsule(0.066, 0.06), m(x, 0.16, 0), L.accent); // Socken
    } else {
      t.geometry(capsule(0.083, 0.26), m(x, 0.68, 0), L.pants);
      s.geometry(capsule(0.068, 0.27), m(x, 0.29, 0), L.pants);
      if (fur) s.geometry(capsule(0.072, 0.14), m(x, 0.2, 0), L.headColor2); // dunkle Pfoten-Strümpfe
      if (suit) s.geometry(capsule(0.074, 0.05), m(x, 0.42, 0), L.topDark); // Kniepolster
    }
    if (robot) s.geometry(sphere(0.07, 12, 8), m(x, 0.48, 0), L.topDark); // Knie
    const f = b(ft);
    const big = suit || robot ? 1.12 : 1;
    f.geometry(roundBox(0.13 * big, 0.085 * big, 0.27, 0.04), m(x, 0.06, -0.045), L.shoe);
    f.geometry(roundBox(0.135 * big, 0.03, 0.28, 0.012), m(x, 0.017, -0.045), L.sole);
    f.geometry(roundBox(0.11, 0.05, 0.08, 0.02), m(x, 0.1, 0.05), fur || robot ? shade(L.shoe, 1.25) : 0xe6e6e3);
  }
  return parts;
}

function buildGeometry(look: Look): BufferGeometry {
  const parts = buildParts(look);
  const geos: BufferGeometry[] = [];
  for (const [name, builder] of parts) {
    const g = builder.build();
    const n = g.getAttribute('position').count;
    const idx = BONES.indexOf(name);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = idx;
      sw[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new BufferAttribute(sw, 4));
    // Index einheitlich als 32 Bit, damit das Zusammenfügen klappt
    const index = g.getIndex()!;
    g.setIndex(new BufferAttribute(new Uint32Array(index.array as ArrayLike<number>), 1));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false)!;
  merged.computeBoundingSphere();
  for (const g of geos) g.dispose();
  return merged;
}

export interface PoseInput {
  dt: number;
  speed: number;
  /** 0 = steht, 1 = rennt. */
  run: number;
  airborne: boolean;
  vy: number;
  airTime: number;
  sliding: boolean;
  groundTime: number;
  /** Seitliche Geschwindigkeit (Spurwechsel) für die Schräglage. */
  vx: number;
  stumble: number;
  /** Sturz: −1 = keiner, sonst Sekunden seit dem Aufprall. */
  crashT: number;
  blink: boolean;
  /** Startbildschirm: lockeres Joggen statt Sprint. */
  relaxed?: boolean;
}

export class Character {
  readonly mesh: SkinnedMesh;
  private bones = new Map<BoneName, Bone>();
  private phase = 0;
  private wJump = 0;
  private wSlide = 0;
  private wCrash = 0;
  private bank = 0;
  private landKick = 0;

  /** Aktuelle Figur (id aus characters.ts). */
  lookId: string;

  constructor(id?: string) {
    const def = characterById(id);
    this.lookId = def.id;
    const geo = buildGeometry(def.look);
    const mat = new MeshLambertMaterial({ vertexColors: true });
    this.mesh = new SkinnedMesh(geo, mat);
    const list: Bone[] = [];
    for (const name of BONES) {
      const bone = new Bone();
      bone.name = name;
      const parent = PARENT[name];
      const pos = name === 'root' ? new Vector3() : J[name as Exclude<BoneName, 'root'>];
      const ppos = parent && parent !== 'root' ? J[parent as Exclude<BoneName, 'root'>] : new Vector3();
      bone.position.copy(pos).sub(ppos);
      if (parent) this.bones.get(parent)!.add(bone);
      this.bones.set(name, bone);
      list.push(bone);
    }
    const root = this.bones.get('root')!;
    this.mesh.add(root);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new Skeleton(list));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Figur wechseln: nur die Geometrie wird ersetzt, Skelett und Bewegung laufen weiter. */
  setLook(id: string) {
    const def = characterById(id);
    if (def.id === this.lookId) return;
    this.lookId = def.id;
    const old = this.mesh.geometry;
    this.mesh.geometry = buildGeometry(def.look);
    old.dispose();
  }

  private bone(n: BoneName) {
    return this.bones.get(n)!;
  }

  update(p: PoseInput) {
    const { dt } = p;
    const freq = p.relaxed ? 1.7 : 1.55 + p.speed * 0.075;
    this.phase += Math.PI * 2 * freq * dt * Math.max(0.15, p.run);
    const ph = this.phase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const run = p.run;
    const amp = p.relaxed ? 0.62 : 1;

    this.wJump = damp(this.wJump, p.airborne ? 1 : 0, p.airborne ? 22 : 16, dt);
    this.wSlide = damp(this.wSlide, p.sliding ? 1 : 0, 18, dt);
    this.wCrash = damp(this.wCrash, p.crashT >= 0 ? 1 : 0, p.crashT >= 0 ? 14 : 6, dt);
    this.bank = damp(this.bank, clamp(-p.vx * 0.03, -0.28, 0.28), 14, dt);
    if (p.groundTime < dt * 1.5 && p.groundTime >= 0) this.landKick = 1;
    this.landKick = Math.max(0, this.landKick - dt / 0.16);

    const B = (n: BoneName) => this.bone(n).rotation;
    const root = this.bone('root');
    const hips = this.bone('hips');

    // --- Laufen
    const knee = (x: number) => -(0.32 + 1.15 * Math.pow(Math.max(0, x), 0.8)) * run * amp;
    let thL = 0.92 * s * run * amp;
    let thR = -0.92 * s * run * amp;
    let shL = knee(c);
    let shR = knee(-c);
    let ftL = 0.25 * Math.sin(ph + 0.6) * run;
    let ftR = -0.25 * Math.sin(ph + 0.6) * run;
    let arL = -0.8 * s * run * amp;
    let arR = 0.8 * s * run * amp;
    let frL = 1.35 + 0.25 * s * run;
    let frR = 1.35 - 0.25 * s * run;
    let azL = -0.12;
    let azR = 0.12;
    let spine = -0.16 * run * (p.relaxed ? 0.6 : 1);
    let chestY = 0.2 * s * run;
    let hipsY = -0.12 * s * run;
    let headX = 0.1 * run;
    let bob = 0.045 * Math.cos(2 * ph) * run * amp;
    let rootX = 0;
    let rootY = 0;
    let rootZ = 0;

    // --- Sprung (beide Beine angezogen, Arme zum Ausgleich)
    const wj = this.wJump;
    if (wj > 0.001) {
      const up = clamp(p.vy / 8, -1, 1);
      const tuck = smoothstep(-0.6, 0.6, up) * 0.5 + 0.5 * smoothstep(0.0, 0.25, p.airTime);
      thL = lerp(thL, 1.15 * tuck + 0.1, wj);
      thR = lerp(thR, 0.35 * tuck - 0.25, wj);
      shL = lerp(shL, -1.7 * tuck, wj);
      shR = lerp(shR, -1.1 * tuck - 0.3, wj);
      ftL = lerp(ftL, 0.3, wj);
      ftR = lerp(ftR, 0.2, wj);
      arL = lerp(arL, -0.7, wj);
      arR = lerp(arR, 1.9 * tuck, wj);
      frL = lerp(frL, 0.9, wj);
      frR = lerp(frR, 0.6, wj);
      azL = lerp(azL, -0.55, wj);
      azR = lerp(azR, 0.35, wj);
      spine = lerp(spine, -0.28 * tuck, wj);
      chestY = lerp(chestY, 0.1, wj);
      hipsY = lerp(hipsY, 0, wj);
      bob = lerp(bob, 0, wj);
    }

    // --- Rutschen (zurückgelehnt, Beine voraus)
    const ws = this.wSlide;
    if (ws > 0.001) {
      thL = lerp(thL, -0.05, ws);
      thR = lerp(thR, 0.55, ws);
      shL = lerp(shL, -0.1, ws);
      shR = lerp(shR, -1.35, ws);
      ftL = lerp(ftL, -0.4, ws);
      ftR = lerp(ftR, 0.1, ws);
      arL = lerp(arL, -0.35, ws);
      arR = lerp(arR, 0.25, ws);
      frL = lerp(frL, 0.5, ws);
      frR = lerp(frR, 1.0, ws);
      azL = lerp(azL, -0.9, ws);
      azR = lerp(azR, 0.9, ws);
      spine = lerp(spine, 0.12, ws);
      chestY = lerp(chestY, 0, ws);
      hipsY = lerp(hipsY, 0, ws);
      headX = lerp(headX, -0.75, ws);
      bob = lerp(bob, 0, ws);
      rootX = lerp(rootX, 1.12, ws);
      rootY = lerp(rootY, 0.1, ws);
      rootZ = lerp(rootZ, -0.55, ws);
    }

    // --- Sturz (nach hinten fallen, kurz liegen)
    const wc = this.wCrash;
    if (wc > 0.001) {
      const t = Math.max(0, p.crashT);
      const fall = smoothstep(0, 0.32, t);
      thL = lerp(thL, 0.6, wc);
      thR = lerp(thR, 0.2, wc);
      shL = lerp(shL, -0.5, wc);
      shR = lerp(shR, -0.9, wc);
      arL = lerp(arL, 2.4, wc);
      arR = lerp(arR, 2.1, wc);
      frL = lerp(frL, 0.3, wc);
      frR = lerp(frR, 0.4, wc);
      azL = lerp(azL, -0.8, wc);
      azR = lerp(azR, 0.7, wc);
      spine = lerp(spine, 0.2, wc);
      headX = lerp(headX, -0.3, wc);
      bob = lerp(bob, 0, wc);
      rootX = lerp(rootX, 1.45 * fall, wc);
      rootY = lerp(rootY, 0.12 * fall, wc);
      rootZ = lerp(rootZ, 0.35 * fall + 0.15 * Math.sin(Math.min(1, t * 3) * Math.PI), wc);
    }

    // Stolpern: kurzer Ruck
    const st = p.stumble > 0 ? Math.sin((1 - p.stumble / 0.5) * Math.PI) : 0;
    spine += st * 0.35;
    arL += st * 0.9;
    arR -= st * 0.6;

    B('thighL').x = thL;
    B('thighR').x = thR;
    B('shinL').x = shL;
    B('shinR').x = shR;
    B('footL').x = ftL;
    B('footR').x = ftR;
    B('armL').set(arL, 0, azL);
    B('armR').set(arR, 0, azR);
    B('foreL').x = frL;
    B('foreR').x = frR;
    B('spine').x = spine;
    B('chest').y = chestY;
    B('hips').y = hipsY;
    B('head').x = headX;
    B('neck').x = -spine * 0.3;

    // Wurzel: Schräglage, Wippen, Landestauchung
    const squash = this.landKick * (1 - wj) * 0.11;
    hips.position.y = J.hips.y + bob - squash * 0.6;
    root.rotation.set(rootX, -this.bank * 0.35, this.bank);
    root.position.set(0, rootY, rootZ);
    root.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
    this.mesh.visible = !p.blink;
  }
}
