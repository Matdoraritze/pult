// Besondere Materialien der Welt: Fensterglas mit echten Räumen dahinter, Laub, Schilder, Wasser.
import { DoubleSide, LinearFilter, LinearMipmapLinearFilter, NearestFilter, SRGBColorSpace, ShaderMaterial, Texture, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { WorldId } from '../../modi/welten';
import leafCover from '../assets/blatt.a.webp?url';
import leafColor from '../assets/blatt.c.webp?url';
import jungleCover from '../assets/dschungel.a.webp?url';
import jungleColor from '../assets/dschungel.c.webp?url';
import { BEND_GLSL, FOG_GLSL, LIGHT_GLSL, PACKED_VERTEX, STIR_GLSL, register, shared } from './shading';
import { PAINT_VERTEX, loadBitmap, paint } from './surfaces';

export const LEAF_TEX = { value: null as Texture | null };

let leaves: WebGLRenderTarget | null = null;

export const leafUrls = (world: WorldId) => (world === 'tempel' ? [jungleColor, jungleCover] : [leafColor, leafCover]);

/**
 * Blattwerk laden. Farbe und Deckung sind zwei Bilder und kommen erst auf der Grafikkarte zusammen: In einem Bild mit
 * Deckung verwirft Safari die Farbe unter den durchsichtigen Stellen, und ferne Bäume bekämen dunkle Ränder.
 */
export async function loadLeaves(renderer: WebGLRenderer, world: WorldId = 'stadt') {
  const images = await Promise.all(leafUrls(world).map((x) => loadBitmap(x)));
  const [color, cover] = images.map((img) => {
    const t = new Texture(img);
    t.flipY = false;
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = NearestFilter;
    t.needsUpdate = true;
    return t;
  });
  color.colorSpace = SRGBColorSpace;
  const target = new WebGLRenderTarget(images[0].width, images[0].height, {
    depthBuffer: false,
    colorSpace: SRGBColorSpace,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()),
  });
  const mat = new ShaderMaterial({
    uniforms: { uColor: { value: color }, uCover: { value: cover } },
    vertexShader: PAINT_VERTEX,
    fragmentShader: /* glsl */ `
uniform sampler2D uColor, uCover;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  gl_FragColor = vec4(texelFetch(uColor, p, 0).rgb, texelFetch(uCover, p, 0).g);
}`,
    depthTest: false,
    depthWrite: false,
  });
  paint(renderer, mat, target);
  mat.dispose();
  for (const t of [color, cover]) t.dispose();
  for (const img of images) img.close();
  leaves?.dispose();
  leaves = target;
  LEAF_TEX.value = target.texture;
}

