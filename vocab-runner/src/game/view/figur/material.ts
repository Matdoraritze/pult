// Haut, Stoff, Haare, Metall und Augen der Figuren – im selben Licht wie die ganze Welt.
import { Color, ShaderMaterial, Vector4, type Texture } from 'three';
import { BEND_GLSL, FOG_GLSL, LIGHT_GLSL, register, shared } from '../shading';

export interface FigureUniforms {
  uMapC: { value: Texture | null };
  uMapN: { value: Texture | null };
  uMapP: { value: Texture | null };
  /** Iris, Pupille (Winkel), Lidschluss 0–1, – */
  uEye: { value: Vector4 };
  /** Blickrichtung in rad (x nach rechts der Figur, y nach oben) */
  uGaze: { value: Vector4 };
  uIris: { value: Color };
  uLid: { value: Color };
  /** Aufhelllicht von vorn (Menü) */
  uFill: { value: Color };
  /** Leuchtender Saum: Farbe und Stärke (Power-ups) */
  uGlow: { value: Vector4 };
  /** Anteil ausgelassener Bildpunkte (Schutzflimmern nach einem Sturz) */
  uGhost: { value: number };
}

export function figureUniforms(): FigureUniforms {
  return {
    uMapC: { value: null },
    uMapN: { value: null },
    uMapP: { value: null },
    uEye: { value: new Vector4(0.55, 0.26, 0, 0) },
    uGaze: { value: new Vector4() },
    uIris: { value: new Color(0.2, 0.1, 0.05) },
    uLid: { value: new Color(0.7, 0.45, 0.3) },
    uFill: { value: new Color(0, 0, 0) },
    uGlow: { value: new Vector4(1, 0.8, 0.3, 0) },
    uGhost: { value: 0 },
  };
}

export function figureMaterial(u: FigureUniforms): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(u as unknown as Record<string, { value: unknown }>),
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
#include <skinning_pars_vertex>
varying vec3 vW, vP, vN;
varying mat3 vS;
varying vec2 vUv;
void main() {
  // Die Knochen stehen schon in Weltlage
  mat4 m = getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w;
  vec4 w = m * (bindMatrix * vec4(position.xyz, 1.0));
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vS = mat3(m);
  vN = vS * normal.xyz;
  vUv = uv * 4.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
uniform sampler2D uMapC, uMapN, uMapP;
uniform vec4 uEye, uGaze, uGlow;
uniform vec3 uIris, uLid, uFill;
uniform float uGhost;
varying vec3 vW, vP, vN;
varying mat3 vS;
varying vec2 vUv;
void main() {
  if (uGhost > 0.0) {
    vec2 c = floor(mod(gl_FragCoord.xy, 4.0));
    float b = mod(c.x * 2.0 + c.y * 3.0 + floor(c.y * 0.5) * 2.0, 4.0);
    if ((b + 0.5) * 0.25 < uGhost) discard;
  }
  vec3 ng = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  vec3 alb = texture2D(uMapC, vUv).rgb * 0.64;
  vec3 n = normalize(vS * (texture2D(uMapN, vUv).xyz * 2.0 - 1.0));
  vec3 q = texture2D(uMapP, vUv).rgb;
  float gloss = min(q.r / 0.8, 1.0);
  float emit = max(0.0, q.r - 0.8) * 5.0;
  float metal = smoothstep(0.62, 0.95, q.g);
  float skin = smoothstep(0.30, 0.05, q.g);
  float cloth = (1.0 - skin) * (1.0 - metal);
  float ao = q.b;
  float rough = clamp(1.0 - gloss, 0.08, 1.0);
  if (vUv.x > 1.5) {
    // Auge: Augapfel, Iris mit Fasern, Pupille, zwei Lichtpunkte, Lid
    n = ng;
    vec2 e = (fract(vUv) - 0.5) * 4.0;
    vec2 g = e - uGaze.xy;
    float r = length(g);
    float a = atan(g.y, g.x);
    float px = max(fwidth(r), 0.004);
    float inIris = 1.0 - smoothstep(uEye.x - px, uEye.x + px, r);
    float inPupil = 1.0 - smoothstep(uEye.y - px, uEye.y + px * 1.5, r);
    float k = r / uEye.x;
    float fibre = 0.82 + 0.18 * sin(a * 23.0 + sin(a * 7.0) * 2.0);
    vec3 iris = uIris * mix(2.6, 0.9, smoothstep(0.35, 0.95, k)) * mix(1.0, fibre, 0.7);
    iris *= 1.0 + 0.9 * smoothstep(0.1, -0.6, g.y / uEye.x);   // unten heller
    iris *= 1.0 - 0.75 * smoothstep(0.80, 1.0, k);              // dunkler Rand
    alb = mix(vec3(0.62, 0.63, 0.65) * (1.0 - 0.25 * smoothstep(0.6, 1.1, length(e))), iris, inIris);
    alb = mix(alb, vec3(0.012), inPupil);
    skin = metal = cloth = 0.0;
    rough = 0.12;
    ao = 1.0 - 0.55 * smoothstep(0.18, 0.75, e.y);             // Schatten des Oberlids
    vec2 h = g - vec2(-0.17, 0.20) * (uEye.x / 0.55);
    emit = 0.0;
    float spark = (1.0 - smoothstep(0.085, 0.115, length(h))) + 0.6 * (1.0 - smoothstep(0.035, 0.06, length(g - vec2(0.17, -0.17) * (uEye.x / 0.55))));
    float lid = mix(0.95, -0.42, uEye.z) - e.x * e.x * mix(0.10, -0.30, uEye.z);
    float low = mix(-1.1, -0.52, uEye.z) + e.x * e.x * 0.25;
    float shut = max(smoothstep(lid - 0.02, lid + 0.02, e.y), smoothstep(low + 0.02, low - 0.02, e.y));
    alb = mix(alb + spark * 0.9 * step(0.5, inIris + inPupil), uLid * 0.64 * (1.0 - 0.5 * smoothstep(0.10, 0.0, abs(e.y - lid))), shut);
    rough = mix(rough, 0.65, shut);
    ao = mix(ao, 0.9, shut);
    skin = shut;
  }
  Light L = lightAt(vW + ng * 0.05, ng);
  vec3 col = shade(alb, n, rough, metal, ao, vW, v, L);
  float ndl = dot(n, uSunDir);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float rim = 1.0 - ndv;
  rim *= rim * rim;
  // Haut: Licht läuft weich und rötlich um die Kante
  col += alb * vec3(1.0, 0.34, 0.20) * uSunCol * ((smoothstep(-0.5, 1.0, ndl) - max(ndl, 0.0)) * 0.42 * mix(L.sun, 1.0, 0.15) * L.open * skin * ao);
  // Stoff: feiner Flaum am Rand
  col += (alb * 0.7 + 0.03) * ambientAt(n) * (rim * 1.1 * cloth * L.open * ao);
  // Gegenlicht
  col += uSunCol * (alb * 0.6 + 0.12) * (rim * 0.30 * smoothstep(-0.2, 0.7, dot(uSunDir, -v)) * L.sun * ao);
  // Aufhelllicht von vorn
  col += alb * uFill * ((0.25 + 0.75 * max(0.0, dot(n, normalize(v + vec3(0.35, 0.45, 0.0))))) * ao);
  col += uGlow.rgb * (uGlow.w * (rim * 2.2 + 0.05));
  col += alb * (emit * 5.0);
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
    }),
  );
}
