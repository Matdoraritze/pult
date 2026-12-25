// Gemeinsames Licht für die ganze Spielwelt: Sonne mit Schatten, Himmelslicht, Spiegelung, Tunnel- und Straßenlampen,
// Dunst. Alle Materialien (Stadt, Züge, Figuren, Münzen …) benutzen dieselben Bausteine und dieselben Uniforms –
// dadurch wirkt alles wie aus einem Guss, und ein Stimmungswechsel ist nur das Ändern weniger Werte.
import { FACADE, STREET_LAMP } from '../config';
import { LAYERS, LAYER_INDEX, LAYER_NAMES } from './atlas';
import {
  Color,
  FrontSide,
  Matrix4,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type CubeTexture,
  type DepthTexture,
  type ShaderMaterialParameters,
  type Texture,
} from 'three';
import { ECHO, STIR, STIRS } from './echo';

/** Uniforms, die alle Materialien teilen (dieselben Objekte – einmal ändern genügt). */
export const U = {
  uTime: { value: 0 },
  /** Richtung zur Sonne */
  uSunDir: { value: new Vector3(0.4, 0.6, 0.69) },
  uSunCol: { value: new Color(3, 2.6, 2) },
  /** Himmelslicht von oben, vom Boden, von der Sonnenseite */
  uAmbSky: { value: new Color(0.5, 0.65, 0.9) },
  uAmbGround: { value: new Color(0.3, 0.25, 0.2) },
  uAmbSun: { value: new Color(0.3, 0.25, 0.2) },
  uEnv: { value: null as CubeTexture | null },
  /** Dunst: Farbe abseits der Sonne, zur Sonne hin, Werte (Beginn, Dichte, –, größte Deckung) */
  uFogA: { value: new Color(0.7, 0.8, 0.9) },
  uFogB: { value: new Color(1, 0.85, 0.65) },
  uFogP: { value: new Vector4(20, 0.0085, 0, 1) },
  /** zwei Tunnel: Einfahrt- und Ausfahrt-z (Einfahrt > Ausfahrt) */
  uTunnel: { value: new Vector4(-1e6, 1e6, -1e6, 1e6) },
  /** Bauweise der Tunnel in dieser Welt: halbe Breite, Höhe (m) */
  uBore: { value: new Vector2(4.8, 8.4) },
  /** Farbe der Lampenreihen im Tunnel */
  uTube: { value: new Color(1.0, 0.86, 0.66) },
  /** Tunnellampen, Straßenlampen, Fensterlicht, Nässe */
  uLamp: { value: new Vector4(1, 0, 0, 0) },
  uLampCol: { value: new Color(1, 0.78, 0.5) },
  /** Krümmung der Welt: x, y je m², Beginn vor der Kamera */
  uBend: { value: new Vector4(0, 0, 8, 0) },
  /** Schnee: Menge 0–1, Glitzern 0–1 */
  uSnow: { value: new Vector2(0, 0) },
  /** Regen: Menge 0–1, Ringe in den Pfützen 0–1 */
  uRain: { value: new Vector2(0, 0) },
  /** Überdachter Abschnitt (Bahnhofshalle): dort liegt kein Schnee, und es bleibt trocken. z-Anfang (vorn), z-Ende, halbe Breite, Höhe */
  uRoof: { value: new Vector4(-1e6, -1e6, 0, 0) },
  /** Lichtwelle bei großen Combos: z der Front, Stärke (0 = aus), Länge des Schweifs */
  uPulse: { value: new Vector3(0, 0, 14) },
  uPulseCol: { value: new Color(1, 0.7, 0.25) },
  /** Echo der Welt (echo.ts): Stöße (x, z, Front, Wucht) und Wachheit, Aufleuchten, Fahrtwind */
  uStir: { value: STIR },
  uEcho: { value: ECHO },
  uShadow: { value: null as DepthTexture | null },
  uShadowM: { value: new Matrix4() },
  /** Schattenkarte: Texel u, Texel v, Stärke, Reichweite (z-Ende in der Welt) */
  uShadowP: { value: new Vector4(1 / 1024, 1 / 2048, 1, 0) },
  uAlb: { value: null as Texture | null },
  uNrm: { value: null as Texture | null },
  /** mittlere Rauheit je Oberfläche (Sparfassung ohne Reliefbild) */
  uRough: { value: LAYER_NAMES.map((n) => LAYERS[n].rough) },
  /** Richtung, aus der die Seiten im Himmelslicht am hellsten sind (waagerecht zur Sonne hin) */
  uSunSide: { value: new Vector3(0, 0.25, 1).normalize() },
  // nur ohne Nachbearbeitung: Belichtung, Farbabstimmung und Bildrand direkt im Material
  uExposure: { value: 1 },
  /** Kontrast, Sättigung, Randabdunklung */
  uGrade: { value: new Vector4(0, 1, 0, 0) },
  uLo: { value: new Color(1, 1, 1) },
  uHi: { value: new Color(1, 1, 1) },
  uEdge: { value: new Vector4() },
  /** 1/Breite, 1/Höhe, Streckung der Randabdunklung */
  uPx: { value: new Vector4(1, 1, 1, 0) },
};

