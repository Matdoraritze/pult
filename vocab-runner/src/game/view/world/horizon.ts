// Stadtsilhouette am Horizont: drei Staffeln aus Hügeln, Dächern, Türmen und Bäumen, die im Dunst versinken.
// Sie folgt der Kamera – so hat die Straße immer ein Ziel, und der Rand der gebauten Welt bleibt unsichtbar.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { makeRng, pick, range } from '../../util';
import { LIGHT_GLSL, register, shared } from '../shading';

class Sil {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  i: number[] = [];
  /** Viereck; haze 0–1 steckt im vierten Farbwert, die Höhe über Grund macht unten dunstiger */
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], col: Color, haze: number) {
    const o = this.p.length / 3;
    for (const v of [a, b, c, d]) {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(n[0], n[1], n[2]);
      this.c.push(col.r, col.g, col.b, Math.min(1, haze + Math.max(0, 0.3 - v[1] * 0.012)));
    }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}

/** Richtungen: Winkel 0 = voraus (−z), im Uhrzeigersinn. */
function build(): BufferGeometry {
  const s = new Sil();
  const r = makeRng(4711);
  const walls = [0xe9cfa4, 0xd89a7c, 0xc9c8bb, 0xefe0c2, 0xb9c4c8, 0xcf8e6d].map((h) => new Color(h).multiplyScalar(0.75));
  const roofs = [0xb0573f, 0x7a828a, 0x9c4d38, 0x68747c].map((h) => new Color(h).multiplyScalar(0.8));
  const tree = new Color(0x5d7f43).multiplyScalar(0.75);
  const hill = new Color(0x6f8f5e).multiplyScalar(0.8);
  const dirs = (a: number) => [Math.sin(a), -Math.cos(a)] as const;
  // Hügelketten
  for (const [rad, h, haze, seed] of [
    [900, 62, 0.8, 1],
    [640, 38, 0.66, 2],
  ] as const) {
    const m = 96;
    const top = (a: number) => h * (0.55 + 0.3 * Math.sin(a * 3 + seed) + 0.22 * Math.sin(a * 7 + seed * 2.3) + 0.08 * Math.sin(a * 17 + seed));
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2;
      const b = ((i + 1) / m) * Math.PI * 2;
      const [ax, az] = dirs(a);
      const [bx, bz] = dirs(b);
      s.quad([ax * rad, -12, az * rad], [bx * rad, -12, bz * rad], [bx * rad, top(b), bz * rad], [ax * rad, top(a), az * rad], [-ax * 0.6, 0.8, -az * 0.6], hill, haze);
    }
  }
  // Häuser in zwei Staffeln
  const house = (a: number, rad: number, w: number, h: number, haze: number) => {
    const [dx, dz] = dirs(a);
    const tx = -dz;
    const tz = dx;
    const P = (u: number, y: number, v: number) => [dx * (rad + v) + tx * u, y, dz * (rad + v) + tz * u];
    const col = pick(r, walls);
    const rc = pick(r, roofs);
    const n = [-dx, 0, -dz];
    s.quad(P(-w / 2, -10, 0), P(w / 2, -10, 0), P(w / 2, h, 0), P(-w / 2, h, 0), n, col, haze);
    const rr = range(r, 0.22, 0.42) * w;
    s.quad(P(-w / 2, h, 0), P(w / 2, h, 0), P(w / 2, h + rr, rr), P(-w / 2, h + rr, rr), [-dx * 0.7, 0.7, -dz * 0.7], rc, haze);
    // Seitenwand gibt Tiefe
    s.quad(P(w / 2, -10, 0), P(w / 2, -10, w * 0.8), P(w / 2, h, w * 0.8), P(w / 2, h, 0), [tx, 0, tz], col, haze);
    s.quad(P(-w / 2, -10, w * 0.8), P(-w / 2, -10, 0), P(-w / 2, h, 0), P(-w / 2, h, w * 0.8), [-tx, 0, -tz], col, haze);
    // Fensterbänder als dunklere Streifen
    const dark = col.clone().multiplyScalar(0.62);
    for (let y = h - 3; y > 3; y -= 4) s.quad(P(-w * 0.42, y - 1.1, -0.4), P(w * 0.42, y - 1.1, -0.4), P(w * 0.42, y + 0.8, -0.4), P(-w * 0.42, y + 0.8, -0.4), n, dark, haze + 0.03);
  };
  for (const [rad, haze, cnt, h0, h1] of [
    [430, 0.52, 92, 14, 34],
    [330, 0.36, 84, 9, 24],
  ] as const)
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + range(r, -0.02, 0.02);
      if (r() < 0.12) continue;
      house(a, rad + range(r, -22, 22), range(r, 15, 27), range(r, h0, h1), haze);
    }
  // Wahrzeichen: Kirchtürme, Fernsehturm, Kuppel
  const spire = (a: number, rad: number, w: number, h: number, haze: number, copper: boolean) => {
    const [dx, dz] = dirs(a);
    const tx = -dz;
    const tz = dx;
    const P = (u: number, y: number, v = 0) => [dx * (rad + v) + tx * u, y, dz * (rad + v) + tz * u];
    const col = walls[3];
    const n = [-dx, 0, -dz];
    s.quad(P(-w / 2, -10), P(w / 2, -10), P(w / 2, h), P(-w / 2, h), n, col, haze);
    s.quad(P(w / 2, -10), P(w / 2, -10, w), P(w / 2, h, w), P(w / 2, h), [tx, 0, tz], col, haze);
    s.quad(P(-w / 2, -10, w), P(-w / 2, -10), P(-w / 2, h), P(-w / 2, h, w), [-tx, 0, -tz], col, haze);
    const rc = copper ? new Color(0x7fb09e).multiplyScalar(0.8) : roofs[1];
    const t = P(0, h + w * 3.2, w / 2);
    s.quad(P(-w / 2 - 0.6, h), P(w / 2 + 0.6, h), t, t, [-dx * 0.95, 0.3, -dz * 0.95], rc, haze);
    s.quad(P(w / 2 + 0.6, h), P(w / 2 + 0.6, h, w), t, t, [tx, 0.3, tz], rc, haze);
    s.quad(P(-w / 2 - 0.6, h, w), P(-w / 2 - 0.6, h), t, t, [-tx, 0.3, -tz], rc, haze);
    s.quad(P(-w * 0.16, h * 0.72, -0.5), P(w * 0.16, h * 0.72, -0.5), P(w * 0.16, h * 0.9, -0.5), P(-w * 0.16, h * 0.9, -0.5), n, new Color(0x5a5348), haze);
  };
  spire(-0.115, 380, 11, 48, 0.42, true);
  spire(-0.075, 384, 11, 48, 0.42, true);
  spire(0.24, 440, 9, 40, 0.54, false);
  spire(-0.5, 400, 10, 44, 0.45, false);
  spire(0.72, 410, 12, 52, 0.45, true);
  spire(1.9, 420, 10, 42, 0.5, false);
  spire(-1.7, 420, 11, 46, 0.5, true);
  spire(3.0, 420, 11, 46, 0.5, true);
  // Fernsehturm
  {
    const a = 0.085;
    const rad = 560;
    const [dx, dz] = dirs(a);
    const ring = (r0: number, y0: number, r1: number, y1: number, col: Color) => {
      const m = 12;
      for (let i = 0; i < m; i++) {
        const p = (q: number, rr: number, y: number) => [dx * rad + Math.cos((q / m) * Math.PI * 2) * rr, y, dz * rad + Math.sin((q / m) * Math.PI * 2) * rr];
        const mid = ((i + 0.5) / m) * Math.PI * 2;
        s.quad(p(i, r0, y0), p(i + 1, r0, y0), p(i + 1, r1, y1), p(i, r1, y1), [Math.cos(mid), 0.1, Math.sin(mid)], col, 0.6);
      }
    };
    const c = new Color(0xb9b4ab).multiplyScalar(0.8);
    ring(7, -10, 4, 40, c);
    ring(4, 40, 2.6, 118, c);
    ring(2.6, 112, 11, 121, new Color(0x8c9aa3).multiplyScalar(0.8));
    ring(11, 121, 11, 126, new Color(0x5a6a74).multiplyScalar(0.8));
    ring(11, 126, 4, 133, c);
    ring(1.4, 133, 0.6, 172, new Color(0xc0553f));
  }
  // Baumgruppen zwischen den Häusern, geradeaus bleibt die Sicht frei
  for (let i = 0; i < 230; i++) {
    const a = r() * Math.PI * 2;
    if (Math.abs(a > Math.PI ? a - Math.PI * 2 : a) < 0.2) continue;
    const rad = range(r, 262, 322);
    const [dx, dz] = dirs(a);
    const w = range(r, 9, 17);
    const h = range(r, 5, 9.5);
    const tx = -dz;
    const tz = dx;
    const m = 10;
    const ph = r() * 9;
    const c = tree.clone().multiplyScalar(range(r, 0.85, 1.2));
    const f = (e: number) => {
      const t = (e / m) * Math.PI;
      return [Math.cos(t) * w * 0.5, Math.sin(t) * h * (0.86 + 0.14 * Math.abs(Math.sin(e * 1.35 + ph)))];
    };
    for (let q = 0; q < m; q++) {
      const [u0, y0] = f(q);
      const [u1, y1] = f(q + 1);
      s.quad([dx * rad + tx * u0, -6, dz * rad + tz * u0], [dx * rad + tx * u1, -6, dz * rad + tz * u1], [dx * rad + tx * u1, y1, dz * rad + tz * u1], [dx * rad + tx * u0, y0, dz * rad + tz * u0], [-dx * 0.7 + tx * (u0 / w), 0.6, -dz * 0.7 + tz * (u0 / w)], c, 0.42);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(s.p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(s.n), 3));
  g.setAttribute('aCol', new BufferAttribute(new Float32Array(s.c), 4));
  g.setIndex(s.i);
  return g;
}

export function horizonMesh(): Mesh {
  const mesh = new Mesh(
    build(),
    register(
      new ShaderMaterial({
        uniforms: shared(),
        side: DoubleSide,
        vertexShader: /* glsl */ `
attribute vec4 aCol;
varying vec4 vC;
varying vec3 vN, vP;
void main() {
  vC = aCol;
  vN = normal;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  // immer hinter der gebauten Welt, aber vor dem Himmel
  gl_Position.z = gl_Position.w * (0.9990 + 0.0009 * clamp(length(position) / 1000.0, 0.0, 1.0));
}`,
        fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vC;
varying vec3 vN, vP;
void main() {
  vec3 n = normalize(vN);
  vec3 col = vC.rgb * (ambientAt(n) + uSunCol * max(0.0, dot(n, uSunDir)) * 0.8 + uLampCol * uLamp.z * 0.10);
  vec3 d = normalize(vP - cameraPosition);
  float s = max(0.0, dot(d, uSunDir));
  vec3 fog = mix(uFogA, uFogB, s * s * (0.35 + 0.65 * s));
  gl_FragColor = finish(mix(col, fog, clamp(vC.a, 0.0, 1.0)));
}`,
      }),
    ),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  return mesh;
}
