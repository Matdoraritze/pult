// The classroom: one 3D world, every shot is just a camera in it.
// Units: metres. Front wall (whiteboard) at z=0, back wall at z=10.4, x in [-4.6, 4.6], y up.
const ROOM = { x0: -4.6, x1: 4.6, z0: 0, z1: 10.4, h: 3.2 };
const DESK = { w: 1.3, d: 0.6, top: 0.74, cols: [-2.5, 0, 2.5], rows: [2.8, 4.5, 6.2, 7.9] };
const NECK_Y = 1.02, SEAT_OFF = 0.5;

const World = { objs: [], decals: [], students: {}, screens: [], t: 0 };

function seatPos(row, col, side) { return [DESK.cols[col] + side * 0.34, NECK_Y, DESK.rows[row] + SEAT_OFF]; }

// Seating plan: [row, col, side(-1 left/+1 right as seen from the front), charKey, variant]
const SEATING = [
  [0, 0, -1, 's1'], [0, 0, 1, 's2'], [0, 1, -1, 's3'], [0, 1, 1, 'jonas'], [0, 2, -1, 's4'], [0, 2, 1, 's5'],
  [1, 0, -1, 's6'], [1, 0, 1, 's7'], [1, 1, -1, 'mia'], [1, 1, 1, 'linus'], [1, 2, -1, 's8'], [1, 2, 1, 's9'],
  [2, 0, -1, 's10'], [2, 0, 1, 's3', { top: '#4cc9f0', topSh: '#2ea7cc', topHi: '#7dd8f5', hairStyle: 'bob', hair: '#6b3f22', hairHi: '#8d5a36' }],
  [2, 1, -1, 's5', { top: '#f15bb5', topSh: '#c93f92', topHi: '#f580c7', hairStyle: 'ponytail', hair: '#3a2418', hairHi: '#5a3a28', freckles: false }],
  [2, 1, 1, 'ben'], [2, 2, -1, 's2', { top: '#ffb703', topSh: '#d99600', topHi: '#ffc93c', topStyle: 'hoodie', strings: '#fff' }],
  [2, 2, 1, 's7', { top: '#023047', topSh: '#01202f', topHi: '#0b4a6b', hairStyle: 'curly', hair: '#6b4a2a', hairHi: '#8a6440' }],
  [3, 0, 1, 's4', { top: '#e63946', topSh: '#b82a35', topHi: '#ef5f6a', hairStyle: 'short', hair: '#1c1410' }],
  [3, 1, -1, 's9', { top: '#ff9f1c', topSh: '#d6820e', topHi: '#ffb54d', hairStyle: 'long', hair: '#c8a26a', hairHi: '#e0c08a' }],
  [3, 2, -1, 's6', { top: '#7209b7', topSh: '#56078a', topHi: '#8f3bd0', hairStyle: 'buzz' }],
];