/** Merkmale, die von der Grafikstufe abhängen (als #define in allen Materialien). */
export interface ShadeFeatures {
  /** Schattenkarte: 0 = aus, sonst Zahl der Abtastpunkte */
  shadow: number;
  normalMaps: boolean;
  /** Tonwertkurve im Material (ohne Nachbearbeitung) */
  direct: boolean;
  /** Sparfassung für schwache Geräte: weniger Texturzugriffe, einfachere Spiegelung */
  lite: boolean;
}

const registry = new Set<ShaderMaterial>();
let features: ShadeFeatures = { shadow: 0, normalMaps: false, direct: true, lite: false };

function applyFeatures(m: ShaderMaterial) {
  const d = m.defines;
  const set = (k: string, v: number | false) => {
    if (v === false) delete d[k];
    else d[k] = v;
  };
  set('SHADOW', features.shadow || false);
  set('NORMALMAPS', features.normalMaps ? 1 : false);
  set('DIRECT', features.direct ? 1 : false);
  set('LITE', features.lite ? 1 : false);
  m.needsUpdate = true;
}

export function setFeatures(f: ShadeFeatures) {
  if (f.shadow === features.shadow && f.normalMaps === features.normalMaps && f.direct === features.direct && f.lite === features.lite) return false;
  features = { ...f };
  for (const m of registry) applyFeatures(m);
  return true;
}

/** Tonwertkurve (nach Uchimura) und Farbabstimmung – von Nachbearbeitung und Direktausgabe gemeinsam benutzt. */
export const TONE_GLSL = /* glsl */ `
vec3 toneCurve(vec3 x) {
  const float P = 1.0, a = 1.02, m = 0.20, l = 0.42, c = 1.28;
  float l0 = ((P - m) * l) / a;
  float S0 = m + l0, S1 = m + a * l0;
  float C2 = (a * P) / (P - S1);
  vec3 w0 = 1.0 - smoothstep(vec3(0.0), vec3(m), x);
  vec3 w2 = step(vec3(m + l0), x);
  vec3 w1 = 1.0 - w0 - w2;
  vec3 T = m * pow(max(x, 0.0) / m, vec3(c));
  vec3 S = P - (P - S1) * exp(-C2 / P * (x - S0));
  vec3 L = m + a * (x - m);
  return T * w0 + L * w1 + S * w2;
}
vec3 tone(vec3 c) {
  // helle, satte Farben laufen sanft ins Weiße statt in reine Grundfarben
  float peak = max(c.r, max(c.g, c.b));
  float over = smoothstep(0.9, 6.0, peak);
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * 1.1, over * 0.55);
  return clamp(toneCurve(c), 0.0, 1.0);
}
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(0.41666)) - 0.055, step(0.0031308, c));
}
/** Vom Licht zur fertigen Bildschirmfarbe. g: Kontrast, Sättigung, Randabdunklung; r: Abstand² von der Bildmitte. */
vec3 grade(vec3 c, vec3 lo, vec3 hi, vec4 g, vec4 edge, float r) {
  c *= 1.0 - g.z * smoothstep(0.08, 0.75, r);
  c = tone(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, g.y);
  c *= mix(lo, hi, smoothstep(0.05, 0.75, l));
  c = mix(c, c * c * (3.0 - 2.0 * c), g.x);
  c = mix(c, edge.rgb, edge.a * smoothstep(0.06, 0.6, r));
  return toSrgb(clamp(c, 0.0, 1.0));
}
`;

/** Ausgabe eines Materials: hoher Helligkeitsumfang für die Nachbearbeitung oder gleich die Bildschirmfarbe. */
export const FINISH_GLSL = /* glsl */ `
uniform float uExposure;
#ifdef DIRECT
uniform vec3 uLo, uHi;
uniform vec4 uGrade, uEdge, uPx;
${TONE_GLSL}
vec4 finish(vec3 c) {
  vec2 q = (gl_FragCoord.xy * uPx.xy - vec2(0.5, 0.52)) * vec2(uPx.z, 1.0);
  return vec4(grade(c * uExposure, uLo, uHi, uGrade, uEdge, dot(q, q)), 1.0);
}
#else
vec4 finish(vec3 c) { return vec4(min(c, vec3(60.0)), 1.0); }
#endif
/** Leuchteffekte sollen im Tunnel nicht greller sein als im Freien: Die höhere Belichtung dort zöge sie sonst ins Weiße. */
float steady() { return min(1.0, 1.35 / uExposure); }
/** Dasselbe für aufaddiertes Licht – bei der Direktausgabe kommt es erst nach der Belichtung dazu. */
float steadyAdd() {
#ifdef DIRECT
  return 1.0;
#else
  return steady();
#endif
}
`;

