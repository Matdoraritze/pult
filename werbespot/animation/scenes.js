// Shot list + per-frame direction. Everything is a pure function of time t (seconds).
const FPS = 30;
const LOOK = (c, tx, ty, tz) => { const dx = tx - c.x, dy = ty - c.y, dz = tz - c.z; c.yaw = Math.atan2(dx, dz); c.pitch = Math.atan2(c.y - ty, Math.hypot(dx, dz)); return c; };
const camAt = (p, tgt, f, extra = {}) => Object.assign(LOOK({ x: p[0], y: p[1], z: p[2], f }, tgt[0], tgt[1], tgt[2]), extra);
const HEAD = (key) => { const s = World.students[key]; return [s.pos[0], s.pos[1] + 0.15, s.pos[2]]; };
const lip = (key, t) => { const L = window.LS && LS[key]; if (!L) return null; const i = Math.round(t * FPS); return { a: L.a[i] || 0, r: L.r[i] || 0 }; };
const blinkAt = (t, seed) => { const per = 3.1 + (seed % 7) * 0.37, ph = (t + seed * 0.71) % per; return ph < 0.13 ? Math.sin(ph / 0.13 * Math.PI) : 0; };
const shake = (t, amp, sp = 9) => [noise1(t * sp) * amp, noise1(t * sp + 40) * amp];

let SHOTS = [];
function buildShots() {
  const t = T;
  const S = (name, t0, t1, fn) => SHOTS.push({ name, t0, t1, fn });
  t.bell = t.bell_audio;
  t.endIn = t.endIn || t.bell + 3.0;
  t.F0 = t.L2 - 0.45;
  S('A', 0, 0.1, shotA);
  S('B', 0.1, t.J1_w1e + 0.1, shotB);
  S('C', t.J1_w1e + 0.1, t.J1_e + 0.3, shotC);
  S('D', t.J1_e + 0.3, t.L1b_e + 0.62, shotD);
  S('E', t.L1b_e + 0.62, t.F0, shotE);
  S('F', t.F0, t.L3_e + 0.1, shotF);
  S('Jins', t.L3_e + 0.1, t.L4 - 0.02, shotJins);
  S('F2', t.L4 - 0.02, t.L6_e + 0.55, shotF);
  S('G', t.L6_e + 0.55, t.L7_e + 0.45, shotG);
  S('H', t.L7_e + 0.45, t.B1_e + 1.0, shotH);
  S('I', t.B1_e + 1.0, t.J2 - 0.3, shotI);
  S('J', t.J2 - 0.3, t.bell - 0.05, shotJ);
  S('K', t.bell - 0.05, t.END, shotK);
}

// --------------------------------------------------------------- common state
function baseClass(t, mode) { // background classmates: working, small idle motion
  for (const [k, s] of Object.entries(World.students)) {
    const sd = s.pos[0] * 7 + s.pos[2] * 3;
    s.facing = -1; s.dx = s.dy = s.dz = 0;
    s.pose = { lookY: 0.75 + 0.2 * noise1(t * 0.3 + sd), lookX: 0.3 * noise1(t * 0.2 + sd), nod: 7, tilt: 3 * noise1(t * 0.25 + sd), blink: blinkAt(t, Math.abs(sd) | 0), arms: 'desk', smile: 0.1 };
    if (s.chair) s.chair.hidden = false;
    if (s.ipad) { s.ipad.hidden = false; setScreen(s, mode === 'site' ? 1 : 0, 0); }
  }
}
function setScreen(s, mix, flash) {
  const ip = s.ipad; if (!ip) return;
  const src = SITE_FOR[s.key] || 'assets/write.png';
  if (ip.imgB.dataset.src !== src) { ip.imgB.dataset.src = src; ip.imgB.src = src; }
  ip.imgB.style.opacity = mix; ip.flash.style.opacity = flash || 0;
}
const SITE_FOR = {};
function assignSites() {
  const pages = ['assets/worksheet.png', 'assets/write.png', 'assets/mindmap.png', 'assets/worksheet.png', 'assets/timeline.png', 'assets/table.png', 'assets/font.png'];
  Object.keys(World.students).forEach((k, i) => (SITE_FOR[k] = pages[i % pages.length]));
  SITE_FOR.linus = 'assets/worksheet.png'; SITE_FOR.jonas = 'assets/worksheet.png'; SITE_FOR.ben = 'assets/write.png';
}
const views = () => ({ world: document.getElementById('world'), ui: document.getElementById('ui'), ov: document.getElementById('ov') });
function useWorld(on) { views().world.style.display = on ? '' : 'none'; }
function useUI(on) { views().ui.style.display = on ? '' : 'none'; }
function timerPill(t, on, val, ok) {
  OV.timer.style.display = on ? 'flex' : 'none'; if (!on) return;
  OV.tval.textContent = typeof val === 'string' ? val : fmtT(val);
  OV.timer.classList.toggle('ok', !!ok);
  OV.tlabel.textContent = ok ? 'Abgegeben' : 'Abgabe in';
}
// real-time countdown starting at "zwei Minuten"; accelerated during the montage
function countdown(t) {
  const t0 = T.J1_zwei, base = 120 - (t - t0);
  if (t < T.I0 || !T.I0) return Math.min(120, base);
  const atI = 120 - (T.I0 - t0);
  const k = prog(t, T.I0, T.bell - 0.1);
  return lerp(atI, 0, E.io(k));
}

