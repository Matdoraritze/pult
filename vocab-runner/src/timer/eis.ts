// Der Eiswürfel als kleines Bild aus dem Grafikchip: ein runder Klotz aus Eis, der von den Kanten her weich wird,
// zusammensackt und in seiner Pfütze verschwindet. Form und Licht werden gerechnet, es gibt keine Bilddateien.
// Gezeichnet wird nur auf Wunsch (draw) – wie oft, entscheidet die Oberfläche.

import { DROPS, GLINTS, RINGS, drops, glints, rings, type Vec4 } from './tropfen';

const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `precision highp float;
uniform vec2 uSize;
uniform float uMelt;   // 0 frisch, 1 ganz geschmolzen
uniform float uTime;   // Sekunden, für Tropfen und Glanz
uniform vec3 uBack;    // Farbe dahinter, sie scheint durch
uniform float uShadow; // Schatten am Boden
uniform float uZoom;   // Brennweite: klein am Rand näher dran
uniform float uPool;   // Größe der Pfütze, damit sie ins Bild passt
uniform vec4 uDrops[${DROPS}];  // Tropfen: Mitte, Größe
uniform vec4 uRings[${RINGS}];  // Ringe in der Pfütze: x, z, Alter, Stärke
uniform vec3 uGlints[${GLINTS}]; // Glitzern: Stelle im Bild, Helligkeit
uniform float uGleam;  // 1: Es glitzert gerade

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// Form auch in tropfen.ts – Änderungen immer an beiden Stellen.
// Halbe Kanten: Der Inhalt nimmt gleichmäßig ab, die Höhe etwas schneller als die Breite
vec2 half2() {
  float v = max(1.0 - uMelt, 0.0);
  return vec2(0.70 * pow(v, 0.29), 0.66 * pow(v, 0.42));
}
float puddleR() { return (0.55 + 0.75 * sqrt(uMelt)) * uPool; }

float iceD(vec3 p) {
  vec2 s = half2();
  vec3 q = p - vec3(0.0, s.y, 0.0);
  q.xz = turn(0.62) * q.xz;
  // unten breiter: Es sackt zusammen
  float low = clamp(0.5 - q.y / (2.0 * s.y), 0.0, 1.0);
  q.xz /= 1.0 + 0.24 * uMelt * low * low;
  float least = min(s.x, s.y);
  float r = least * mix(0.17, 0.92, smoothstep(0.0, 0.85, uMelt));
  vec3 b = vec3(s.x, s.y, s.x) - r;
  vec3 a = abs(q) - b;
  float d = length(max(a, 0.0)) + min(max(a.x, max(a.y, a.z)), 0.0) - r;
  // Dellen: erst kaum, später deutlich
  d += (noise(q * 2.7 + 4.0) - 0.5) * least * mix(0.07, 0.34, uMelt);
  return d * 0.86;
}
float dropsD(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < ${DROPS}; i++) {
    vec4 c = uDrops[i];
    if (c.w < 0.004) continue;
    vec3 q = p - c.xyz;
    q.y *= q.y > 0.0 ? 0.42 : 1.0;
    d = min(d, (length(q) - c.w) * 0.8);
  }
  return d;
}
float waterD(vec3 p) {
  float r = puddleR() * smoothstep(0.0, 0.06, uMelt);
  float a = atan(p.z, p.x);
  r *= 1.0 + 0.09 * sin(a * 3.0 + 1.0) + 0.05 * sin(a * 5.0 + 2.6);
  float h = 0.055;
  float l = length(p.xz);
  vec2 q = vec2(l / max(r, 0.001), p.y / h);
  float k = length(q);
  float d = r < 0.02 ? 1e3 : (k - 1.0) * min(h, r) * 0.8 * k / max(length(vec2(q.x * h / max(r, 0.001), q.y)), 0.35);
  // Spritzer rund um die Pfütze: liegen als Perlen da, bis sie wächst und sie verschluckt (nur im großen Bild)
  if (uPool > 0.9 && uMelt > 0.06 && p.y < 0.12 && l > 0.8) {
    float turns = a / 6.2831853 * 13.0, n = floor(turns);
    float h1 = fract(sin(n * 12.9898 + 4.1) * 43758.5453), h2 = fract(h1 * 57.31);
    float size = 0.05 * h2 * smoothstep(0.06 + 0.5 * h1, 0.12 + 0.5 * h1, uMelt);
    if (size > 0.02) {
      float at = (n + 0.3 + 0.4 * h1) / 13.0 * 6.2831853;
      vec3 e = p - vec3(cos(at), 0.0, sin(at)) * (0.92 + 0.34 * h2 + 0.1 * h1);
      e.y *= 1.6;
      d = smin(d, (length(e) - size) * 0.55, 0.05);
    }
    // die Nachbarn liegen in ihren eigenen Feldern: nicht darüber hinwegspringen
    d = min(d, 0.1);
  }
  return d;
}
float map(vec3 p) {
  float d = uMelt < 0.995 ? iceD(p) : 1e3;
  // Tropfen sitzen dicht auf der Wand: Weiter weg genügt der Abstand, um den sie höchstens vorstehen
  if (abs(d) < 0.13) d = smin(d, dropsD(p), 0.05);
  else if (d < 100.0) d -= 0.05 * step(0.0, d);
  return smin(d, waterD(p), 0.03 + 0.12 * uMelt);
}
vec3 normalAt(vec3 p) {
  const vec2 e = vec2(1, -1) * 0.0022;
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
// Lichtzelt: heller Himmel, zwei Leuchtflächen, unten die Farbe des Hintergrunds
vec3 light(vec3 d) {
  float lum = dot(uBack, vec3(0.33));
  vec3 low = mix(vec3(0.20, 0.36, 0.47), uBack * vec3(0.72, 0.83, 0.90), 0.35 + 0.65 * lum);
  vec3 high = mix(uBack, vec3(0.90, 0.97, 1.0), 0.72);
  vec3 c = mix(low, high, smoothstep(-0.45, 0.75, d.y));
  float key = smoothstep(0.34, 0.16, abs(d.x + 0.55)) * smoothstep(0.30, 0.12, abs(d.y - 0.62)) * step(0.0, d.z + 0.3);
  float rim = smoothstep(0.16, 0.05, abs(d.x - 0.78)) * smoothstep(0.55, 0.25, abs(d.y - 0.25));
  return c + vec3(1.0) * key * 1.15 + vec3(0.8, 0.93, 1.0) * rim * 0.6;
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uSize) / min(uSize.x, uSize.y);
  vec3 ro = vec3(0.0, 2.35, 5.0);
  vec3 to = vec3(0.0, 0.47, 0.0);
  vec3 f = normalize(to - ro), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec3 rd = normalize(f * uZoom + uv.x * r + uv.y * u);

  // Nur im Bereich des Würfels marschieren
  vec3 oc = ro - vec3(0.0, 0.5, 0.0);
  float b = dot(oc, rd), h = b * b - dot(oc, oc) + 2.25;
  float t = 0.0, near = 1e3;
  bool hit = false;
  if (h > 0.0) {
    h = sqrt(h);
    t = -b - h;
    float end = -b + h;
    for (int i = 0; i < 64; i++) {
      float d = map(ro + rd * t);
      near = min(near, d / (t * 2.4 / (uZoom * uSize.x)));
      if (d < 0.0012) { hit = true; break; }
      t += d;
      if (t > end) break;
    }
  }
  vec4 col = vec4(0.0);
  // Schatten und ein heller Fleck, wo das Licht durchs Eis fällt
  float ty = -ro.y / rd.y;
  vec3 g = ro + rd * ty;
  vec2 s = half2();
  float foot = max(s.x * 1.25, puddleR() * 0.86 * smoothstep(0.0, 0.1, uMelt));
  float sh = smoothstep(foot + 0.42, foot * 0.35, length(g.xz - vec2(0.12, -0.05))) * uShadow;
  col = vec4(vec3(0.03, 0.10, 0.16) * sh, sh);

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = normalAt(p);
    // Die Pfütze liegt nie ganz glatt: sanfte Wellen fangen das Licht
    float wet = smoothstep(0.10, 0.04, p.y) * smoothstep(0.6, 0.95, n.y) * smoothstep(0.0, 0.05, uMelt);
    vec2 rip = vec2(noise(vec3(p.xz * 3.1, uTime * 0.12)), noise(vec3(p.zx * 2.7 + 7.0, uTime * 0.10))) - 0.5;
    for (int i = 0; i < ${RINGS}; i++) {
      vec4 o = uRings[i];
      if (o.w < 0.01) continue;
      vec2 e = p.xz - o.xy;
      float l = length(e) + 1e-4, w = l - o.z * 0.95;
      rip += e / l * sin(clamp(w * 46.0, -9.42, 9.42)) * smoothstep(0.21, 0.02, abs(w)) * o.w * 0.75;
    }
    n = normalize(n + vec3(rip.x, 0.0, rip.y) * 0.42 * wet);
    float fres = 0.035 + 0.965 * pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 4.2);
    vec3 refl = light(reflect(rd, n));
    // hinein, durch das Eis und auf der anderen Seite wieder hinaus
    vec3 dir = refract(rd, n, 0.76);
    float len = 0.03, milk = 0.0;
    vec3 q = p + dir * len;
    float core = max(s.x, 0.05);
    for (int i = 0; i < 20; i++) {
      float d = -map(q);
      if (d < 0.002 && i > 1) break;
      float stepL = max(d, 0.035);
      // Trüber Kern mit feinen Bläschen, klarer Rand – wie bei Eis aus dem Gefrierfach
      vec3 k = (q - vec3(0.0, s.y, 0.0)) / vec3(core, max(s.y, 0.05), core);
      float cloud = smoothstep(0.85, 0.1, length(k)) * (0.35 + 1.1 * noise(q * vec3(5.0, 2.4, 5.0) + 9.0) * noise(q * 13.0));
      milk += cloud * stepL * (1.0 - uMelt);
      len += stepL;
      q += dir * stepL;
    }
    vec3 n2 = normalAt(q);
    vec3 way = refract(dir, -n2, 1.31);
    if (dot(way, way) < 0.01) way = reflect(dir, -n2);
    vec3 through = light(way) * exp(-len * vec3(0.26, 0.085, 0.035));
    // unter dem Eis liegt sein eigener Schatten
    through *= mix(0.84, 1.0, smoothstep(0.0, 0.5, q.y));
    milk = 1.0 - exp(-milk * 1.35);
    vec3 c = mix(through, vec3(0.93, 0.97, 1.0) * (0.72 + 0.28 * n.y + 0.1), milk * 0.72);
    c = mix(c, refl, clamp(fres, 0.0, 1.0));
    // Glanzpunkt
    vec3 l = normalize(vec3(-0.45, 0.8, 0.55));
    c += pow(max(dot(reflect(rd, n), l), 0.0), 90.0) * 0.9;
    c = mix(c, mix(uBack * vec3(0.76, 0.90, 0.98), refl, 0.12 + fres) + vec3(0.9) * pow(max(rip.x + rip.y, 0.0) * 1.9, 5.0), wet * 0.85);
    float a = mix(0.93, 0.74, wet);
    c = c / (1.0 + 0.10 * dot(c, vec3(0.33)));
    col = vec4(c * a, a) + col * (1.0 - a);
  } else {
    // weicher Rand statt Treppen
    float edge = clamp(1.0 - near, 0.0, 1.0);
    vec3 c = light(vec3(0.2, 0.3, -0.8));
    col = vec4(c * edge, edge) * 0.7 + col * (1.0 - edge * 0.7);
  }
  if (uGleam > 0.0) {
    // Lichtreflexe wie auf bewegtem Wasser: flach und hell, mit weichem blauem Hof, damit man sie auch vor hellem Grund sieht
    float star = 0.0, halo = 0.0;
    for (int i = 0; i < ${GLINTS}; i++) {
      vec3 o = uGlints[i];
      if (o.z < 0.01) continue;
      vec2 e = abs(uv - o.xy) / ((0.05 + 0.08 * o.z) * min(1.0, 0.45 + 0.55 * uPool));
      star = max(star, smoothstep(0.0, 0.8, 1.0 - e.x * e.x - 26.0 * e.y * e.y) * min(1.0, o.z * 1.7));
      e.y *= 1.7;
      halo += exp(-dot(e, e) * 2.6) * o.z;
    }
    halo = min(halo, 1.0) * 0.55;
    col = vec4(mix(uBack * vec3(0.35, 0.72, 0.95), vec3(0.62, 0.86, 1.0), 0.35) * halo, halo) + col * (1.0 - halo);
    col = vec4(vec3(1.0) * star, star) + col * (1.0 - star);
  }
  gl_FragColor = col;
}`;