/** Laub: Karten mit Deckung, vom Wind bewegt, im Gegenlicht durchscheinend. aMat: –, Schwung, Durchscheinen, Takt. */
export function leafMaterial(smooth: boolean): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared({ uLeaf: LEAF_TEX }),
      side: DoubleSide,
      alphaToCoverage: smooth,
      defines: smooth ? { COVERAGE: 1 } : {},
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
${STIR_GLSL}
uniform float uTime;
uniform vec4 uEcho;
varying vec3 vW, vP, vN, vTint;
varying vec2 vUv;
varying float vAo;
flat varying float vTrans;
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  float ph = aMat.w * 6.2831853 + w.x * 0.35 + w.z * 0.22;
  float gust = 0.65 + 0.35 * sin(uTime * 0.55 + w.z * 0.05) + 0.9 * uEcho.z;
  // Sprünge und Treffer der Figur laufen durchs Laub
  vec3 stir = stirAt(w.xyz);
  float a = aMat.y * (gust + min(1.6, stir.y * 2.2));
  w.x += (sin(uTime * 1.9 + ph) + 0.4 * sin(uTime * 4.7 + ph * 2.3)) * a * 0.16;
  w.y += sin(uTime * 2.6 + ph * 1.7) * a * 0.06;
  w.z += cos(uTime * 1.6 + ph * 1.3) * a * 0.10 + aMat.y * 0.28 * uEcho.z;
  w.xz += stir.xz * aMat.y * 0.62;
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vN = mat3(m) * normalize(aNrm.xyz);
  vUv = aUv * 32.0;
  vTint = aTint.rgb * aTint.rgb * 1.6;
  vAo = aTint.a;
  vTrans = aMat.z;
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
uniform sampler2D uLeaf;
varying vec3 vW, vP, vN, vTint;
varying vec2 vUv;
varying float vAo;
flat varying float vTrans;
void main() {
  vec4 t = texture2D(uLeaf, vUv);
#ifdef COVERAGE
  float cov = clamp((t.a - 0.40) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0);
  if (cov < 0.03) discard;
#else
  float cov = 1.0;
  if (t.a < 0.42) discard;
#endif
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  vec3 alb = t.rgb * vTint;
  float trans = vTrans;
  if (uSnow.x > 0.0) {
    // Raureif auf jedem Blatt, oben auf den Ästen liegt Schnee
    float k = underSky(vW) * uSnow.x;
    float l = dot(t.rgb, vec3(0.3, 0.55, 0.15));
    float frost = k * (0.52 + 0.34 * smoothstep(-0.1, 0.75, n.y + 0.25 * sin(vW.x * 2.1 + vW.y * 1.7) * sin(vW.z * 1.9)));
    alb = mix(alb, SNOW * (0.62 + 0.9 * min(l, 0.42)), frost);
    trans *= 1.0 - 0.7 * k;
  }
  Light L = lightAt(vW, n);
  vec3 col = shade(alb, n, 0.62, 0.0, vAo, vW, v, L);
  // Sonne scheint durch die Blätter
  float through = max(0.0, 0.35 - dot(n, uSunDir)) * 0.55 + 0.9 * pow(max(0.0, dot(-v, uSunDir)), 5.0);
  col += uSunCol * alb * vec3(1.15, 1.1, 0.45) * (through * L.sun * trans * (0.35 + 0.65 * vAo));
  // Lichterketten: warme Punkte zwischen den Zweigen, sobald die Laternen brennen
  float lit = uSnow.x * uLamp.y;
  if (lit > 0.01) {
    vec3 g = vW * 1.9, i = floor(g), f = fract(g) - 0.5;
    vec3 h = fract(sin(vec3(dot(i, vec3(41.3, 289.1, 73.7)), dot(i, vec3(113.5, 37.9, 201.1)), dot(i, vec3(67.7, 151.3, 19.3)))) * 43758.5453);
    float d = length(f - (h - 0.5) * 0.45);
    // in der Ferne größer und schwächer, damit nichts flimmert
    float size = 0.13 + 0.006 * length(cameraPosition - vW);
    float bulb = exp(-(d * d) / (size * size)) * min(1.0, 0.026 / (size * size));
    float glow = exp(-d * d * 9.0) * 0.16;
    col += vec3(1.0, 0.55, 0.19) * ((bulb * 7.0 + glow) * step(0.3, h.x) * lit * underSky(vW));
  }
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
  gl_FragColor.a = cov;
}`,
    }),
  );
}


/**
 * Fensterglas: Der Raum dahinter wird je Bildpunkt aus dem Blickwinkel berechnet (Wände, Decke, Regale, Vorhänge),
 * davor spiegeln sich Himmel und die Häuser gegenüber. aMat: Art, Zufall, Breite/8, Höhe/8; Bildlage in Metern.
 */
export function glassMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
varying vec3 vW, vP, vN, vT, vTint;
varying vec2 vUv;
varying float vAo;
flat varying vec4 vMat;
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  mat3 m3 = mat3(m);
  vec3 n = normalize(aNrm.xyz);
  vec3 b1, b2;
  basis(n, b1, b2);
  float a = aNrm.w * 3.14159265;
  vN = m3 * n;
  vT = m3 * (b1 * cos(a) + b2 * sin(a));
  vUv = aUv * 32.0;
  vTint = aTint.rgb * aTint.rgb * 1.6;
  vAo = aTint.a;
  vMat = vec4(floor(aMat.x * 255.0 + 0.5), aMat.y, aMat.zw * 8.0);
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vW, vP, vN, vT, vTint;
varying vec2 vUv;
varying float vAo;
flat varying vec4 vMat;
float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
/** Anteil eines Bildpunkts (Breite f), den eine Leiste der halben Breite w im Abstand c bedeckt */
float bar(float c, float w, float f) { return clamp((w - c) / f + 0.5, 0.0, 1.0) - clamp((-w - c) / f + 0.5, 0.0, 1.0); }
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  vec3 t = normalize(vT);
  vec3 b = vec3(0.0, 1.0, 0.0);
  float kind = vMat.x, seed = vMat.y;
  // Fassung für die Ferne: Rahmen und Sprossen zeichnet das Glas gleich mit (Nummern siehe SASH in atlas.ts)
  float sash = floor(kind / 8.0);
  kind -= sash * 8.0;
  vec2 size = vMat.zw;
  vec2 p = vec2(vUv.x, -vUv.y);
  Light L = lightAt(vW, n);
  float day = L.open;
  vec3 col;
  float ndv = clamp(dot(n, v), 0.02, 1.0);
  // abends brennt in den meisten Zimmern Licht (die Bahnen haben ihr eigenes, siehe unten)
  float lit = kind > 3.5 ? 0.0 : step(h1(seed * 7.0 + 0.3), 0.72) * uLamp.z;
  // Mit jeder Serie werden mehr Zimmer wach, auch am Tag; Münzen lassen sie kurz aufleuchten
  if (kind < 3.5) lit = max(lit, (0.55 + 0.75 * uEcho.y) * smoothstep(0.0, 0.12, uEcho.x * 0.85 - h1(seed * 19.7 + 0.1)));
  vec3 dayIn = ambientAt(n) * day;

  if (kind < 4.5) {
    // Blickstrahl im Raum: rechts, oben, hinein
    vec3 d = vec3(-dot(v, t), -v.y, ndv);
    float shop = step(1.5, kind) * step(kind, 3.5);
    float D = kind > 3.5 ? 2.0 : mix(3.4, 3.0, shop);
    vec2 lo = mix(vec2(-0.7, -0.85), vec2(0.0), shop);
    vec2 hi = size + mix(vec2(0.7, 0.35), vec2(0.0), shop);
    vec2 inv = 1.0 / (abs(d.xy) + 1e-4);
    vec2 side = mix(p - lo, hi - p, step(0.0, d.xy)) * inv;
    float tz = D / d.z;
    float tm = min(tz, min(side.x, side.y));
    vec3 q = vec3(p, 0.0) + d * tm;
    float hue = h1(seed * 13.0);
    vec3 wall = mix(vec3(0.62, 0.55, 0.45), vec3(0.45, 0.52, 0.56), step(0.6, hue)) * (0.85 + 0.3 * h1(seed * 3.0));
    vec3 c = wall;
    if (tm == tz) {
      if (kind > 1.5 && kind < 2.5) {
        // Laden: Regale voller Ware
        vec2 g = vec2(q.x / 0.24, q.y / 0.42);
        vec2 id = floor(g), f = fract(g);
        float item = h2(id + floor(seed * 57.0));
        float ht = 0.45 + 0.42 * h2(id + 9.0);
        vec3 ware = 0.5 + 0.42 * cos(6.2831 * (item * 1.0 + vec3(0.02, 0.36, 0.62)) + hue * 3.0);
        float on = step(0.10, f.x) * step(f.x, 0.90) * step(0.10, f.y) * step(f.y, ht + 0.1) * step(0.16, item);
        c = mix(vec3(0.24, 0.17, 0.11) * (0.5 + 0.5 * step(f.y, 0.10)), ware, on);
        // Regale enden, darüber und daneben Wand
        c = mix(wall, c, step(q.y, 2.3) * step(0.25, fract(q.x / 1.9 + hue)));
      } else if (kind > 2.5 && kind < 3.5) {
        // Café: Theke, Tafel, Flaschen
        c = mix(vec3(0.30, 0.19, 0.11), wall, step(1.05, q.y));
        vec2 g = vec2(q.x / 0.13, (q.y - 1.35) / 0.36);
        float bt = h2(floor(g));
        if (q.y > 1.35 && q.y < 2.07) c = mix(c * 0.6, vec3(0.2 + bt * 0.6, 0.35 + 0.3 * fract(bt * 7.0), 0.18), step(0.25, fract(g.x)) * step(fract(g.y), 0.7));
      } else if (kind > 3.5) {
        // gegenüber: die Fenster der anderen Wagenseite
        vec2 g = vec2(fract(q.x / 1.45 + 0.1), q.y);
        c = mix(vec3(0.62, 0.52, 0.38), vec3(0.98, 1.06, 1.12), step(0.08, g.x) * step(g.x, 0.92) * step(0.05, g.y) * step(g.y, 0.95));
      } else {
        // Wohnung und Büro: Bild an der Wand, Tür
        vec2 r2 = abs(q.xy - vec2(size.x * (0.25 + 0.5 * hue), 1.15)) - vec2(0.34, 0.26);
        if (max(r2.x, r2.y) < 0.0) c = mix(vec3(0.12), 0.45 + 0.4 * cos(6.28 * (seed * 5.0 + vec3(0.0, 0.33, 0.6))), step(max(r2.x, r2.y), -0.05));
      }
    } else if (tm == side.y) c = d.y > 0.0 ? wall * 1.25 : vec3(0.24, 0.17, 0.12);
    else c = wall * 0.8;
    if (shop > 0.5) {
      // Tresen oder Tische mitten im Raum, dazu Pendelleuchten
      float tc = 1.35 / d.z;
      vec2 e = p + d.xy * tc;
      if (tc < tm) {
        float seg = fract(e.x / 1.7 + seed * 3.0);
        if (e.y < 0.92 && seg > 0.22 && seg < 0.86) {
          c = mix(vec3(0.34, 0.22, 0.13), vec3(0.62, 0.45, 0.28), step(0.86, e.y));
          q.z = 1.35;
        } else if (e.y > 0.92 && e.y < 1.16 && seg > 0.3 && seg < 0.8) {
          float it = h2(vec2(floor(e.x / 0.16), floor(seed * 91.0)));
          if (e.y < 0.92 + 0.2 * it && fract(e.x / 0.16) > 0.18) { c = 0.5 + 0.42 * cos(6.2831 * (it * 3.0 + vec3(0.0, 0.33, 0.6))); q.z = 1.35; }
        }
        vec2 lp = vec2((fract(e.x / 1.5 + 0.5) - 0.5) * 1.5, e.y - (size.y - 0.62));
        float bulb = smoothstep(0.17, 0.13, length(lp * vec2(1.0, 1.5)));
        c = mix(c, vec3(9.0, 6.4, 3.6) * (0.35 + 0.9 * uLamp.z), bulb);
      }
    }
    if (kind > 3.5) {
      // Fahrgastraum: Sitzreihen, Haltestangen, einige Fahrgäste
      float tc = 0.55 / d.z;
      vec2 e = p + d.xy * tc;
      if (tc < tm) {
        float cell = floor(e.x / 0.78);
        vec2 f = vec2(fract(e.x / 0.78) * 0.78 - 0.39, e.y);
        float who = h2(vec2(cell, floor(seed * 977.0)));
        if (who > 0.42) {
          float cc = h1(cell * 3.7 + seed * 31.0);
          vec3 coat = cc < 0.25 ? vec3(0.10, 0.14, 0.24) : cc < 0.5 ? vec3(0.34, 0.24, 0.14) : cc < 0.75 ? vec3(0.13, 0.22, 0.17) : vec3(0.36, 0.13, 0.11);
          vec2 b2 = (f - vec2(0.0, 0.02)) / vec2(0.23, 0.34);
          if (dot(b2, b2) < 1.0) { c = coat; q.z = 0.6; }
          vec2 hd = (f - vec2(0.0, 0.44)) / vec2(0.105, 0.135);
          if (dot(hd, hd) < 1.0) { c = mix(vec3(0.72, 0.50, 0.38), vec3(0.42, 0.27, 0.19), h1(who * 9.0)); q.z = 0.6; if (hd.y > 0.25) c = vec3(0.16, 0.10, 0.07) * (0.6 + who); }
        }
        if (f.y < 0.12 && abs(f.x) > 0.27) { c = vec3(0.10, 0.28, 0.25); q.z = 0.6; }
        if (abs(f.x - 0.37) < 0.014) { c = vec3(0.95, 0.78, 0.42); q.z = 0.5; }
      }
    }
    // Licht im Raum: tagsüber vom Fenster, abends von der Lampe
    float depth = q.z;
    vec3 light = dayIn * (0.75 / (1.0 + depth * 0.55)) + uSunCol * (0.055 * day) + vec3(1.0, 0.68, 0.38) * (lit * (1.9 - 0.25 * depth)) * (shop > 0.5 ? 1.5 : 1.0);
    // Läden und Cafés haben auch am Tag Licht an
    light += vec3(1.0, 0.80, 0.55) * (0.34 * shop * day);
    if (kind > 3.5) light += vec3(1.0, 0.93, 0.82) * glow(0.32 + 0.9 * uLamp.z + 0.8 * L.inside, 1.2);
    col = c * light;
    // Vorhänge oder Lamellen kurz hinter dem Glas
    if (kind < 1.5) {
      vec2 e = p + d.xy * (0.10 / d.z);
      if (kind > 0.5) {
        float cw = size.x * (0.13 + 0.17 * h1(seed * 31.0));
        float inside = min(e.x, size.x - e.x);
        float fold = 0.72 + 0.28 * sin(e.x * 58.0 + 2.0 * sin(e.y * 1.3 + seed * 20.0));
        float cv = 1.0 - smoothstep(cw - 0.02, cw + 0.01, inside + 0.05 * sin(e.y * 2.2 + seed * 9.0));
        vec3 cc = vTint * fold * (dayIn * 0.85 + uSunCol * 0.09 * day * L.sun + vec3(1.0, 0.7, 0.42) * lit * 0.8);
        col = mix(col, cc, cv * 0.96);
      } else {
        float drop = size.y * (1.0 - 0.75 * h1(seed * 17.0));
        float slat = 0.6 + 0.4 * smoothstep(0.15, 0.6, fract(e.y / 0.075));
        float on = step(drop, e.y);
        col = mix(col, vec3(0.72) * slat * (dayIn * 0.8 + uSunCol * 0.07 * day * L.sun + vec3(1.0, 0.8, 0.55) * lit * 0.7), on * 0.95);
      }
    }
  } else {
    // Glasdach, Geländer: nur getönt
    col = vTint * (dayIn * 0.9 + uSunCol * 0.16 * L.sun * day) + uLampCol * 0.10 * uLamp.z;
  }

  // jede Scheibe steht eine Spur anders – dadurch bricht sich die Spiegelung wie bei echten Fenstern
  vec3 nn = normalize(n + t * (h1(seed * 5.0) - 0.5) * 0.035 + b * (h1(seed * 11.0) - 0.5) * 0.03);
  vec3 r = reflect(-v, nn);
  vec3 env = textureLod(uEnv, r, 0.6).rgb * day;
  if (kind < 3.5 && abs(r.x) > 0.02) {
    // Häuserzeile gegenüber
    float k = (-sign(vW.x) * 8.4 - vW.x) / r.x;
    if (k > 0.0) {
      vec3 hit = vW + r * k;
      float cell = floor(hit.z / 11.0);
      float top = 9.0 + 5.0 * h1(cell * 1.7);
      vec3 fac = mix(vec3(0.55, 0.42, 0.30), vec3(0.62, 0.56, 0.48), h1(cell * 3.1));
      vec2 w2 = fract(vec2(hit.z / 2.6, hit.y / 3.2));
      float win = step(0.3, w2.x) * step(w2.x, 0.72) * step(0.3, w2.y) * step(w2.y, 0.8);
      vec3 fc = fac * mix(1.0, 0.25, win) * (dayIn * 0.7 + uSunCol * 0.10 * day) + vec3(1.0, 0.65, 0.35) * win * uLamp.z * 0.5 * step(0.4, h2(floor(vec2(hit.z / 2.6, hit.y / 3.2))));
      env = mix(fc, env, smoothstep(top - 0.15, top + 0.15, hit.y));
    }
  }
  float F = 0.05 + 0.95 * pow(1.0 - ndv, 4.5);
  col = mix(col, env, clamp(F, 0.0, 1.0));
  // Glanzlicht der Sonne
  vec3 h = normalize(uSunDir + v);
  col += uSunCol * (pow(max(dot(nn, h), 0.0), 900.0) * 14.0 * L.sun);
  if (sash > 0.5) {
    bool steel = sash > 3.5;
    float form = steel ? sash - 3.0 : sash;
    vec2 e = min(p, size - p);
    vec2 f = max(fwidth(p), 1e-4);
    float clear = (1.0 - bar(e.x - 0.03, 0.035, f.x)) * (1.0 - bar(e.y - 0.03, 0.035, f.y));
    if (form < 1.5 && steel) {
      vec2 nn = max(vec2(2.0), floor(size / 0.62 + 0.5));
      vec2 g = (fract(p / size * nn + 0.5) - 0.5) * size / nn;
      clear *= (1.0 - bar(g.x, 0.017, f.x)) * (1.0 - bar(g.y, 0.017, f.y));
    } else if (form < 2.5) {
      clear *= 1.0 - bar(p.x - size.x * 0.5, 0.04, f.x);
      if (form < 1.5) clear *= 1.0 - bar(p.y - size.y * 0.7, 0.035, f.y);
    }
    vec3 fl = (steel ? vec3(0.05, 0.055, 0.06) : vec3(0.80, 0.78, 0.74)) * (dayIn + uSunCol * max(0.0, dot(n, uSunDir)) * L.sun);
    col = mix(fl, col, clear);
  }
  // die Lichtwelle zieht über die Scheiben
  if (uPulse.y > 0.0) {
    float q = vW.z - uPulse.x;
    col += uPulseCol * (uPulse.y * 0.34 * exp(q < 0.0 ? q * 0.7 : -q / uPulse.z) * exp(-vW.y * 0.05));
  }
  col *= vAo;
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
    }),
  );
}

/**
 * Durchsichtiges Glas: leicht getönt, spiegelt den Himmel, fängt die Sonne. aMat.x 9 und 10 sind Feuer und Gischt der
 * Tempelstadt: bewegte Bilder auf gekreuzten Flächen.
 */
export function clearMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
${STIR_GLSL}
varying vec3 vW, vP, vN, vTint;
varying vec2 vUv;
varying float vStir;
flat varying vec2 vKind;
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vN = mat3(m) * normalize(aNrm.xyz);
  vTint = aTint.rgb * aTint.rgb * 1.6;
  vUv = aUv * 32.0;
  vKind = vec2(floor(aMat.x * 255.0 + 0.5), aMat.y);
  vStir = vKind.x > 8.5 ? stirAt(vW).y : 0.0;
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vW, vP, vN, vTint;
varying vec2 vUv;
varying float vStir;
flat varying vec2 vKind;
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Feuer: Zungen, die nach oben schmaler werden und züngeln. */
void flame() {
  float y = vUv.y, seed = vKind.y * 91.0, t = uTime * 1.7 + seed;
  float sway = (soft(vec2(y * 1.7 - t * 1.6, seed)) - 0.5) * 0.9 * y;
  float x = vUv.x + sway;
  float lick = soft(vec2(x * 2.6 + seed, y * 2.1 - t * 2.4)) * 0.65 + soft(vec2(x * 5.5, y * 4.6 - t * 3.9 + seed)) * 0.35;
  float body = 1.0 - smoothstep(0.0, 1.0, abs(x) / (0.80 * pow(max(1.0 - y, 0.0), 0.62) * smoothstep(-0.10, 0.22, y) + 0.02));
  // ein Stoß lässt das Feuer auflodern, eine Serie nährt es
  float fan = min(0.5, vStir * 0.7) + 0.18 * uEcho.x + 0.15 * uEcho.y;
  float k = body * (1.35 + fan) - (1.0 - lick) * (0.25 + 0.95 * y);
  float a = smoothstep(0.04, 0.34, k) * smoothstep(1.0, 0.8, abs(vUv.x)) * smoothstep(1.0, 0.85, y);
  if (a < 0.01) discard;
  vec3 c = mix(vec3(1.0, 0.10, 0.01) * 1.1, vec3(1.0, 0.30, 0.03) * 1.7, smoothstep(0.08, 0.45, k));
  c = mix(c, vec3(1.0, 0.60, 0.16) * 2.3, smoothstep(0.45, 1.0, k) * smoothstep(0.75, 0.15, y));
  gl_FragColor = finish(mix(c * (steady() * (1.0 + 0.8 * fan)), vFog.rgb, vFog.a * 0.7));
  gl_FragColor.a = a;
}
/** Gischt am Fuß eines Wasserfalls: weiche Schwaden, die aufsteigen. */
void spray() {
  float seed = vKind.y * 57.0, t = uTime * 0.55 + seed;
  vec2 q = vec2(vUv.x * 1.6, vUv.y * 1.8);
  float n = soft(q * 1.5 + vec2(seed, -t * 1.3)) * 0.6 + soft(q * 3.4 + vec2(-t * 0.6, -t * 2.1 + seed)) * 0.4;
  float a = smoothstep(0.30, 0.85, n + 0.28 * (1.0 - vUv.y)) * smoothstep(1.0, 0.35, abs(vUv.x)) * smoothstep(1.0, 0.15, vUv.y) * smoothstep(0.0, 0.10, vUv.y);
  vec3 n0 = vec3(0.0, 1.0, 0.0);
  Light L = lightAt(vW, n0);
  vec3 c = vTint * (ambientAt(n0) * L.open + uSunCol * 0.16 * L.sun + uTube * 0.35 * L.inside);
  gl_FragColor = finish(mix(c, vFog.rgb, vFog.a));
  gl_FragColor.a = a * 0.62;
}
void main() {
  if (vKind.x > 9.5) { spray(); return; }
  if (vKind.x > 8.5) { flame(); return; }
  vec3 v = normalize(cameraPosition - vP);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float F = 0.05 + 0.75 * pow(1.0 - ndv, 4.0);
  Light L = lightAt(vW, n);
  vec3 env = textureLod(uEnv, reflect(-v, n), 1.0).rgb * L.open;
  vec3 h = normalize(uSunDir + v);
  float glint = pow(max(dot(n, h), 0.0), 700.0) * 20.0 * L.sun;
  float a = F + 0.10;
  vec3 col = (env * F + vTint * ambientAt(n) * 0.10 * L.open + vTint * uLampCol * uLamp.z * 0.02) / a + uSunCol * glint;
  col = mix(col, vFog.rgb, vFog.a);
  gl_FragColor = finish(col);
  gl_FragColor.a = clamp(a + glint, 0.0, 1.0);
}`,
    }),
  );
}

