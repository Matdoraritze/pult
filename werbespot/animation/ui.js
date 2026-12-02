// 2D compositing layer: Linus' iPad (real website captures), floating cards, overlays.
const UI = {};
const SCR_W = 820, SCR_H = 1180;

function buildUI(root) {
  root.innerHTML = `
  <div class="uibg"></div>
  <div class="dev3d"><div class="device">
    <div class="screen">
      <div class="layer-full"><img class="full a"><img class="full b"></div>
      <div class="safari"><div class="sbar"><div class="sdots"><i></i><i></i><i></i></div><div class="url"><svg viewBox="0 0 24 24" class="lock"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#6b7280" stroke-width="2.4"/><rect x="5" y="11" width="14" height="10" rx="2.5" fill="#6b7280"/></svg><span class="utext"></span><i class="caret"></i></div><div class="sprog"><i></i></div></div><div class="sblank"></div></div>
      <div class="hires"><img></div>
      <div class="padclip"><img></div>
      <div class="tap"></div><div class="tap t2"></div>
      <div class="glare"></div>
    </div>
    <svg class="hands" viewBox="0 0 880 1240" overflow="visible">
      <g class="hl"><path d="M -160,1560 C -90,1380 -30,1260 30,1150" stroke="#1f3596" stroke-width="176" fill="none" stroke-linecap="round"/><path d="M -160,1560 C -90,1380 -30,1260 30,1150" stroke="#2b4acb" stroke-width="162" fill="none" stroke-linecap="round"/>
        <path d="M -150,1590 C -80,1410 -20,1290 40,1180" stroke="#fff" stroke-opacity=".08" stroke-width="40" fill="none" stroke-linecap="round"/>
        <ellipse cx="40" cy="1105" rx="62" ry="80" fill="#f2c6a2"/><path d="M 30,1110 C 50,1080 80,1050 104,1028" stroke="#e8b48f" stroke-width="50" fill="none" stroke-linecap="round"/><path d="M 30,1110 C 50,1080 80,1050 104,1028" stroke="#f2c6a2" stroke-width="44" fill="none" stroke-linecap="round"/>
        <ellipse cx="106" cy="1026" rx="16" ry="12" fill="#f7d9c2" transform="rotate(-40 106 1026)"/></g>
      <g class="hr"><path d="M 1040,1560 C 970,1380 910,1260 850,1150" stroke="#1f3596" stroke-width="176" fill="none" stroke-linecap="round"/><path d="M 1040,1560 C 970,1380 910,1260 850,1150" stroke="#2b4acb" stroke-width="162" fill="none" stroke-linecap="round"/>
        <ellipse cx="840" cy="1105" rx="62" ry="80" fill="#f2c6a2"/><path d="M 850,1110 C 830,1080 800,1050 776,1028" stroke="#e8b48f" stroke-width="50" fill="none" stroke-linecap="round"/><path d="M 850,1110 C 830,1080 800,1050 776,1028" stroke="#f2c6a2" stroke-width="44" fill="none" stroke-linecap="round"/>
        <ellipse cx="774" cy="1026" rx="16" ry="12" fill="#f7d9c2" transform="rotate(40 774 1026)"/></g>
    </svg>
  </div></div>
  <div class="cards"></div>`;
  UI.root = root;
  UI.dev3d = root.querySelector('.dev3d'); UI.device = root.querySelector('.device'); UI.screen = root.querySelector('.screen');
  UI.fullA = root.querySelector('img.full.a'); UI.fullB = root.querySelector('img.full.b');
  UI.safari = root.querySelector('.safari'); UI.utext = root.querySelector('.utext'); UI.caret = root.querySelector('.caret'); UI.sprog = root.querySelector('.sprog i'); UI.sblank = root.querySelector('.sblank');
  UI.hires = root.querySelector('.hires'); UI.hiresImg = root.querySelector('.hires img');
  UI.padclip = root.querySelector('.padclip'); UI.padImg = root.querySelector('.padclip img');
  UI.taps = [...root.querySelectorAll('.tap')]; UI.hands = root.querySelector('.hands'); UI.glare = root.querySelector('.glare');
  UI.cards = root.querySelector('.cards'); UI.bg = root.querySelector('.uibg');
  UI.cardEls = {};
}
// image loading with decode (renderFrame awaits UI.pending)
UI.pending = [];
function setSrc(img, src) {
  if (!src) { img.style.display = 'none'; return; }
  img.style.display = '';
  if (img.dataset.src === src) return;
  img.dataset.src = src; img.src = src;
  UI.pending.push(img.decode().catch(() => {}));
}
// camera on the device: focus point (sx,sy) in screen px, zoom z (1 = screen 980px wide), offset of frame centre, 3D tilt
function deviceCam({ sx = SCR_W / 2, sy = SCR_H / 2, z = 1, cx = 540, cy = 1000, rx = 0, ry = 0, rz = 0, op = 1 }) {
  const s = 980 / SCR_W * z;
  // device has 30px bezel: screen origin at (30,30) inside device
  const tx = cx - (30 + sx) * s, ty = cy - (30 + sy) * s;
  UI.device.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
  UI.dev3d.style.transform = `perspective(2600px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`;
  UI.dev3d.style.transformOrigin = `${cx}px ${cy}px`;
  UI.dev3d.style.opacity = op;
}
function card(name, src, o) { // floating card in frame coords
  let c = UI.cardEls[name];
  if (!c) { c = el('div', { class: 'card ' + (o.cls || '') }); c.appendChild(el('img')); UI.cards.appendChild(c); UI.cardEls[name] = c; }
  c.style.display = o.op > 0.001 ? '' : 'none';
  if (o.op <= 0.001) return c;
  setSrc(c.firstChild, src);
  c.style.width = o.w + 'px';
  c.style.opacity = o.op;
  c.style.transform = `translate(${o.x}px,${o.y}px) translate(-50%,-50%) perspective(2000px) rotateX(${o.rx || 0}deg) rotateY(${o.ry || 0}deg) rotate(${o.r || 0}deg) scale(${o.s || 1})`;
  if (o.clipT != null) c.style.clipPath = `inset(0 0 ${(1 - o.clipT) * 100}% 0 round 18px)`; else c.style.clipPath = '';
  return c;
}
function hideCards(except = []) { for (const k in UI.cardEls) if (!except.includes(k)) UI.cardEls[k].style.display = 'none'; }
function tapAt(i, x, y, t) { // t in [0,1] lifetime
  const e = UI.taps[i]; if (t < 0 || t > 1) { e.style.display = 'none'; return; }
  e.style.display = 'block'; e.style.left = x + 'px'; e.style.top = y + 'px';
  e.style.transform = `translate(-50%,-50%) scale(${0.4 + 1.1 * E.out(t)})`; e.style.opacity = (1 - t) * 0.85;
}