/** Dunst entlang des Sehstrahls, je Eckpunkt berechnet (ändert sich langsam genug). Nur der Teil im Freien zählt. */
export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogA, uFogB, uSunDir;
uniform vec4 uFogP, uTunnel;
uniform vec2 uBore;
varying vec4 vFog;
vec4 fogAt(vec3 p, vec3 w) {
  vec3 d = p - cameraPosition;
  float len = max(length(d), 0.01);
  float c = cameraPosition.z, z = w.z;
  float in1 = max(0.0, min(c, uTunnel.x) - max(z, uTunnel.y));
  float in2 = max(0.0, min(c, uTunnel.z) - max(z, uTunnel.w));
  // Punkte über dem Tunnel sieht man durch die freie Luft
  vec2 q = step(uTunnel.yw, vec2(z)) * step(vec2(z), uTunnel.xz);
  if (q.x + q.y > 0.0 && (abs(w.x) > uBore.x || w.y > uBore.y)) in1 = in2 = 0.0;
  float outside = len * clamp(1.0 - (in1 + in2) / max(1.0, c - z), 0.0, 1.0);
  float f = 1.0 - exp(-pow(max(0.0, outside - uFogP.x) * uFogP.y, 1.6));
  f = min(f * exp(-max(0.0, p.y - 6.0) * uFogP.z), uFogP.w);
  float s = max(0.0, dot(d / len, uSunDir));
  return vec4(mix(uFogA, uFogB, s * s * (0.35 + 0.65 * s)), f);
}
`;

/**
 * Weltpunkt auf den Schirm. Erst zur Kamera verschieben, dann drehen: Kilometerweit draußen auf der Strecke fehlen den
 * großen Koordinaten sonst Nachkommastellen, und Schilder oder Scheiben verschwinden streifenweise in ihrer Wand.
 */
export const VIEW_GLSL = /* glsl */ `
vec3 eyeSpace(vec3 p) { return mat3(viewMatrix) * (p - cameraPosition); }
vec4 project(vec3 p) { return projectionMatrix * vec4(eyeSpace(p), 1.0); }
`;

/**
 * Stöße an einer Stelle der Welt (echo.ts): xz = wohin es drückt, y = wie sehr es rauscht. Vor der Front ist es still,
 * dahinter schwingt es aus. Die Sparfassung kennt nur den neuesten Stoß.
 */
export const STIR_GLSL = /* glsl */ `
uniform vec4 uStir[${STIRS}];
#ifdef LITE
const int STIRS = 1;
#else
const int STIRS = ${STIRS};
#endif
vec3 stirAt(vec3 w) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < STIRS; i++) {
    vec4 q = uStir[i];
    if (q.w == 0.0) continue;
    vec2 d = w.xz - q.xy;
    float r = length(d) + 0.01;
    float b = q.z - r;
    float k = q.w * (b < 0.0 ? exp(b * 1.1) : exp(-b * 0.22) * cos(b * 0.9)) / (1.0 + r * 0.05);
    s.xz += d / r * k;
    s.y += abs(k);
  }
  return s;
}
`;

/** Krümmung der Welt – in jedem Vertex-Shader. */
export const BEND_GLSL = /* glsl */ `
${VIEW_GLSL}
uniform vec4 uBend;
vec3 bendWorld(vec3 w) {
  float d = max(0.0, cameraPosition.z - w.z - uBend.z);
  d *= d;
  return vec3(w.x + uBend.x * d, w.y + uBend.y * d, w.z);
}
`;

export const LIGHT_GLSL = /* glsl */ `
const float LAMP_X = ${STREET_LAMP.x.toFixed(2)};
const float LAMP_Y = ${STREET_LAMP.y.toFixed(2)};
uniform vec3 uSunDir, uSunCol, uSunSide, uAmbSky, uAmbGround, uAmbSun, uFogA, uFogB, uLampCol;
uniform vec4 uFogP, uTunnel, uLamp, uRoof;
uniform vec2 uBore, uSnow, uRain;
uniform vec3 uTube, uPulse, uPulseCol;
uniform vec4 uEcho;
uniform float uTime;
uniform samplerCube uEnv;
${FINISH_GLSL}
#ifdef SHADOW
uniform highp sampler2DShadow uShadow;
uniform mat4 uShadowM;
uniform vec4 uShadowP;
#endif

/** > 0: so viele Meter im Tunnel, vom näheren Portal aus gemessen (Hang und Häuser darüber zählen nicht). */
float tunnelDepth(vec3 w) {
  vec2 a = min(uTunnel.xz - w.z, w.z - uTunnel.yw);
  return abs(w.x) < uBore.x && w.y < uBore.y ? max(a.x, a.y) : min(-1.0, max(a.x, a.y));
}
/** Anteil des Tageslichts an dieser Stelle. */
float daylight(float td) { return td > 0.0 ? exp(-td * 0.19) : 1.0; }