// ---------------------------------------------------------------- generic world objects
function addObj(o) { World.objs.push(o); return o; }
function polyLayer(cls) {
  const s = el('svg:svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'layer ' + (cls || '') });
  s.style.position = 'absolute'; s.style.left = '0'; s.style.top = '0'; s.style.overflow = 'visible';
  return s;
}
// A flat HTML element mapped onto a world quad [tl,tr,br,bl] with a perspective (matrix3d) transform.
function makeDecal(node, w, h, quad, opts = {}) {
  const d = el('div', { class: 'decal' }); d.style.width = w + 'px'; d.style.height = h + 'px';
  if (typeof node === 'string') d.innerHTML = node; else d.appendChild(node);
  const o = { type: 'decal', el: d, w, h, quad, wall: !!opts.wall, bias: opts.bias || 0, back: opts.back || null, onUpdate: opts.onUpdate };
  if (o.wall) World.decals.push(o); else addObj(o);
  return o;
}
function updateDecal(o, cam) {
  const q = (typeof o.quad === 'function' ? o.quad() : o.quad);
  const pts = q.map((p) => project(cam, p));
  if (pts.some((p) => !p)) { o.el.style.display = 'none'; return null; }
  const area = (pts[1][0] - pts[0][0]) * (pts[3][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[3][0] - pts[0][0]);
  o.el.style.display = '';
  if (o.back) o.el.classList.toggle('isback', area < 0);
  o.el.style.transform = quadMatrix(o.w, o.h, pts);
  o.depth = pts.reduce((a, p) => a + p[2], 0) / 4 - o.bias;
  return o.depth;
}

// ---------------------------------------------------------------- room shell
function buildRoom(stage) {
  const s = polyLayer('room'); stage.appendChild(s); s.style.zIndex = 1;
  s.innerHTML = `<defs>
    <linearGradient id="gFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98d62"/><stop offset="1" stop-color="#9c6f47"/></linearGradient>
    <linearGradient id="gWallF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ece6d8"/><stop offset=".72" stop-color="#e3dccb"/><stop offset=".73" stop-color="#9fb3a2"/><stop offset="1" stop-color="#8ea493"/></linearGradient>
    <linearGradient id="gWallS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7e0cf"/><stop offset=".72" stop-color="#ddd5c2"/><stop offset=".73" stop-color="#98ad9c"/><stop offset="1" stop-color="#889e8d"/></linearGradient>
    <linearGradient id="gCeil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3efe6"/><stop offset="1" stop-color="#e6e0d3"/></linearGradient>
    <filter id="fSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter>
  </defs><g class="planes"></g><g class="planks"></g><g class="sun" filter="url(#fSoft)"></g><g class="lamps"></g>`;
  const planes = s.querySelector('.planes'), planks = s.querySelector('.planks'), sun = s.querySelector('.sun'), lamps = s.querySelector('.lamps');
  const { x0, x1, z0, z1, h } = ROOM;
  const P = [
    { pts: [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], fill: 'url(#gFloor)' },
    { pts: [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], fill: 'url(#gCeil)' },
    { pts: [[x0, h, z0], [x1, h, z0], [x1, 0, z0], [x0, 0, z0]], fill: 'url(#gWallF)', grad: true },
    { pts: [[x1, h, z1], [x0, h, z1], [x0, 0, z1], [x1, 0, z1]], fill: 'url(#gWallF)', grad: true },
    { pts: [[x0, h, z1], [x0, h, z0], [x0, 0, z0], [x0, 0, z1]], fill: 'url(#gWallS)', grad: true },
    { pts: [[x1, h, z0], [x1, h, z1], [x1, 0, z1], [x1, 0, z0]], fill: 'url(#gWallS)', grad: true },
  ].map((p) => Object.assign(p, { node: el('svg:polygon', { fill: p.fill }, planes) }));
  // wainscot lines + skirting drawn as thin quads
  const lines = [];
  for (let x = x0 + 0.16; x < x1; x += 0.16) lines.push([[x, 0.001, z0], [x, 0.001, z1]]);
  const plankNodes = lines.map(() => el('svg:line', { stroke: '#7d5638', 'stroke-width': 1.2, opacity: 0.35 }, planks));
  // sunlight patches on the floor and desks (light from the left windows, slanting backwards)
  const sunQuads = [];
  for (let k = 0; k < 3; k++) {
    const za = 1.6 + k * 3.0, zb = za + 2.0;
    sunQuads.push([[x0, 0.002, za + 0.4], [x0 + 2.6, 0.002, za + 1.6], [x0 + 2.6, 0.002, zb + 1.6], [x0, 0.002, zb + 0.4]]);
  }
  const sunNodes = sunQuads.map(() => el('svg:polygon', { fill: '#fff1d0', opacity: 0.32 }, sun));
  const lampQuads = [];
  for (const lx of [-2.4, 0, 2.4]) for (const lz of [2.2, 5.2, 8.2]) lampQuads.push([[lx - 0.3, h - 0.002, lz - 0.6], [lx + 0.3, h - 0.002, lz - 0.6], [lx + 0.3, h - 0.002, lz + 0.6], [lx - 0.3, h - 0.002, lz + 0.6]]);
  const lampNodes = lampQuads.map(() => el('svg:polygon', { fill: '#fffaf0', stroke: '#d8d2c4', 'stroke-width': 2 }, lamps));
  World.room = { update(cam) {
    for (const p of P) { const q = projPoly(cam, p.pts); if (!q) { p.node.setAttribute('points', ''); continue; } p.node.setAttribute('points', ptsStr(q)); }
    lines.forEach((l, i) => { const a = project(cam, l[0]), b = project(cam, l[1]); const n = plankNodes[i];
      if (!a || !b) { // clip
        const q = projPoly(cam, [l[0], l[1], [l[1][0] + 0.001, 0.001, l[1][2]]]); if (!q) { n.setAttribute('x1', 0); n.setAttribute('x2', 0); n.setAttribute('y1', 0); n.setAttribute('y2', 0); return; }
        n.setAttribute('x1', q[0][0]); n.setAttribute('y1', q[0][1]); n.setAttribute('x2', q[1][0]); n.setAttribute('y2', q[1][1]); return; }
      n.setAttribute('x1', a[0]); n.setAttribute('y1', a[1]); n.setAttribute('x2', b[0]); n.setAttribute('y2', b[1]); });
    sunQuads.forEach((q, i) => { const r = projPoly(cam, q); sunNodes[i].setAttribute('points', r ? ptsStr(r) : ''); });
    lampQuads.forEach((q, i) => { const r = projPoly(cam, q); lampNodes[i].setAttribute('points', r ? ptsStr(r) : ''); });
  } };
}

// ---------------------------------------------------------------- wall decals
function buildWallDecals() {
  const { x0, x1, z0, z1 } = ROOM, e = 0.004;
  // whiteboard on the front wall
  const board = `<div class="board"><div class="bframe"></div>
    <div class="btxt t1">Bio · Fotosynthese</div>
    <div class="btxt t2">AB 4 bearbeiten</div>
    <div class="btxt t3">Abgabe: <b>10:45</b> Uhr</div>
    <svg class="bdraw" viewBox="0 0 400 260"><g fill="none" stroke="#2a8a4a" stroke-width="7" stroke-linecap="round"><path d="M 60,200 C 120,120 160,90 200,40 C 240,90 280,120 340,200"/><path d="M 200,40 L 200,230"/><path d="M 200,120 C 170,90 140,80 120,82 M 200,140 C 230,110 260,100 284,104"/></g><g fill="none" stroke="#d1a21c" stroke-width="7" stroke-linecap="round"><circle cx="330" cy="40" r="22"/><path d="M 330,4 V 12 M 366,40 H 358 M 300,40 H 292"/></g></svg>
  </div>`;
  makeDecal(board, 1600, 560, [[2.3, 2.25, z0 + e], [-2.3, 2.25, z0 + e], [-2.3, 0.95, z0 + e], [2.3, 0.95, z0 + e]], { wall: true });
  // clock above the board, right
  const clock = el('div', { class: 'clock', html: `<svg viewBox="-110 -110 220 220"><circle r="104" fill="#fff" stroke="#2b2f3a" stroke-width="10"/>
    ${Array.from({ length: 12 }, (_, i) => `<rect x="-3" y="-92" width="6" height="${i % 3 ? 10 : 18}" fill="#2b2f3a" transform="rotate(${i * 30})"/>`).join('')}
    <rect class="hh" x="-5" y="-52" width="10" height="60" rx="5" fill="#2b2f3a"/><rect class="mh" x="-3.5" y="-80" width="7" height="90" rx="3.5" fill="#2b2f3a"/>
    <rect class="sh" x="-1.5" y="-84" width="3" height="100" fill="#e0412b"/><circle r="7" fill="#e0412b"/></svg>` });
  World.clock = makeDecal(clock, 300, 300, [[1.85, 2.95, z0 + e], [1.35, 2.95, z0 + e], [1.35, 2.45, z0 + e], [1.85, 2.45, z0 + e]], { wall: true });
  // windows on the left wall
  for (let k = 0; k < 3; k++) {
    const za = 1.4 + k * 3.0, zb = za + 2.2;
    makeDecal(`<div class="window"><div class="sky"></div><div class="trees"></div><div class="mull v"></div><div class="mull h"></div><div class="glow"></div></div>`, 700, 600,
      [[x0 + e, 2.75, za], [x0 + e, 2.75, zb], [x0 + e, 0.95, zb], [x0 + e, 0.95, za]], { wall: true });
  }
  // back wall: posters, map, class sign, shelf
  const poster = (cls, html, xl, xr, yt, yb) => makeDecal(`<div class="poster ${cls}">${html}</div>`, 400, Math.round(400 * (yt - yb) / (xr - xl)),
    [[xl, yt, z1 - e], [xr, yt, z1 - e], [xr, yb, z1 - e], [xl, yb, z1 - e]], { wall: true });
  poster('map', '<div class="cont c1"></div><div class="cont c2"></div><div class="cont c3"></div><div class="cont c4"></div><div class="cont c5"></div>', -3.4, -1.4, 2.45, 1.25);
  poster('cell', '<div class="ptitle">Die Zelle</div><div class="cellb"><div class="nuc"></div><div class="mito m1"></div><div class="mito m2"></div><div class="chl"></div></div>', -0.9, 0.1, 2.5, 1.2);
  poster('sign', '<div class="ptitle big">Klasse 9b</div><div class="stars">★ ★ ★</div>', 0.6, 2.0, 2.65, 2.05);
  poster('rules', '<div class="ptitle">Unsere Regeln</div><div class="rl"></div><div class="rl"></div><div class="rl"></div><div class="rl s"></div>', 2.4, 3.6, 2.4, 1.2);
  poster('shelf', '<div class="books">' + Array.from({ length: 22 }, (_, i) => `<i style="height:${60 + (i * 37) % 35}%;background:${['#c0392b', '#2b4acb', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400'][i % 7]}"></i>`).join('') + '</div>', 0.4, 3.2, 1.05, 0.55);
  // right wall: door + pinboard
  makeDecal('<div class="door"><div class="knob"></div><div class="dwin"></div></div>', 300, 600, [[x1 - e, 2.1, 1.0], [x1 - e, 2.1, 2.05], [x1 - e, 0.0, 2.05], [x1 - e, 0.0, 1.0]], { wall: true });
  makeDecal('<div class="pin">' + Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + (i % 3) * 31}%;top:${8 + Math.floor(i / 3) * 30}%;background:${['#fff6a8', '#cde8ff', '#ffd6e0', '#fff', '#d8f5d0'][i % 5]};transform:rotate(${(i * 13) % 11 - 5}deg)"></i>`).join('') + '</div>', 600, 400,
    [[x1 - e, 2.3, 4.0], [x1 - e, 2.3, 6.4], [x1 - e, 1.2, 6.4], [x1 - e, 1.2, 4.0]], { wall: true });
}
function setClock(hh, mm, ss) {
  const s = World.clock.el;
  s.querySelector('.hh').setAttribute('transform', `rotate(${(hh % 12) * 30 + mm * 0.5})`);
  s.querySelector('.mh').setAttribute('transform', `rotate(${mm * 6 + ss * 0.1})`);
  s.querySelector('.sh').setAttribute('transform', `rotate(${ss * 6})`);
}

// ---------------------------------------------------------------- desks + chairs (3D boxes as polygons)
function boxFaces(x0, x1, y0, y1, z0, z1) {
  return [
    { pts: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], k: 'top' },
    { pts: [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], k: 'front' },
    { pts: [[x1, y1, z1], [x0, y1, z1], [x0, y0, z1], [x1, y0, z1]], k: 'back' },
    { pts: [[x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [x0, y0, z1]], k: 'side' },
    { pts: [[x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [x1, y0, z0]], k: 'side' },
  ];
}
function buildDesk(stage, cx, cz) {
  const s = polyLayer('desk'); stage.appendChild(s);
  const hw = DESK.w / 2, hd = DESK.d / 2, t = DESK.top;
  const faces = [];
  const col = { top: '#e9d3ab', front: '#c9a878', back: '#c4a372', side: '#bf9e6e', panel: '#a8b3bf', panelB: '#8e99a6', leg: '#59616d' };
  boxFaces(cx - hw, cx + hw, t - 0.035, t, cz - hd, cz + hd).forEach((f) => faces.push({ ...f, fill: col[f.k] }));
  // modesty panel on the board side
  boxFaces(cx - hw + 0.04, cx + hw - 0.04, 0.36, t - 0.035, cz - hd + 0.02, cz - hd + 0.04).forEach((f) => faces.push({ ...f, fill: f.k === 'front' ? col.panel : col.panelB }));
  for (const lx of [cx - hw + 0.05, cx + hw - 0.07]) for (const lz of [cz - hd + 0.05, cz + hd - 0.07])
    boxFaces(lx, lx + 0.025, 0, t - 0.035, lz, lz + 0.025).forEach((f) => faces.push({ ...f, fill: col.leg }));
  faces.forEach((f) => (f.node = el('svg:polygon', { fill: f.fill, stroke: 'rgba(0,0,0,.08)', 'stroke-width': 1 }, s)));
  // wood grain highlight on the top
  const hl = el('svg:polygon', { fill: '#fff6e0', opacity: 0.35 }, s);
  const hlq = [[cx - hw + 0.05, t + 0.001, cz - hd + 0.04], [cx + hw - 0.3, t + 0.001, cz - hd + 0.04], [cx + hw - 0.5, t + 0.001, cz + hd - 0.05], [cx - hw + 0.05, t + 0.001, cz + hd - 0.05]];
  const o = addObj({ type: 'poly', el: s, center: [cx, t, cz], update(cam) {
    const vis = [];
    for (const f of faces) {
      const q = projPoly(cam, f.pts);
      if (!q) { f.node.setAttribute('points', ''); continue; }
      const ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
      if (ar < 0 && f.k !== 'top') { f.node.setAttribute('points', ''); continue; } // back-face culling
      f.node.setAttribute('points', ptsStr(q));
      const c = f.pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
      vis.push([camSpace(cam, c)[2], f.node]);
    }
    vis.sort((a, b) => b[0] - a[0]).forEach(([, n]) => s.appendChild(n));
    const qq = projPoly(cam, hlq); hl.setAttribute('points', qq ? ptsStr(qq) : ''); s.appendChild(hl);
    // keep the top face drawn first if seen from above (it is a horizontal plane at the top: always below items on it)
    return camSpace(cam, [cx, t, cz])[2];
  } });
  return o;
}
function buildChair(stage, x, z) {
  const s = polyLayer('chair'); stage.appendChild(s);
  const faces = [];
  boxFaces(x - 0.21, x + 0.21, 0.43, 0.46, z - 0.2, z + 0.2).forEach((f) => faces.push({ ...f, fill: f.k === 'top' ? '#3f6fb5' : '#335c97' }));
  boxFaces(x - 0.2, x + 0.2, 0.6, 0.88, z + 0.2, z + 0.23).forEach((f) => faces.push({ ...f, fill: '#3a67aa' }));
  for (const lx of [x - 0.19, x + 0.17]) for (const lz of [z - 0.18, z + 0.18]) boxFaces(lx, lx + 0.02, 0, 0.43, lz, lz + 0.02).forEach((f) => faces.push({ ...f, fill: '#4b525d' }));
  for (const lx of [x - 0.19, x + 0.17]) boxFaces(lx, lx + 0.02, 0.46, 0.6, z + 0.2, z + 0.22).forEach((f) => faces.push({ ...f, fill: '#4b525d' }));
  faces.forEach((f) => (f.node = el('svg:polygon', { fill: f.fill }, s)));
  return addObj({ type: 'poly', el: s, center: [x, 0.6, z + 0.2], update(cam) {
    const vis = [];
    for (const f of faces) {
      const q = projPoly(cam, f.pts); if (!q) { f.node.setAttribute('points', ''); continue; }
      const ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
      if (ar < 0) { f.node.setAttribute('points', ''); continue; }
      f.node.setAttribute('points', ptsStr(q));
      const c = f.pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
      vis.push([camSpace(cam, c)[2], f.node]);
    }
    vis.sort((a, b) => b[0] - a[0]).forEach(([, n]) => s.appendChild(n));
    return camSpace(cam, [x, 0.6, z + 0.2])[2];
  } });
}

// ---------------------------------------------------------------- iPads on desks (screen decal + back side)
function buildDeskIpad(seat, key) {
  const [sx, , sz] = seat; const zb = sz - SEAT_OFF - 0.12; // bottom edge
  const w = 0.19, h = 0.26, ang = 1.18; // ~68 degrees from the desk
  const quad = () => {
    const y0 = DESK.top + 0.012, zt = zb - h * Math.cos(ang), y1 = y0 + h * Math.sin(ang);
    return [[sx + w / 2, y1, zt], [sx - w / 2, y1, zt], [sx - w / 2, y0, zb], [sx + w / 2, y0, zb]];
  };
  const node = el('div', { class: 'ipad', html: `<div class="scr"><img class="a" src="assets/pdfview.png"><img class="b" src="assets/write.png"><div class="flash"></div></div><div class="bk"></div>` });
  const o = makeDecal(node, 410, 560, quad, { back: true, bias: 0.06 });
  o.key = key; o.imgB = node.querySelector('img.b'); o.flash = node.querySelector('.flash'); o.mix = 0;
  World.screens.push(o);
  return o;
}

// ---------------------------------------------------------------- students
function buildStudent(stage, row, col, side, key, variant) {
  if (variant) { CHARS[key + '_v' + row + col] = Object.assign({}, CHARS[key], variant); key = key + '_v' + row + col; }
  const R = makeChar(key); stage.appendChild(R.el);
  const pos = seatPos(row, col, side);
  const st = { R, key, pos, facing: -1, pose: {}, extraZ: 0 };
  World.students[key] = st;
  const o = addObj({ type: 'char', el: R.el, st, update(cam) {
    const p = [pos[0] + (st.dx || 0), pos[1] + (st.dy || 0), pos[2] + (st.dz || 0)];
    const c = camSpace(cam, p);
    if (c[2] < 0.25) { R.el.style.display = 'none'; return null; }
    R.el.style.display = '';
    const sc = toScreen(cam, c); const s = cam.f / c[2] * 0.001;
    const camBehind = cam.z > p[2]; // camera on the back side of the room relative to student
    const seesFront = st.facing < 0 ? !camBehind : camBehind;
    const pose = Object.assign({ breathe: World.t * 1.7 + pos[0] * 3 + pos[2] }, st.pose, { view: seesFront ? 'front' : 'back' });
    R.set(pose);
    const rot = (cam.roll || 0) * 180 / Math.PI;
    R.el.style.transform = `translate(${sc[0]}px,${sc[1]}px) rotate(${rot}deg) scale(${s}) translate(${-CHAR_VB.x * -1 - 0}px,0)`;
    R.el.style.transform = `translate(${sc[0] + CHAR_VB.x * s}px,${sc[1] + CHAR_VB.y * s}px) scale(${s})`;
    return c[2] - 0.0;
  } });
  st.chair = buildChair(stage, pos[0], pos[2] - 0.05);
  st.ipad = buildDeskIpad(pos, key);
  return st;
}

// ---------------------------------------------------------------- build all
function buildWorld(stage) {
  buildRoom(stage);
  buildWallDecals();
  World.decals.forEach((d) => stage.appendChild(d.el));
  for (const r of [0, 1, 2, 3]) for (const c of [0, 1, 2]) buildDesk(stage, DESK.cols[c], DESK.rows[r]);
  for (const [r, c, sd, k, v] of SEATING) buildStudent(stage, r, c, sd, k, v);
  World.objs.filter((o) => o.type === 'decal').forEach((d) => stage.appendChild(d.el));
}

// Render the world for camera `cam`; dof = {focus, k} -> blur by distance from focus plane.
function renderWorld(cam, t, dof) {
  World.t = t;
  World.room.update(cam);
  for (const d of World.decals) { updateDecal(d, cam); d.el.style.zIndex = 2; }
  const items = [];
  for (const o of World.objs) {
    let dep = null;
    if (o.hidden || (o.st && o.st.hidden)) { o.el.style.display = 'none'; continue; } else if (o.type !== 'char' && o.type !== 'decal') o.el.style.display = '';
    if (o.type === 'decal') dep = updateDecal(o, cam);
    else dep = o.update(cam);
    if (dep == null) continue;
    items.push([dep, o]);
  }
  items.sort((a, b) => b[0] - a[0]);
  items.forEach(([dep, o], i) => {
    o.el.style.zIndex = 10 + i;
    if (dof) {
      const coc = dof.k * Math.abs(dep - dof.focus) / Math.max(dep, 0.3);
      const b = Math.min(dof.max || 16, coc);
      o.el.style.filter = b > 0.4 ? `blur(${b.toFixed(1)}px)` : '';
    } else o.el.style.filter = '';
  });
  // walls blur as one layer
  const roomBlur = dof ? Math.min(dof.max || 16, dof.k * Math.abs(dof.far || 7 - dof.focus) / (dof.far || 7)) : 0;
  const rb = roomBlur > 0.4 ? `blur(${roomBlur.toFixed(1)}px)` : '';
  document.querySelector('.layer.room').style.filter = rb;
  World.decals.forEach((d) => (d.el.style.filter = rb));
}