// ---------------------------------------------------------------- overlays
const OV = {};
function buildOverlays(root) {
  root.innerHTML = `
    <div class="timer"><svg viewBox="0 0 40 40"><circle cx="20" cy="22" r="14" fill="none" stroke="currentColor" stroke-width="4"/><path d="M20 22 L20 13 M15 5 H25" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg><span class="tlabel">Abgabe in</span><span class="tval">2:00</span></div>
    <div class="bigtimer"><span>2:00</span><small>bis zur Abgabe</small></div>
    <div class="chip"><b class="cn"></b><span class="ct"></span></div>
    <div class="kin"><svg viewBox="0 0 64 64" class="ico"><rect width="64" height="64" rx="15" fill="#2b4acb"/><path class="sq" d="M12 45c8-2 12-14 18-22s12-12 16-8-4 12-10 16-12 8-6 10 12-6 18-6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg><span class="kt">deinehandschrift<b>.com</b></span></div>
    <div class="cap"></div>
    <div class="endcard"><div class="lines"></div>
      <svg viewBox="0 0 64 64" class="eico"><rect class="er" width="64" height="64" rx="15" fill="#2b4acb"/><path class="esq" d="M12 45c8-2 12-14 18-22s12-12 16-8-4 12-10 16-12 8-6 10 12-6 18-6" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>
      <div class="eurl"><span class="u1">deine</span><span class="u2">handschrift</span><span class="u3">.com</span></div>
      <svg class="eunder" viewBox="0 0 900 60"><path d="M 20,38 C 180,18 360,52 520,30 C 640,14 760,40 880,22" fill="none" stroke="#2b4acb" stroke-width="10" stroke-linecap="round" pathLength="1"/></svg>
      <div class="eslogan"><span class="s1">Deine Aufgaben.</span><span class="s2">Deine Handschrift.</span><span class="s3">Einfacher.</span></div>
    </div>
    <div class="flash"></div>`;
  for (const k of ['timer', 'tval', 'tlabel', 'bigtimer', 'chip', 'cn', 'ct', 'kin', 'cap', 'endcard', 'flash']) OV[k] = root.querySelector('.' + k);
  OV.big = root.querySelector('.bigtimer span');
  OV.kinSq = root.querySelector('.kin .sq'); OV.kt = root.querySelector('.kin .kt');
  for (const k of ['er', 'esq', 'eurl', 'eunder', 'eslogan', 'lines', 'u1', 'u2', 'u3', 's1', 's2', 's3', 'eico']) OV[k] = root.querySelector('.endcard .' + k);
  OV.eunderP = OV.eunder.querySelector('path');
}
const fmtT = (s) => { s = Math.max(0, Math.ceil(s - 1e-6)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

// captions: CAPS = [{t0,t1,who,words:[[w,t0,t1]...]}]
function renderCaption(t) {
  const c = (window.CAPS || []).find((c) => t >= c.t0 && t < c.t1 + 0.12);
  if (!c) { OV.cap.style.display = 'none'; return; }
  OV.cap.style.display = 'block';
  const key = c.t0 + c.words.map((w) => w[0]).join(' ');
  if (OV.cap.dataset.key !== key) {
    OV.cap.dataset.key = key;
    OV.cap.innerHTML = c.words.map((w) => `<span>${w[0]}</span>`).join(' ');
    OV.cap.className = 'cap who-' + c.who;
  }
  const sp = OV.cap.children;
  c.words.forEach((w, i) => { sp[i].classList.toggle('on', t >= w[1] - 0.02); sp[i].classList.toggle('cur', t >= w[1] - 0.02 && t < w[2] + 0.05); });
  const a = prog(t, c.t0 - 0.02, c.t0 + 0.14), b = 1 - prog(t, c.t1, c.t1 + 0.12);
  OV.cap.style.opacity = Math.min(a, b);
  OV.cap.style.transform = `translate(-50%,0) scale(${0.92 + 0.08 * E.back(a)})`;
}