#ifdef SHADOW
float shadowAt(vec3 w, vec3 n) {
  // etwas entlang der Flächennormalen versetzen, sonst beschattet sich die Fläche selbst
  vec3 p = (uShadowM * vec4(w + n * 0.055, 1.0)).xyz;
  if (p.z >= 1.0) return 1.0;
  vec2 e = abs(p.xy * 2.0 - 1.0);
  float edge = max(smoothstep(0.94, 1.0, e.x), smoothstep(0.90, 1.0, e.y));
  if (edge >= 1.0) return 1.0;
  vec2 t = uShadowP.xy;
#if SHADOW >= 5
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  vec2 r = vec2(cos(a), sin(a));
  vec2 q = vec2(-r.y, r.x);
  float s = texture(uShadow, vec3(p.xy, p.z));
  s += texture(uShadow, vec3(p.xy + (r * 1.6) * t, p.z));
  s += texture(uShadow, vec3(p.xy + (q * 1.6) * t, p.z));
  s += texture(uShadow, vec3(p.xy - (r * 1.6) * t, p.z));
  s += texture(uShadow, vec3(p.xy - (q * 1.6) * t, p.z));
  s *= 0.2;
#elif SHADOW >= 2
  float s = 0.5 * (texture(uShadow, vec3(p.xy + vec2(0.7, 0.45) * t, p.z)) + texture(uShadow, vec3(p.xy - vec2(0.7, 0.45) * t, p.z)));
#else
  float s = texture(uShadow, vec3(p.xy, p.z));
#endif
  return mix(s, 1.0, edge);
}
#endif

/** Licht der Tunnellampen (zwei Reihen an der Decke, alle 6 m) auf eine Fläche. */
vec3 tunnelLamps(vec3 w, vec3 n) {
  float s = (fract(-w.z / 6.0) - 0.5) * 6.0;
  vec3 a = vec3(-2.55 - w.x, 6.35 - w.y, s);
  vec3 b = vec3(2.55 - w.x, 6.35 - w.y, s);
  // Leuchtröhren sind lang: entlang z ein Stück abziehen
  a.z = sign(a.z) * max(0.0, abs(a.z) - 0.7);
  b.z = sign(b.z) * max(0.0, abs(b.z) - 0.7);
  float da = dot(a, a), db = dot(b, b);
  float la = max(0.0, dot(n, a) / sqrt(da) * 0.8 + 0.2) / (da * 0.085 + 0.42);
  float lb = max(0.0, dot(n, b) / sqrt(db) * 0.8 + 0.2) / (db * 0.085 + 0.42);
  return uTube * ((la + lb) * 0.62 + 0.085 + 0.04 * n.y);
}

/** Straßenlampen: links bei 6 m, rechts bei 18 m jedes Abschnitts (24 m). */
vec3 streetLamps(vec3 w, vec3 n) {
  float s = -w.z / 24.0;
  vec3 a = vec3(-LAMP_X - w.x, LAMP_Y - w.y, (fract(s + 0.25) - 0.5) * 24.0);
  vec3 b = vec3(LAMP_X - w.x, LAMP_Y - w.y, (fract(s - 0.25) - 0.5) * 24.0);
  float da = dot(a, a), db = dot(b, b);
  float la = max(0.0, dot(n, a) / sqrt(da) * 0.85 + 0.15) / (da * 0.042 + 0.5);
  float lb = max(0.0, dot(n, b) / sqrt(db) * 0.85 + 0.15) / (db * 0.042 + 0.5);
  return uLampCol * (la + lb) * 2.6;
}
/** Spiegelbild der Laternen auf nasser Straße: lange Lichtstreifen zum Betrachter hin. */
vec3 lampStreaks(vec3 w, vec3 r) {
  float t = (LAMP_Y - 0.3) / max(r.y, 0.02);
  vec2 h = w.xz + r.xz * t;
  float s = -h.y / 24.0;
  vec4 d = vec4(h.x + LAMP_X, (fract(s + 0.25) - 0.5) * 24.0, h.x - LAMP_X, (fract(s - 0.25) - 0.5) * 24.0) / t;
  vec2 q = vec2(d.x * d.x * 260.0 + d.y * d.y * 9.0, d.z * d.z * 260.0 + d.w * d.w * 9.0);
  return uLampCol * ((exp(-q.x) + exp(-q.y)) * 5.0 * exp(-t * 0.012));
}

vec3 ambientAt(vec3 n) {
  float up = 0.5 + 0.5 * n.y;
  float side = max(0.0, dot(n, uSunSide) * 0.6 + 0.4);
  return uAmbSky * up * up + uAmbGround * (1.0 - up) * (1.0 - up * 0.4) + uAmbSun * side * side;
}

/** Selbst Leuchtendes (Schilder, Wagenlicht): fürs Dunkle angepasste Augen soll es nicht heller blenden als „most“. */
float glow(float k, float most) { return min(k, most / uExposure); }

struct Light {
  float open;    // Tageslichtanteil
  float inside;  // im Tunnel (0/1 weich)
  float sun;     // Sonne trifft auf (Schatten, ohne Winkel)
};

Light lightOn(vec3 w, vec3 ng, bool lit) {
  Light L;
  float td = tunnelDepth(w);
  L.open = daylight(td);
  L.inside = smoothstep(-1.0, 3.0, td);
  L.sun = lit ? 1.0 - smoothstep(0.0, 5.0, td) : 0.0;
#ifdef SHADOW
  if (L.sun > 0.0) L.sun *= mix(1.0, shadowAt(w, ng), uShadowP.z);
#endif
  return L;
}
Light lightAt(vec3 w, vec3 ng) { return lightOn(w, ng, true); }