/**
 * Wasser: gekräuselte Fläche mit Himmelsspiegelung, Sonnenglitzern und Tiefe. aMat.y > 0: Wasserfall – das Wasser stürzt
 * an der Fläche herab (Höhe über dem Fuß in aMat.z, 0–1), mit Strähnen, Gischt und durchscheinendem Licht.
 */
export function waterMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
varying vec3 vW, vP, vTint, vN;
varying vec4 vFall;
varying float vAo;
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vTint = aTint.rgb * aTint.rgb * 1.6;
  vAo = aTint.a;
  vN = mat3(m) * normalize(aNrm.xyz);
  vFall = vec4(aUv * 32.0, aMat.yz);
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vW, vP, vTint, vN;
varying vec4 vFall;
varying float vAo;
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Wasserfall: Strähnen, die nach unten schneller werden und unten in Gischt zerfallen. */
vec3 fallColor() {
  float x = vFall.x, up = vFall.w;
  float y = vFall.y - uTime * 5.2;
  float sheet = soft(vec2(x * 1.3 + 0.35 * sin(vFall.y * 0.8), y * 0.16));
  float strand = soft(vec2(x * 5.2, y * 0.42)) * 0.6 + soft(vec2(x * 13.0, y * 0.95 + 7.0)) * 0.4;
  float foam = clamp(smoothstep(0.42, 0.86, strand * 0.72 + sheet * 0.42) + smoothstep(0.30, 0.0, up) * 0.85 + smoothstep(0.95, 1.0, up) * 0.35, 0.0, 1.0);
  vec3 n = normalize(vN);
  Light L = lightAt(vW, n);
  float td = L.open;
  vec3 v = normalize(cameraPosition - vP);
  vec3 lit = ambientAt(normalize(n + vec3(0.0, 0.6, 0.0))) * td + uSunCol * ((0.34 * max(0.0, dot(n, uSunDir)) + 0.20 * pow(max(0.0, dot(-v, uSunDir)), 4.0) + 0.05) * L.sun);
  if (L.inside > 0.0) lit += tunnelLamps(vW, n) * (uLamp.x * L.inside);
  if (uLamp.y > 0.0) lit += uLampCol * uLamp.y * 0.06;
  vec3 deep = vTint * (0.55 + 0.6 * sheet);
  return mix(deep, vec3(0.90, 0.97, 1.0), foam) * lit * (0.72 + 0.4 * strand) * vAo;
}
vec2 wave(vec2 p, vec2 d, float k, float s, float a) {
  float f = dot(p, d) * k + uTime * s;
  return d * cos(f + 1.4 * sin(dot(p, d.yx) * k * 0.37 + uTime * 0.3)) * a;
}
void main() {
  if (vFall.z > 0.5) {
    gl_FragColor = finish(mix(fallColor(), vFog.rgb, vFog.a));
    return;
  }
  vec2 p = vW.xz;
  float dist = length(cameraPosition - vP);
  float fade = 1.0 / (1.0 + dist * 0.012);
  vec2 g = wave(p, vec2(0.80, 0.60), 0.55, 0.9, 0.050) + wave(p, vec2(-0.45, 0.89), 0.92, 1.2, 0.045)
         + wave(p, vec2(0.97, -0.24), 1.9, 1.7, 0.040) + wave(p, vec2(-0.71, -0.70), 3.1, 2.3, 0.034)
         + wave(p, vec2(0.24, 0.97), 5.3, 3.1, 0.026) * fade + wave(p, vec2(0.62, -0.78), 8.7, 4.0, 0.022) * fade;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(cameraPosition - vP);
  float ndv = clamp(dot(n, v), 0.02, 1.0);
  float F = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
  Light L = lightAt(vW, vec3(0.0, 1.0, 0.0));
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.02;
  vec3 env = textureLod(uEnv, r, 0.8).rgb * L.open;
  // Wasserkörper: von oben grünlich klar, Himmelslicht streut zurück
  vec3 deep = vTint * (uAmbSky * 0.75 + uSunCol * 0.16 * max(0.0, uSunDir.y) * L.sun) * L.open;
  vec3 col = mix(deep, env, F);
  vec3 h = normalize(uSunDir + v);
  float s = pow(max(dot(n, h), 0.0), 420.0) * 34.0 + pow(max(dot(n, h), 0.0), 60.0) * 0.35;
  col += uSunCol * s * L.sun * min(1.0, F * 4.0 + 0.1);
  if (uLamp.y > 0.01) col += lampStreaks(vW + vec3(0.0, 5.1 + vW.y, 0.0) * 0.0, r) * (F * uLamp.y);
  // in der Höhle spiegeln sich die leuchtenden Kristalle
  if (L.inside > 0.0) {
    vec2 hit = vW.xz + r.xz * ((6.3 - vW.y) / max(r.y, 0.05));
    float sz = abs(fract(-hit.y / 6.0) - 0.5) * 6.0;
    float k = smoothstep(1.1, 0.1, abs(abs(hit.x) - 2.55)) * smoothstep(2.0, 0.3, sz);
    col += uTube * ((0.07 + k * 2.4 * F) * uLamp.x * L.inside) * (vec3(0.3) + vTint);
  }
  col *= vAo;
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
    }),
  );
}

