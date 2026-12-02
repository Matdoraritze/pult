// Core helpers: math, easing, projection, homography, polygon clipping.
const W = 1080, H = 1920;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: (t) => t,
  io: (t) => t * t * (3 - 2 * t),
  io2: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  out5: (t) => 1 - Math.pow(1 - t, 5),
  in: (t) => t * t * t,
  back: (t, s = 1.6) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  expo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};
// keyframe interpolation: keys = [[t, value(s)...], ...]; values may be numbers or arrays/objects of numbers
function kf(keys, t, ease = E.io2) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1, e] = keys[i + 1];
    if (t <= t1) {
      const u = (e || ease)((t - t0) / (t1 - t0));
      return mix(v0, v1, u);
    }
  }
  return keys[keys.length - 1][1];
}
function mix(a, b, u) {
  if (typeof a === 'number') return a + (b - a) * u;
  if (Array.isArray(a)) return a.map((x, i) => mix(x, b[i], u));
  const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' && typeof b[k] === 'number' ? a[k] + (b[k] - a[k]) * u : (u < 0.5 ? a[k] : b[k]); return o;
}
// deterministic noise
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function noise1(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; }

// ---------------------------------------------------------------- camera
// cam = {x,y,z, yaw, pitch, roll, f}; yaw 0 looks along +z; screen x right, y down.
function camSpace(cam, p) {
  const dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy;
  const cp = Math.cos(cam.pitch || 0), sp = Math.sin(cam.pitch || 0);
  const y2 = dy * cp + z1 * sp, z2 = -dy * sp + z1 * cp;
  return [x1, y2, z2];
}
function toScreen(cam, c) {
  const r = cam.roll || 0;
  let x = cam.f * c[0] / c[2], y = -cam.f * c[1] / c[2];
  if (r) { const cr = Math.cos(r), sr = Math.sin(r); [x, y] = [x * cr - y * sr, x * sr + y * cr]; }
  return [W / 2 + x + (cam.sx || 0), H / 2 + y + (cam.sy || 0)];
}
function project(cam, p) { const c = camSpace(cam, p); return c[2] > 0.05 ? toScreen(cam, c).concat([c[2]]) : null; }
// Clip a world polygon against the near plane, return screen points or null.
function projPoly(cam, pts, near = 0.08) {
  const cs = pts.map((p) => camSpace(cam, p));
  const out = [];
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i], b = cs[(i + 1) % cs.length];
    const ain = a[2] >= near, bin = b[2] >= near;
    if (ain) out.push(a);
    if (ain !== bin) { const t = (near - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), near]); }
  }
  if (out.length < 3) return null;
  return out.map((c) => toScreen(cam, c));
}
const ptsStr = (pts) => pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');

// Homography: map element of size (w,h) onto screen quad [tl,tr,br,bl] -> CSS matrix3d
function quadMatrix(w, h, q) {
  const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3, f = y0;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, hh / h, 0, 0, 1, 0, c, f, 0, 1];
  return 'matrix3d(' + m.map((v) => +v.toFixed(9)).join(',') + ')';
}

// ---------------------------------------------------------------- DOM helpers
const svgNS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, parent) {
  const e = tag.startsWith('svg:') ? document.createElementNS(svgNS, tag.slice(4)) : document.createElement(tag);
  for (const k in attrs) { if (k === 'style') Object.assign(e.style, attrs[k]); else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); }
  if (parent) parent.appendChild(e);
  return e;
}
const show = (e, on) => { e.style.display = on ? '' : 'none'; };