/** Glanz beruhigen: Wo sich die Normale von Bildpunkt zu Bildpunkt stark ändert, gilt die Fläche als rauer. */
float calm(vec3 n, float rough) {
  vec3 dx = dFdx(n), dy = dFdy(n);
  float a = rough * rough;
  return sqrt(sqrt(min(1.0, a * a + min(0.5 * (dot(dx, dx) + dot(dy, dy)), 0.2))));
}

/** Freier Himmel über dieser Stelle? 0 in Tunnel und Bahnhofshalle, mit etwas hereingewehtem Schnee am Rand. */
float underSky(vec3 w) {
  float k = 1.0 - smoothstep(-0.4, 3.2, tunnelDepth(w));
  if (abs(w.x) < uRoof.z && w.y < uRoof.w) k *= 1.0 - smoothstep(-0.6, 2.6, min(uRoof.x - w.z, w.z - uRoof.y));
  return k;
}
/**
 * Wie viel Schnee liegt hier? up: Neigung der Fläche, low: 0 Fuge … 1 Oberkante des Reliefs, patchy: große Unruhe (±1).
 * Auf der Laufstrecke ist er festgetreten und lückenhaft: Dort sollen Hindernisse und Pfeile klar zu sehen sein.
 */
float snowOn(vec3 w, float up, float low, float patchy) {
  float lie = smoothstep(0.34, 0.74, up + 0.10 * patchy);
  if (lie <= 0.0) return 0.0;
  float path = (1.0 - smoothstep(3.5, 4.3, abs(w.x))) * (1.0 - smoothstep(0.25, 0.5, w.y));
  float full = 0.94 - 0.10 * smoothstep(0.75, 1.0, low);
  float trod = clamp(0.62 + 0.30 * patchy - (low - 0.55) * 1.4, 0.16, 0.86);
  return lie * mix(full, trod, path) * uSnow.x * underSky(w);
}
/** Schneeweiß mit bläulichen Tiefen */
const vec3 SNOW = vec3(0.73, 0.78, 0.87);
/** Einzelne Kristalle blitzen in der Sonne und unter Laternen auf, nur aus der Nähe. */
float glitter(vec3 w, vec3 v, float dist) {
  if (uSnow.y <= 0.0 || dist > 17.0) return 0.0;
  vec2 g = w.xz * 21.0, i = floor(g), f = fract(g) - 0.5;
  float h = fract(sin(dot(i, vec2(41.3, 289.1))) * 43758.5453);
  float turn = sin(h * 91.0 + dot(v, vec3(37.0, 23.0, 41.0)) * (2.0 + 3.0 * h));
  return step(0.90, h) * smoothstep(0.93, 1.0, turn) * smoothstep(0.30, 0.05, length(f)) * (1.0 - smoothstep(9.0, 17.0, dist)) * uSnow.y;
}

/** Kreise, die Regentropfen ins Wasser schlagen: Neigung der Oberfläche. Zwei Lagen, damit kein Raster zu sehen ist. */
vec2 rainRings(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 g = p * (2.3 + 0.9 * fk) + fk * 17.3;
    vec2 id = floor(g);
    float h = fract(sin(dot(id, vec2(41.3, 289.1))) * 43758.5453);
    float turn = uTime * (1.1 + 0.5 * h) + h * 13.0;
    float n = floor(turn), age = turn - n;
    vec2 c = 0.5 + 0.22 * vec2(sin(n * 2.4 + h * 40.0), cos(n * 3.1 + h * 70.0));
    vec2 d = g - id - c;
    float r = length(d) + 1e-4;
    float w = r - age * 0.42;
    sum += d / r * sin(clamp(w * 34.0, -6.28, 6.28)) * smoothstep(0.17, 0.02, abs(w)) * (1.0 - age) * (1.0 - age);
  }
  return sum;
}
/**
 * Was in einer Pfütze steht: Häuserzeilen (im Dschungel Bäume) als dunkle Flächen vor dem Himmel, abends mit hellen
 * Fenstern. a: 1, wo der gespiegelte Strahl auf sie trifft.
 */