/** Schilder und Aushänge aus einem Bildbogen; abends leuchten sie. aMat: –, Glätte, –, Leuchten. */
export function signMaterial(map: { value: Texture | null }): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared({ uSign: map }),
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
varying vec3 vW, vP, vN, vTint;
varying vec2 vUv;
varying float vAo;
flat varying vec4 vMat;
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vN = mat3(m) * normalize(aNrm.xyz);
  vUv = aUv * 32.0;
  vTint = aTint.rgb * aTint.rgb * 1.6;
  vAo = aTint.a;
  vMat = aMat;
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
uniform sampler2D uSign;
varying vec3 vW, vP, vN, vTint;
varying vec2 vUv;
varying float vAo;
flat varying vec4 vMat;
void main() {
  vec4 t = texture2D(uSign, vUv);
  if (t.a < 0.5) discard;
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  vec3 alb = t.rgb * vTint;
  Light L = lightAt(vW, n);
  vec3 col = shade(alb, n, 0.5 * (1.0 - vMat.y), 0.0, vAo, vW, v, L);
  col += alb * vMat.w * glow(0.25 + 1.5 * uLamp.z + 1.2 * L.inside + 0.35 * uEcho.x + 0.4 * uEcho.y, 0.95);
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
    }),
  );
}

/**
 * Münzen und Goldteile: poliertes Metall unter gedachtem Studiolicht – so funkeln sie in jeder Umgebung gleich gut,
 * auch im Tunnel. aTint färbt das Metall.
 */