// --------------------------------------------------------------- shots
function shotA(t) {
  useWorld(true); useUI(false); baseClass(t, 'pdf');
  World.students.jonas.pose = Object.assign(World.students.jonas.pose, { sweat: 0.8, browAng: 0.5, browL: 0.4, browR: 0.4, lookY: 0.6 });
  World.students.linus.pose = { lookY: 0.2, lookX: 0.2, smile: 0.35, arms: 'desk', tilt: -4 };
  setClock(10, 43, 5);
  const cam = camAt([3.75, 1.75, 0.55], [-0.3, 1.0, 5.4], 950, { roll: -0.03 });
  renderWorld(cam, t, null);
}
function shotB(t) { // Linus looks straight into the lens, someone yells his name
  useWorld(true); useUI(false); baseClass(t, 'pdf');
  const L = World.students.linus, lt = t - 0.1;
  const react = prog(t, T.J1 + 0.15, T.J1 + 0.4);
  L.pose = { lookX: 0, lookY: -0.05, smile: 0.2, lid: 0.3, browR: 0.5 * react, browL: 0.1 * react, tilt: 2 - 3 * react, arms: 'desk', blink: blinkAt(t + 1.4, 3) };
  World.students.jonas.hidden = true;
  setClock(10, 43, 6 + t);
  const [hx, hy, hz] = HEAD('linus');
  const cam = camAt([hx + 0.04, hy + 0.02, hz - 1.15 + 0.06 * E.io(prog(lt, 0, 1))], [hx, hy - 0.05, hz], 2700);
  const [sx, sy] = shake(t, react * 3, 14); cam.sx = sx; cam.sy = sy;
  renderWorld(cam, t, { focus: 1.12, k: 10, max: 16, far: 5.5 });
}
function shotC(t) { // Jonas, turned round in his chair, panicking
  useWorld(true); useUI(false); baseClass(t, 'pdf');
  const J = World.students.jonas, lt = t - SHOTS.find((s) => s.name === 'C').t0;
  J.facing = 1; J.chair.hidden = true; J.ipad.hidden = true; J.dz = 0.04;
  const m = lip('jonas', t);
  J.pose = Object.assign({ arms: 'shout', armT: 0.5 + 0.5 * Math.sin(t * 9), browL: 0.9, browR: 0.9, browAng: 0.7, sweat: 1, lookX: 0, lookY: -0.1, tilt: 4 * Math.sin(t * 7), smile: -0.6, blush: 0.3, ipadImg: 'assets/pdfview.png' }, lipPose(m, 1.4));
  setClock(10, 43, 8 + t);
  const [hx, hy, hz] = HEAD('jonas');
  const whip = prog(lt, 0, 0.16);
  const cam = camAt([hx - 0.03, hy + 0.08, hz + 1.3 - 0.12 * E.out(prog(lt, 0, 2.5))], [hx + 0.02, hy + 0.06, hz], 2300);
  cam.yaw += (1 - E.out(whip)) * 0.55; // whip-pan in
  const [sx, sy] = shake(t, 6, 11); cam.sx = sx; cam.sy = sy; cam.roll = 0.015 * noise1(t * 3);
  renderWorld(cam, t, { focus: 1.2, k: 6, max: 9, far: 3.4 });
  views().world.style.filter = whip < 1 ? `url(#hblur${Math.round((1 - whip) * 4)})` : '';
  // big countdown pops when he says "zwei Minuten"
  const bt = prog(t, T.J1_zwei - 0.05, T.J1_zwei + 0.25);
  OV.bigtimer.style.display = bt > 0 ? 'flex' : 'none';
  OV.bigtimer.style.transform = `translate(-50%,0) scale(${0.3 + 0.7 * E.back(bt, 2.2)}) rotate(${-4 + 2 * Math.sin(t * 20) * (1 - prog(t, T.J1_zwei, T.J1_zwei + 1))}deg)`;
  OV.bigtimer.style.opacity = bt * (1 - prog(t, T.J1_e - 0.1, T.J1_e + 0.2));
  OV.big.textContent = fmtT(countdown(t));
}
function shotD(t) { // "Kein Problem. Ich hab deinehandschrift.com."
  useWorld(true); useUI(false); baseClass(t, 'pdf');
  views().world.style.filter = '';
  const L = World.students.linus, sh = SHOTS.find((s) => s.name === 'D'), lt = t - sh.t0;
  World.students.jonas.hidden = true;
  const m = lip('linus', t);
  const down = prog(t, sh.t1 - 0.55, sh.t1 - 0.1);
  L.pose = Object.assign({ lid: 0.32, smile: 0.45 + 0.25 * prog(t, T.L1b, T.L1b + 0.4), lookX: -0.05, lookY: -0.05 + 1.0 * down, nod: 4 * down,
    browL: 0.35 * prog(t, T.L1a, T.L1a + 0.3) * (1 - prog(t, T.L1b, T.L1b + 0.5)), tilt: -5 + 3 * Math.sin(lt * 1.3), yaw: -0.08,
    arms: down > 0 ? 'hold' : 'desk', armT: 0, blink: blinkAt(t, 5), squint: 0.15 }, lipPose(m, 1.25));
  const [hx, hy, hz] = HEAD('linus');
  const cam = camAt([hx + 0.06, hy + 0.02, hz - 1.0 + 0.08 * E.io(prog(lt, 0, sh.t1 - sh.t0))], [hx + 0.02, hy + 0.02, hz], 2800);
  renderWorld(cam, t, { focus: 0.95, k: 11, max: 18, far: 5 });
  // kinetic domain card
  const k = prog(t, T.L1b_dhc - 0.08, T.L1b_dhc + 0.3), ko = 1 - prog(t, sh.t1 - 0.3, sh.t1);
  OV.kin.style.display = k > 0 && ko > 0 ? 'flex' : 'none';
  OV.kin.style.opacity = Math.min(1, k * 2) * ko;
  OV.kin.style.transform = `translate(-50%,0) translateY(${(1 - E.back(k)) * 60}px) scale(${0.7 + 0.3 * E.back(k, 2)}) rotate(-2deg)`;
  OV.kinSq.style.strokeDasharray = 1; OV.kinSq.style.strokeDashoffset = 1 - E.out(prog(t, T.L1b_dhc, T.L1b_dhc + 0.6));
}
function povWorld(t, pitch = 0.95, blur = 22) { // blurred view down onto Linus' desk
  baseClass(t, 'pdf');
  const L = World.students.linus; L.hidden = true; L.ipad.hidden = true;
  const [hx, hy, hz] = HEAD('linus');
  const cam = { x: hx + 0.02, y: hy + 0.05, z: hz - 0.05, yaw: Math.PI + 0.06, pitch, f: 900 };
  renderWorld(cam, t, null);
  views().world.style.filter = `blur(${blur}px) brightness(1.04) saturate(1.05)`;
}
function shotE(t) { // POV: he opens the website
  useWorld(true); useUI(true);
  const sh = SHOTS.find((s) => s.name === 'E'), lt = t - sh.t0, D = sh.t1 - sh.t0;
  povWorld(t, 0.75 + 0.15 * E.io(prog(lt, 0, D)), 18);
  UI.bg.style.background = 'transparent'; UI.hands.style.display = '';
  const url = 'deinehandschrift.com';
  const ty = prog(lt, 0.12, 0.75), n = Math.round(ty * url.length);
  UI.safari.style.display = 'block'; UI.utext.textContent = url.slice(0, n); UI.caret.style.display = ty < 1 ? '' : 'none';
  const ld = prog(lt, 0.82, 1.15); UI.sprog.style.width = (ld * 100) + '%'; UI.sprog.style.opacity = ld < 1 ? 1 : 0;
  UI.sblank.style.display = ld < 0.6 ? '' : 'none';
  const gi = Math.min(39, Math.max(0, Math.floor((lt - 0.95) * 30)));
  setSrc(UI.fullA, 'assets/gate/' + String(gi).padStart(3, '0') + '.jpg'); UI.fullB.style.display = 'none';
  UI.screen.querySelector('.layer-full').style.transform = 'translateY(64px)';
  UI.hires.style.display = 'none'; UI.padclip.style.display = 'none'; hideCards();
  const rise = E.out(prog(lt, 0, 0.35));
  deviceCam({ sx: 410, sy: 600, z: 0.86 + 0.06 * E.io(prog(lt, 0, D)), cy: 1030 + (1 - rise) * 700, rx: 14 - 8 * E.io(prog(lt, 0, D)) });
  tapAt(0, 410, 32, prog(lt, 0.72, 1.05));
  timerPill(t, true, countdown(t));
}
// --------------------------------------------------------------- feature showcase
const PAD_BOX = { x: 0, y: 164.75, w: 820, h: 1008.03 };
const WS_PAGE = { x: 316, y: 260.5, w: 490, h: 693 };
function shotF(t) {
  useWorld(true); useUI(true);
  povWorld(t, 0.9, 26);
  UI.bg.style.background = 'radial-gradient(120% 70% at 50% 40%, rgba(255,255,255,.55), rgba(244,242,236,.25))';
  UI.safari.style.display = 'none'; UI.screen.querySelector('.layer-full').style.transform = '';
  UI.hires.style.display = 'none'; UI.padclip.style.display = 'none'; UI.fullB.style.display = 'none';
  tapAt(0, 0, 0, -1); tapAt(1, 0, 0, -1);
  timerPill(t, true, countdown(t));
  const beats = [['F1', T.F0, T.L3 - 0.25], ['F2', T.L3 - 0.25, T.L3_e + 0.1], ['F3', T.L4 - 0.02, T.L5 - 0.1], ['F4', T.L5 - 0.1, T.L6 - 0.1], ['F5', T.L6 - 0.1, T.L6_e + 0.55]];
  const b = beats.find((x) => t >= x[1] && t < x[2]) || beats[beats.length - 1];
  const lt = t - b[1], D = b[2] - b[1];
  const names = { F1: ['1', 'Meine Schrift'], F2: ['2', 'Arbeitsblatt'], F3: ['3', 'Stift & Schrift'], F4: ['4', 'Mindmap · Zeitstrahl · Tabelle'], F5: ['5', 'Export'] };
  chipShow(names[b[0]], lt, D);
  hideCards(); UI.hands.style.display = '';
  if (b[0] === 'F1') { // Meine Schrift: draw an "a" three times -> 102 of 102
    setSrc(UI.fullA, 'assets/font.png');
    const fi = Math.min(31, Math.floor(prog(lt, 0.25, D * 0.72) * 31.99));
    UI.padclip.style.display = 'block'; Object.assign(UI.padclip.style, { left: PAD_BOX.x + 'px', top: PAD_BOX.y + 'px', width: PAD_BOX.w + 'px', height: PAD_BOX.h + 'px' });
    setSrc(UI.padImg, 'assets/pad/' + String(fi).padStart(3, '0') + '.jpg');
    const zin = E.io2(prog(lt, 0, 0.55)), zout = E.io2(prog(lt, D * 0.66, D * 0.9));
    deviceCam({ sx: lerp(410, 330, zin), sy: lerp(600, 610, zin), z: lerp(0.9, 1.75, zin) - 0.75 * zout, cy: 1000, rx: 6 * (1 - zin) });
    const cg = E.back(prog(lt, D * 0.62, D * 0.88), 1.4);
    card('charset', 'assets/charset.png', { x: 540, y: 860 + 60 * (1 - cg), w: 920, op: Math.min(1, cg * 1.5), r: -1.5, s: 0.9 + 0.1 * cg });
  } else if (b[0] === 'F2') { // Arbeitsblatt: load sheet, type answers, answers land under the right task
    UI.hands.style.display = '';
    const p1 = lt / D;
    if (p1 < 0.16) setSrc(UI.fullA, 'assets/wsui/b_loaded.jpg');
    else { const k = Math.min(43, Math.floor(prog(p1, 0.16, 0.58) * 43.99)); setSrc(UI.fullA, 'assets/wsui/t' + String(k).padStart(3, '0') + '.jpg'); }
    // camera: info text -> typing field -> sheet -> close-up on handwriting
    const k1 = E.io2(prog(p1, 0.0, 0.12)), k2 = E.io2(prog(p1, 0.15, 0.3)), k3 = E.io2(prog(p1, 0.5, 0.64)), k4 = E.io2(prog(p1, 0.66, 0.84));
    let sx = 410, sy = 600, z = 0.9;
    sx = lerp(sx, 160, k1); sy = lerp(sy, 140, k1); z = lerp(z, 1.9, k1);
    sx = lerp(sx, 160, k2); sy = lerp(sy, 360, k2); z = lerp(z, 1.75, k2);
    sx = lerp(sx, 560, k3); sy = lerp(sy, 520, k3); z = lerp(z, 1.45, k3);
    sx = lerp(sx, 520, k4); sy = lerp(sy, 420, k4); z = lerp(z, 3.3, k4);
    const hz = prog(p1, 0.6, 0.66);
    if (hz > 0) { UI.hires.style.display = 'block'; Object.assign(UI.hires.style, { left: WS_PAGE.x + 'px', top: WS_PAGE.y + 'px', width: WS_PAGE.w + 'px', height: WS_PAGE.h + 'px', opacity: hz });
      const n = Math.min(4, 1 + Math.floor(prog(p1, 0.66, 0.92) * 4)); setSrc(UI.hiresImg, 'assets/wsprog/' + String(n).padStart(3, '0') + '.jpg'); }
    deviceCam({ sx, sy, z, cy: 1020 });
  } else if (b[0] === 'F3') { // pen, ink, paper, script
    setSrc(UI.fullA, 'assets/write.png');
    deviceCam({ sx: 410, sy: 590, z: 0.78, cy: 1250, rx: 16, op: 0.9 });
    const n = 7, k = Math.min(n - 1, Math.floor(prog(lt, 0.1, D - 0.25) * n));
    const pin = E.back(prog(lt, 0, 0.35), 1.3);
    card('style', 'assets/style/' + String(k).padStart(3, '0') + '.jpg', { x: 540, y: 700 + (1 - pin) * 300, w: 900, op: Math.min(1, pin * 2), r: -1 + (k % 2) * 2 * 0.6, s: 1 + 0.025 * Math.sin(k * 2.1) });
    const c2 = E.back(prog(lt, 0.25, 0.6), 1.5), c3 = E.back(prog(lt, 0.4, 0.75), 1.5);
    card('pen', 'assets/bars/pen.png', { x: 300, y: 1200 + (1 - c2) * 160, w: 470, op: Math.min(1, c2 * 2), r: -3, cls: 'flat' });
    card('ink', 'assets/bars/ink.png', { x: 790, y: 1205 + (1 - c3) * 160, w: 470, op: Math.min(1, c3 * 2), r: 2.5, cls: 'flat' });
  } else if (b[0] === 'F4') { // mindmap, timeline, table
    setSrc(UI.fullA, 'assets/mindmap.png');
    deviceCam({ sx: 410, sy: 590, z: 0.74, cy: 1330, rx: 18, op: 0.85 });
    const words = [T.L5_mind || T.L5, T.L5_zeit || T.L5 + 0.6, T.L5_tab || T.L5 + 1.2];
    const a1 = E.back(prog(t, words[0] - 0.2, words[0] + 0.15), 1.3), a2 = E.back(prog(t, words[1] - 0.2, words[1] + 0.15), 1.3), a3 = E.back(prog(t, words[2] - 0.2, words[2] + 0.15), 1.3);
    const mi = Math.min(13, Math.floor(prog(t, words[0] - 0.15, words[0] + 0.9) * 13.99));
    const ti = Math.min(4, Math.floor(prog(t, words[1] - 0.15, words[1] + 0.6) * 4.99));
    const tb = Math.min(5, Math.floor(prog(t, words[2] - 0.15, words[2] + 0.6) * 5.99));
    card('mind', 'assets/mindmap/' + String(mi).padStart(3, '0') + '.jpg', { x: 540 - 40 * a2, y: 760 + (1 - a1) * 260 - 40 * a2, w: 760, op: Math.min(1, a1 * 2), r: -4 - 2 * a2 });
    card('time', 'assets/timeline/' + String(ti).padStart(3, '0') + '.jpg', { x: 600 + 20 * a3, y: 1030 + (1 - a2) * 260, w: 760, op: Math.min(1, a2 * 2), r: 3 });
    card('table', 'assets/table/' + String(tb).padStart(3, '0') + '.jpg', { x: 520, y: 1290 + (1 - a3) * 260, w: 800, op: Math.min(1, a3 * 2), r: -2 });
  } else { // export: zoom into the real export buttons, tap PDF, tap "GoodNotes radierbar"
    setSrc(UI.fullA, 'assets/write.png');
    const zin = E.io2(prog(lt, 0, 0.45)), zout = E.io2(prog(lt, D - 0.55, D));
    const tp1 = T.L6_pdf || T.L6 + 0.7, tp2 = T.L6_gn || T.L6 + 1.6;
    const pan = E.io2(prog(t, tp1 + 0.2, tp2 - 0.1));
    deviceCam({ sx: lerp(410, lerp(560, 650, pan), zin), sy: lerp(590, 170, zin), z: lerp(0.9, 2.35, zin) - 1.45 * zout, cy: 960 + 40 * zin * (1 - zout) });
    tapAt(0, 598, 149, prog(t, tp1 - 0.05, tp1 + 0.45));
    tapAt(1, 723, 149, prog(t, tp2 - 0.05, tp2 + 0.45));
  }
  views().ov.querySelector('.flash').style.opacity = 0;
}
function chipShow(nm, lt, D) {
  const a = E.back(prog(lt, 0.0, 0.3), 1.6), o = 1 - prog(lt, D - 0.2, D);
  OV.chip.style.display = 'flex'; OV.cn.textContent = nm[0]; OV.ct.textContent = nm[1];
  OV.chip.style.opacity = Math.min(1, a * 2) * o;
  OV.chip.style.transform = `translate(-50%,0) translateY(${(1 - a) * -40}px) scale(${0.85 + 0.15 * a})`;
}
function shotJins(t) { // cutaway: Jonas can't believe it
  useWorld(true); useUI(false); chipOff(); hideCards(); baseClass(t, 'pdf'); views().world.style.filter = '';
  const J = World.students.jonas; J.facing = 1; J.chair.hidden = true; J.ipad.hidden = true; J.dz = 0.04;
  const sh = SHOTS.find((s) => s.name === 'Jins'), lt = t - sh.t0;
  J.pose = { arms: 'desk', open: 0.75, round: 0.6, browL: 1, browR: 1, lookX: 0.25, lookY: 0.15, sweat: 0.5, tilt: -3, blush: 0.2, smile: -0.2, lid: 0, blink: 0 };
  const [hx, hy, hz] = HEAD('jonas');
  const cam = camAt([hx + 0.05, hy + 0.02, hz + 0.9 - 0.25 * E.out(prog(lt, 0, 0.5))], [hx, hy - 0.03, hz], 2600);
  renderWorld(cam, t, { focus: 0.9, k: 8, max: 12, far: 3.4 });
  timerPill(t, true, countdown(t));
}
const chipOff = () => (OV.chip.style.display = 'none');
function shotG(t) { // Mia: "Warte mal, was ist das denn?"  Linus shows the site.
  useWorld(true); useUI(false); chipOff(); hideCards(); baseClass(t, 'pdf'); views().world.style.filter = '';
  const sh = SHOTS.find((s) => s.name === 'G'), lt = t - sh.t0;
  const M = World.students.mia, L = World.students.linus;
  World.students.jonas.hidden = true;
  const lean = E.io(prog(t, T.M1 - 0.4, T.M1 + 0.4));
  M.dx = 0.07 * lean;
  M.pose = Object.assign({ lean: 0.5 * lean, yaw: 0.55 * lean, lookX: 0.9 * lean, lookY: 0.35 * lean, browL: 0.8 * lean, browR: 0.6 * lean, tilt: 6 * lean, smile: 0.1, blink: blinkAt(t, 2), arms: 'desk' }, lipPose(lip('mia', t), 1.3));
  const show = E.io(prog(t, T.M1_e - 0.2, T.M1_e + 0.3));
  L.pose = Object.assign({ arms: show > 0.5 ? 'show' : 'hold', armT: 0, yaw: -0.45 * show, lookX: -0.7 * show, lookY: 0.4 - 0.3 * show, smile: 0.5, lid: 0.3, tilt: -4, blink: blinkAt(t, 9), ipadImg: 'assets/worksheet.png' }, lipPose(lip('linus', t), 1.2));
  L._ipadImg = 'assets/worksheet.png';
  const cam = camAt([0.04, 1.24, 3.6 + 0.12 * E.io(prog(lt, 0, sh.t1 - sh.t0))], [0.04, 1.1, 4.98], 1500);
  renderWorld(cam, t, { focus: 1.35, k: 7, max: 12, far: 5 });
  timerPill(t, true, countdown(t));
}
function shotH(t) { // Ben: "Zeig mal her!" and pulls out his own iPad
  useWorld(true); useUI(false); chipOff(); hideCards(); baseClass(t, 'pdf'); views().world.style.filter = '';
  const sh = SHOTS.find((s) => s.name === 'H'), lt = t - sh.t0, D = sh.t1 - sh.t0;
  const B = World.students.ben; B.ipad.hidden = true;
  const up = E.io(prog(t, T.B1_e - 0.05, T.B1_e + 0.45));
  B.pose = Object.assign({ arms: up > 0 ? 'shout' : 'desk', armT: 1 - up, lean: 0.25, yaw: 0.1, lookX: 0.15 - 0.15 * up, lookY: -0.1 + 0.5 * up, browL: 0.6, browR: 0.6, smile: 0.65, blink: blinkAt(t, 4), ipadImg: up > 0.6 ? 'assets/write.png' : 'assets/pdfview.png' }, lipPose(lip('ben', t), 1.3));
  const [hx, hy, hz] = HEAD('ben');
  const cam = camAt([hx - 0.25, hy + 0.05, hz - 1.35 + 0.15 * E.io(prog(lt, 0, D))], [hx - 0.05, hy - 0.1, hz], 2100);
  renderWorld(cam, t, { focus: 1.35, k: 7, max: 12, far: 4 });
  timerPill(t, true, countdown(t));
}
function shotI(t) { // dolly from the back: screens switch to the website one after the other
  useWorld(true); useUI(false); chipOff(); hideCards(); baseClass(t, 'pdf'); views().world.style.filter = '';
  const sh = SHOTS.find((s) => s.name === 'I'), lt = t - sh.t0, D = sh.t1 - sh.t0;
  T.I0 = sh.t0;
  const order = Object.values(World.students).sort((a, b) => (b.pos[2] - a.pos[2]) || (a.pos[0] - b.pos[0]));
  order.forEach((s, i) => {
    const ton = sh.t0 + 0.15 + (i / order.length) * (D - 0.6);
    const k = prog(t, ton, ton + 0.18);
    setScreen(s, k, Math.max(0, 1 - Math.abs(t - ton - 0.06) / 0.14) * 0.95);
    if (t > ton) s.pose = Object.assign(s.pose, { tilt: -6 * Math.sin((t - ton) * 2 + i), nod: 4 });
  });
  World.students.linus.pose = { arms: 'desk', nod: 2 };
  const u = E.io(prog(lt, 0, D));
  const cam = { x: lerp(-1.3, -1.22, u), y: lerp(1.62, 1.42, u), z: lerp(9.3, 6.0, u), f: 980 };
  LOOK(cam, lerp(-0.2, 0.25, u), lerp(0.85, 0.9, u), lerp(6.0, 3.0, u));
  renderWorld(cam, t, null);
  timerPill(t, true, countdown(t));
}
function shotJ(t) { // Jonas, relaxed now: "Zwei Minuten? Locker."
  useWorld(true); useUI(false); chipOff(); hideCards(); baseClass(t, 'site'); views().world.style.filter = '';
  const sh = SHOTS.find((s) => s.name === 'J'), lt = t - sh.t0;
  const J = World.students.jonas;
  J.pose = Object.assign({ arms: 'desk', lean: -0.1, nod: -8, tilt: 7, smile: 0.75, lid: 0.35, lookX: -0.4, lookY: -0.2, browL: 0.5, browR: 0.2, blink: blinkAt(t, 7), blush: 0.2 }, lipPose(lip('jonas', t), 1.3));
  const [hx, hy, hz] = HEAD('jonas');
  const cam = camAt([hx - 0.18, hy + 0.03, hz - 1.05 + 0.1 * E.io(prog(lt, 0, sh.t1 - sh.t0))], [hx - 0.02, hy - 0.05, hz], 2400);
  setClock(10, 44, 50);
  renderWorld(cam, t, { focus: 1.05, k: 8, max: 12, far: 4 });
  timerPill(t, true, countdown(t));
}
function shotK(t) { // finale: crane over the relaxed class (mirror of the opening shot), bell, end card
  useWorld(true); useUI(false); chipOff(); hideCards(); baseClass(t, 'site');
  const sh = SHOTS.find((s) => s.name === 'K'), lt = t - sh.t0;
  const stretchers = ['jonas', 's2', 's5', 's7_v22', 's9'];
  for (const [k, s] of Object.entries(World.students)) {
    const sd = s.pos[0] * 5 + s.pos[2];
    const st = stretchers.includes(k) ? E.io(prog(t, T.bell + 0.15 + (Math.abs(sd) % 0.6), T.bell + 0.9 + (Math.abs(sd) % 0.6))) : 0;
    s.pose = Object.assign(s.pose, { lookY: st ? -0.2 : 0.35, nod: st ? -6 : 2, smile: 0.55 + 0.3 * st, tilt: 5 * Math.sin(sd) - 6 * st, lookX: 0.5 * Math.sin(sd * 3), lid: 0.25 + 0.4 * st,
      arms: st > 0 ? 'stretch' : 'desk', armT: st, blink: blinkAt(t, Math.abs(sd * 3) | 0), open: st * 0.25, round: 0.5 });
  }
  World.students.linus.pose = Object.assign(World.students.linus.pose, { arms: 'desk', smile: 0.7, lid: 0.35, tilt: -6, lookX: 0.6, lookY: 0.0 });
  World.students.mia.pose = Object.assign(World.students.mia.pose, { arms: 'desk', smile: 0.75, yaw: 0.3, lookX: 0.8, lookY: 0.1, tilt: 5 });
  World.students.ben.pose = Object.assign(World.students.ben.pose, { arms: 'desk', smile: 0.85, open: 0.35, round: 0.2, lookY: 0.0 });
  const u = E.io2(prog(lt, 0, T.endIn - sh.t0 + 0.4));
  const cam = { x: lerp(-2.55, -2.15, u), y: lerp(1.45, 2.35, u), z: lerp(1.15, 0.8, u), f: lerp(1250, 1080, u), roll: lerp(0.035, 0.0, u) };
  LOOK(cam, lerp(0.35, 0.45, u), lerp(1.18, 1.0, u), lerp(4.3, 4.6, u));
  const ec = prog(t, T.endIn, T.endIn + 0.6);
  renderWorld(cam, t, null);
  views().world.style.filter = ec > 0 ? `blur(${(ec * 18).toFixed(1)}px)` : '';
  const done = t > T.bell - 0.02;
  timerPill(t, ec < 0.3, done ? '0:00' : countdown(t), false);
  if (done) { OV.tval.textContent = '✓'; OV.timer.classList.add('ok'); OV.tlabel.textContent = 'Abgegeben'; }
  endCard(t);
}
function endCard(t) {
  const a = prog(t, T.endIn, T.endIn + 0.55);
  OV.endcard.style.display = a > 0 ? 'block' : 'none'; if (a <= 0) return;
  { const w = OV.u1.offsetWidth + OV.u2.offsetWidth + OV.u3.offsetWidth; OV._fit = Math.min(1, 980 / w); OV.eurl.style.transform = `scale(${OV._fit})`; }
  OV.endcard.style.clipPath = `circle(${E.io2(a) * 150}% at 50% 62%)`;
  const t0 = T.endIn + 0.25;
  const ib = E.back(prog(t, t0, t0 + 0.45), 1.8);
  OV.eico.style.transform = `scale(${0.2 + 0.8 * ib}) rotate(${(1 - ib) * -25}deg)`; OV.eico.style.opacity = Math.min(1, ib * 2);
  OV.esq.style.strokeDasharray = 1; OV.esq.style.strokeDashoffset = 1 - E.io(prog(t, t0 + 0.2, t0 + 0.9));
  const u = [OV.u1, OV.u2, OV.u3];
  u.forEach((s, i) => { const k = E.back(prog(t, t0 + 0.45 + i * 0.12, t0 + 0.85 + i * 0.12), 1.6); s.style.opacity = Math.min(1, k * 2); s.style.transform = `translateY(${(1 - k) * 40}px)`; });
  OV.eunderP.style.strokeDasharray = 1; OV.eunderP.style.strokeDashoffset = 1 - E.io(prog(t, t0 + 0.8, t0 + 1.4));
  const words = [T.L8_w1 || T.L8, T.L8_w2 || T.L8 + 0.8, T.L8_w3 || T.L8 + 1.6];
  [OV.s1, OV.s2, OV.s3].forEach((s, i) => { const k = E.out(prog(t, words[i] - 0.12, words[i] + 0.25)); s.style.opacity = k; s.style.transform = `translateY(${(1 - k) * 26}px)`; });
}

// --------------------------------------------------------------- frame
async function renderFrame(t) {
  UI.pending = [];
  OV.bigtimer.style.display = 'none'; OV.kin.style.display = 'none'; OV.endcard.style.display = 'none'; OV.chip.style.display = 'none';
  views().world.style.filter = '';
  for (const s of Object.values(World.students)) { s.hidden = false; s.R.el.style.display = ''; s.chair.hidden = false; s.ipad.hidden = false; }
  World.objs.forEach((o) => (o.hidden = false));
  const sh = SHOTS.find((s) => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  for (const s of Object.values(World.students)) s.R._armsDirty = true;
  // apply "hidden" flags set by shots: students' own objects
  sh.fn(t);
  for (const s of Object.values(World.students)) if (s.hidden) s.R.el.style.display = 'none';
  renderCaption(t);
  // grain
  const g = document.querySelector('.grain'); g.style.backgroundPosition = `${(hash(t * 31) * 256) | 0}px ${(hash(t * 17 + 3) * 256) | 0}px`;
  await Promise.all(UI.pending);
  return sh.name;
}