vec4 skyline(vec3 w, vec3 r) {
  float t = (${FACADE.toFixed(2)} - sign(r.x) * w.x) / max(abs(r.x), 0.002);
  float y = w.y + max(r.y, 0.0) * t, z = w.z + r.z * t;
  float cell = floor(z / 8.0) + step(0.0, r.x) * 57.0;
  float h = fract(sin(cell * 12.9898) * 43758.5453);
  bool wild = uBore.x > 6.0;
  float top = wild ? 7.0 + 3.0 * h + 1.6 * sin(z * 0.9 + h * 6.0) * sin(z * 0.37) : 10.5 + 5.0 * h;
  float a = smoothstep(0.35, -0.35, y - top) * smoothstep(140.0, 60.0, t);
  vec3 tint = wild ? vec3(0.10, 0.17, 0.08) : mix(vec3(0.34, 0.26, 0.19), vec3(0.30, 0.31, 0.32), h);
  vec3 c = tint * ambientAt(vec3(-sign(r.x), 0.0, 0.0)) * 1.25;
  if (!wild) {
    // Fenster: weiche Ränder, und was enger liegt als ein Bildpunkt, verschwimmt
    vec2 f = vec2(z / 2.0, (y - 0.8) / 3.1);
    vec2 soft = 0.10 + min(fwidth(f), 1.0);
    vec2 e = smoothstep(0.26 + soft, 0.26 - soft, abs(fract(f) - 0.5));
    float on = step(0.35, fract(sin(dot(floor(f), vec2(41.3, 289.1))) * 43758.5453));
    float fine = smoothstep(0.7, 0.2, max(soft.x, soft.y)) * smoothstep(90.0, 30.0, t);
    c = mix(c, uAmbSky * 0.3 + vec3(1.0, 0.66, 0.36) * (on * uLamp.z * 0.8), e.x * e.y * fine);
  }
  return vec4(c, a);
}
/** Eigenes Spiegelbild statt des Himmels: Farbe und Anteil. Setzt, wer eine Pfütze zeichnet, vor shade(). */
vec4 mirrored = vec4(0.0);