// Blick wie im Shader: von ro nach to
const RO = [0, 2.35, 5] as const;
const TO = [0, 0.47, 0] as const;
/** Wo ein Ort des Raums im Bild liegt (uv im Shader: kurze Seite −1…1) */
export function onScreen(x: number, y: number, z: number, zoom: number): [number, number] {
  const f = [TO[0] - RO[0], TO[1] - RO[1], TO[2] - RO[2]];
  const l = Math.hypot(...f);
  const [fy, fz] = [f[1] / l, f[2] / l];
  // rechts = x-Achse, oben = rechts × vorn
  const [dy, dz] = [y - RO[1], z - RO[2]];
  const depth = dy * fy + dz * fz;
  return [((x - RO[0]) / depth) * zoom, ((dy * -fz + dz * fy) / depth) * zoom];
}

export class IceRenderer {
  private readonly gl: WebGLRenderingContext;
  private readonly at: Record<'uSize' | 'uMelt' | 'uTime' | 'uBack' | 'uShadow' | 'uZoom' | 'uPool' | 'uDrops' | 'uRings' | 'uGlints' | 'uGleam', WebGLUniformLocation | null>;
  lost = false;
  private readonly onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };

  /** Wirft, wenn das Gerät kein WebGL hat – dann zeigt die Oberfläche eine einfache Zeichnung. */
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('Kein WebGL');
    this.gl = gl;
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, make(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'Programm');
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'p');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(p, n);
    this.at = { uSize: u('uSize'), uMelt: u('uMelt'), uTime: u('uTime'), uBack: u('uBack'), uShadow: u('uShadow'), uZoom: u('uZoom'), uPool: u('uPool'), uDrops: u('uDrops'), uRings: u('uRings'), uGlints: u('uGlints'), uGleam: u('uGleam') };
    canvas.addEventListener('webglcontextlost', this.onLost);
  }

  /**
   * small: für den kleinen Würfel am Rand näher herangeholt, mit kleinerer Pfütze. gleam: Sekunden seit dem Ablauf,
   * solange die Pfütze glitzert, sonst null.
   */
  draw(o: { px: number; melt: number; time: number; back: readonly [number, number, number]; shadow: number; small?: boolean; gleam?: number | null }) {
    const { gl, canvas, at } = this;
    if (this.lost) return;
    const px = Math.max(16, Math.round(o.px));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    gl.viewport(0, 0, px, px);
    gl.uniform2f(at.uSize, px, px);
    gl.uniform1f(at.uMelt, Math.min(1, Math.max(0, o.melt)));
    gl.uniform1f(at.uTime, o.time);
    gl.uniform3f(at.uBack, ...o.back);
    gl.uniform1f(at.uShadow, o.shadow);
    const zoom = o.small ? 4.9 : 3.6;
    const pool = o.small ? 0.7 : 1;
    gl.uniform1f(at.uZoom, zoom);
    gl.uniform1f(at.uPool, pool);
    const flat = (list: readonly Vec4[]) => new Float32Array(list.flat());
    gl.uniform4fv(at.uDrops, flat(drops(o.time, o.melt)));
    gl.uniform4fv(at.uRings, flat(rings(o.time, o.melt)));
    gl.uniform1f(at.uGleam, o.gleam == null ? 0 : 1);
    if (o.gleam != null) gl.uniform3fv(at.uGlints, new Float32Array(glints(o.gleam, pool).flatMap(([x, y, z, light]) => [...onScreen(x, y, z, zoom), light])));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