export function goldMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${PACKED_VERTEX}
varying vec3 vW, vP, vN, vTint;
void main() {
  mat4 m = objectMatrix();
  vec4 w = m * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vN = mat3(m) * normalize(aNrm.xyz);
  vTint = aTint.rgb;
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vW, vP, vN, vTint;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  vec3 r = reflect(-v, n);
  float td = tunnelDepth(vW);
  float open = daylight(td);
  float lum = mix(0.62, dot(uAmbSky + uAmbSun, vec3(0.5)) + dot(uSunCol, vec3(0.12)), open);
  lum = 0.55 + 0.45 * min(1.4, lum);
  // Studio: heller Himmel, warmer Boden, zwei Lichtleisten
  vec3 env = mix(vec3(0.42, 0.24, 0.10), vec3(1.05, 0.98, 0.86), smoothstep(-0.45, 0.7, r.y));
  env += vec3(2.6, 2.35, 1.9) * smoothstep(0.80, 0.98, dot(r, normalize(vec3(0.42, 0.62, 0.66))));
  env += vec3(1.2, 1.1, 0.95) * smoothstep(0.10, 0.0, abs(r.x * 0.85 + r.y * 0.4 + 0.25)) * smoothstep(-0.2, 0.3, r.z);
  vec3 gold = vec3(1.0, 0.66, 0.20) * vTint;
  float fr = pow(1.0 - max(0.0, dot(n, v)), 4.0);
  vec3 col = env * mix(gold, vec3(1.0, 0.9, 0.7), fr * 0.6) * lum;
  col += gold * 0.12;
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
    }),
  );
}