/** Beleuchtung einer Oberfläche. alb linear, n Normale, v Richtung zum Auge. */
vec3 shade(vec3 alb, vec3 n, float rough, float metal, float ao, vec3 w, vec3 v, Light L) {
  float ndv = clamp(dot(n, v), 0.001, 1.0);
  vec3 f0 = mix(vec3(0.04), alb, metal);
  vec3 dif = alb * (1.0 - metal);

  // Himmel und Rückstrahlung
  vec3 amb = ambientAt(n) * L.open;
  // Lampen
  vec3 lamp = vec3(0.0);
  if (L.inside > 0.0) lamp += tunnelLamps(w, n) * (uLamp.x * L.inside);
  if (uLamp.y > 0.0) lamp += streetLamps(w, n) * (uLamp.y * (1.0 - L.inside));
  // Lichtwelle: steile Front, weicher Schweif, oben an den Häusern schwächer
  if (uPulse.y > 0.0) {
    float q = w.z - uPulse.x;
    lamp += uPulseCol * (uPulse.y * exp(q < 0.0 ? q * 0.7 : -q / uPulse.z) * (0.45 + 0.55 * max(0.0, n.y * 0.5 + n.z * 0.8)) * exp(-w.y * 0.035 - max(0.0, abs(w.x) - 6.0) * 0.03));
  }
  vec3 col = dif * (amb + lamp) * ao;

  // Spiegelung: Himmel aus der Umgebungskarte, im Tunnel die Lampenreihen
  vec3 r = reflect(-v, n);
  vec3 env = amb;
  vec2 hit = w.xz + r.xz * ((6.3 - w.y) / max(r.y, 0.02));
  // überspringt ein Bildpunkt ganze Lampen, zählt ihr Mittelwert – sonst flimmern Schienen im flachen Winkel
  vec2 foot = fwidth(hit);
#ifdef LITE
  // raue Flächen spiegeln kaum: Dort genügt das Himmelslicht
  bool mirror = rough < 0.62;
#else
  const bool mirror = true;
#endif
  if (mirror) env = textureLod(uEnv, r, sqrt(rough) * 6.0).rgb * L.open;
  if (mirrored.a > 0.0) env = mix(env, mirrored.rgb * L.open, mirrored.a);
  if (mirror && L.inside > 0.0 && r.y > 0.02) {
    float sz = abs(fract(-hit.y / 6.0) - 0.5) * 6.0;
    float bl = 0.12 + rough * 1.6;
    float k = smoothstep(0.32 + bl + foot.x, 0.32 - bl * 0.4, abs(abs(hit.x) - 2.55)) / (1.0 + foot.x * 1.5);
    k *= mix(smoothstep(0.75 + bl, 0.75 - bl * 0.4, sz), 0.25, smoothstep(1.0, 4.5, foot.y));
    env += uTube * (k * 7.0 / (1.0 + rough * 14.0) + 0.05) * uLamp.x * L.inside;
  }
  vec4 rr = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a004 = min(rr.x * rr.x, exp2(-9.28 * ndv)) * rr.x + rr.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + rr.zw;
  float so = clamp(pow(ndv + ao, 1.5) - 1.0 + ao, 0.0, 1.0);
  col += env * (f0 * ab.x + ab.y) * so;

  // Sonne: matt und Glanzlicht
  float ndl = dot(n, uSunDir);
  if (ndl > 0.0 && L.sun > 0.0) {
    vec3 h = normalize(uSunDir + v);
    float ndh = clamp(dot(n, h), 0.0, 1.0);
    float ldh = clamp(dot(uSunDir, h), 0.0, 1.0);
    float a = max(rough * rough, 0.012);
    float a2 = a * a;
    float d = (ndh * a2 - ndh) * ndh + 1.0;
    float spec = a2 / (4.0 * d * d * max(0.1, ldh * ldh) * (rough + 0.5));
    col += uSunCol * (ndl * L.sun) * (dif + f0 * min(spec, 40.0));
  }
  return col;
}
`;

/** Normale, Tangente und Weltlage aus dem kompakten Format der Baukasten-Netze (siehe mesh.ts). */
export const PACKED_VERTEX = /* glsl */ `
attribute vec4 aNrm;
attribute vec2 aUv;
attribute vec4 aTint;
attribute vec4 aMat;
void basis(vec3 n, out vec3 b1, out vec3 b2) {
  float s = n.z >= 0.0 ? 1.0 : -1.0;
  float a = -1.0 / (s + n.z);
  float b = n.x * n.y * a;
  b1 = vec3(1.0 + s * n.x * n.x * a, s * b, -s * n.x);
  b2 = vec3(b, s + n.y * n.y * a, -n.y);
}
mat4 objectMatrix() {
#ifdef USE_INSTANCING
  return modelMatrix * instanceMatrix;
#else
  return modelMatrix;
#endif
}
`;

export function shared(extra: Record<string, { value: unknown }> = {}) {
  return { ...U, ...extra };
}

export function register<T extends ShaderMaterial>(m: T): T {
  registry.add(m);
  applyFeatures(m);
  return m;
}
export function unregister(m: ShaderMaterial) {
  registry.delete(m);
}

/** Tiefenvorsprung: rückt nur in der Tiefe nach vorn, Lage und Größe im Bild bleiben gleich. */
export const BIAS_GLSL = /* glsl */ `
#ifdef BIAS
uniform float uBias;
vec4 projectBiased(vec3 p) {
  vec4 v = vec4(eyeSpace(p), 1.0);
  vec4 o = projectionMatrix * v;
  vec4 q = projectionMatrix * vec4(v.xy, min(v.z + uBias, -0.25), 1.0);
  o.z = q.z / q.w * o.w;
  return o;
}
#else
vec4 projectBiased(vec3 p) { return project(p); }
#endif
`;

/**
 * Alles Feste: Gebäude, Boden, Möbel, Züge, Hindernisse. Farbe und Relief kommen aus den Oberflächen-Schichten.
 * fade: Deckkraft (Tore blenden vor der Kamera aus), bias: Tiefenvorsprung in Metern.
 */
export function solidMaterial(opts: { fade?: { value: number }; bias?: { value: number } } & ShaderMaterialParameters = {}): ShaderMaterial {
  const { fade, bias, ...rest } = opts;
  return register(
    new ShaderMaterial({
      uniforms: shared({ ...(fade ? { uFade: fade } : {}), ...(bias ? { uBias: bias } : {}) }),
      side: FrontSide,
      ...rest,
      defines: { ...(fade ? { FADE: 1 } : {}), ...(bias ? { BIAS: 1 } : {}) },
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
${BIAS_GLSL}
varying vec3 vW, vN, vT, vTint;
varying vec2 vUv;
varying float vAo;
flat varying vec4 vMat;
flat varying float vHand;
#ifdef LITE
uniform float uRough[${LAYER_NAMES.length}];
flat varying float vRough;
#endif
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vec3 p = bendWorld(w.xyz);
  vFog = fogAt(p, w.xyz);
  mat3 m3 = mat3(m);
  vec3 n = normalize(aNrm.xyz);
  vec3 b1, b2;
  basis(n, b1, b2);
  float a = aNrm.w * 3.14159265;
  vN = m3 * n;
  vT = m3 * (b1 * cos(a) + b2 * sin(a));
  vHand = determinant(m3) < 0.0 ? -1.0 : 1.0;
  vUv = aUv * 32.0;
  vTint = aTint.rgb * aTint.rgb * 1.6;
#ifdef USE_INSTANCING_COLOR
  vTint *= instanceColor;
#endif
  vAo = aTint.a;
  vMat = vec4(floor(aMat.x * 255.0 + 0.5), aMat.yzw);
#ifdef LITE
  vRough = uRough[int(vMat.x)];
#endif
  gl_Position = projectBiased(p);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
#ifdef FADE
uniform float uFade;
#endif
uniform mediump sampler2DArray uAlb;
varying vec3 vW, vN, vT, vTint;
varying vec4 vFog;
varying vec2 vUv;
varying float vAo;
flat varying vec4 vMat;
flat varying float vHand;
#ifdef LITE
flat varying float vRough;
#else
uniform mediump sampler2DArray uNrm;
#endif
void main() {
  vec3 ng = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  vec3 q = vec3(vUv, vMat.x);
  vec3 alb = texture(uAlb, q).rgb;
#ifdef LITE
  vec4 d = vec4(0.5, 0.5, vRough, 0.8);
#else
  vec4 d = texture(uNrm, q);
#endif
  // großflächige Unruhe, damit sich keine Kachel wiederholt
  float big = sin(vW.x * 0.61 + sin(vW.z * 0.23) * 2.1 + vW.y * 0.37) * sin(vW.z * 0.47 + sin(vW.x * 0.29 + vW.y * 0.2) * 1.7);
  alb *= vTint * (1.0 + 0.06 * big);
#ifdef NORMALMAPS
  vec3 t = normalize(vT - ng * dot(ng, vT));
  vec3 b = cross(ng, t) * vHand;
  vec2 nx = d.xy * 2.0 - 1.0;
  vec3 n = normalize(t * nx.x + b * nx.y + ng * sqrt(max(0.05, 1.0 - dot(nx, nx))));
#else
  vec3 n = ng;
#endif
  float rough = clamp(d.z * (1.0 - vMat.y), 0.05, 1.0);
#ifdef NORMALMAPS
  rough = calm(n, rough);
#endif
  float ao = vAo * mix(0.72, 1.0, d.w);
  // von der Sonne abgewandt: kein Schatten nachzusehen
  Light L = lightOn(vW, ng, dot(ng, uSunDir) > 0.0);
  // Schnee: deckt alles, was nach oben zeigt; blanke Schienen bleiben frei
  float snow = 0.0;
  if (uSnow.x > 0.0) {
    float bare = step(0.5, vMat.z) * (1.0 - smoothstep(0.3, 0.6, vW.y));
    snow = snowOn(vW, ng.y, d.w, big) * (1.0 - bare);
    // Hecken und Rasen: bereift, auch an den Seiten
    float green = smoothstep(0.015, 0.09, alb.g - max(alb.r, alb.b)) * smoothstep(0.55, 0.75, rough);
    if (green > 0.0) alb = mix(alb, SNOW * (0.34 + 0.75 * min(1.0, dot(alb, vec3(1.1, 2.4, 0.6)))), green * 0.62 * uSnow.x * underSky(vW));
    alb = mix(alb, SNOW * (0.96 + 0.05 * big), snow);
    rough = mix(rough, 0.82, snow);
    n = normalize(mix(n, ng, snow * 0.55));
    ao = mix(ao, max(ao, 0.75), snow);
  }
  // Nässe: Boden spiegelt, Pfützen stehen in den Vertiefungen
  float wet = 0.0;
  if (uLamp.w + uRain.x > 0.0 && ng.y > 0.9) {
    float rain = uRain.x > 0.0 ? uRain.x * underSky(vW) : 0.0;
    wet = max(uLamp.w, rain) * (1.0 - snow);
    float pud = smoothstep(0.15, 0.75, big * 0.5 + 0.55 - d.w * 0.6) * wet;
    float film = 0.0;
    // Im Regen laufen die Vertiefungen voll: klare Ränder, darüber ein Wasserspiegel. Nur, wo Wasser stehen bleibt –
    // zwischen Bohlen und im Schotter läuft es ab.
    if (rain > 0.0 && abs(vW.y - 0.15) < 0.45 && vMat.x > ${LAYER_INDEX.asphalt - 0.5} && vMat.x < ${LAYER_INDEX.erde + 0.5}) {
      float low = big * 0.5 + 0.16 * sin(vW.x * 3.1 + sin(vW.z * 1.7) * 1.3) * sin(vW.z * 2.3) - (d.w - 0.7) * 0.5;
      film = smoothstep(0.06, 0.17, low) * rain;
      pud = max(pud, film);
    }
    rough = mix(rough, 0.07, pud * 0.9);
    n = normalize(mix(n, ng, pud * 0.92));
    if (film > 0.0) {
      rough = mix(rough, 0.05, film);
      n = normalize(mix(n, ng, film));
      float far = length(cameraPosition - vW);
      if (uRain.y > 0.0 && far < 22.0) {
        vec2 ring = rainRings(vW.xz) * (film * 0.16 * (1.0 - smoothstep(9.0, 22.0, far)));
        n = normalize(n + vec3(ring.x, 0.0, ring.y));
      }
      vec3 r = reflect(-v, n);
      mirrored = skyline(vW, vec3(r.x, abs(r.y), r.z));
      mirrored.a *= film;
      alb *= 1.0 - 0.45 * film;
    }
    alb *= 1.0 - 0.45 * wet * (0.4 + 0.6 * pud);
  }
  vec3 col = shade(alb, n, rough, vMat.z * (1.0 - snow), ao, vW, v, L);
  if (snow > 0.3) col += (uSunCol * L.sun * 1.6 + uLampCol * uLamp.y * 1.2) * (glitter(vW, v, length(cameraPosition - vW)) * snow);
  if (wet * uLamp.y > 0.01) {
    float ndv = max(0.02, v.y);
    float fr = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    col += lampStreaks(vW, reflect(-v, normalize(mix(n, ng, 0.75)))) * (fr * wet * uLamp.y * (1.0 - L.inside) * (1.0 - smoothstep(0.25, 0.7, rough) * 0.85));
  }
  col += alb * (vMat.w * vMat.w * (9.0 + 5.0 * uEcho.x + 4.0 * uEcho.y) * (1.0 - snow));
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
#ifdef FADE
  gl_FragColor.a = uFade;
#endif
}`,
    }),
  );
}
