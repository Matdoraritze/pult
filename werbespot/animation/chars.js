// Character rig: front + back view, SVG, units = millimetres (1 unit = 1 mm).
// Origin (0,0) = base of the neck. Head centre at (0,-150). Torso reaches down to y=+340.
// One rig per character, used in every shot, so faces, hair and clothes stay identical.

const CHAR_VB = { x: -300, y: -420, w: 600, h: 900 };

const CHARS = {
  linus: { skin: '#f2c6a2', skinSh: '#d99c78', hair: '#6a4426', hairHi: '#9a6a3e', hairStyle: 'swoop', iris: '#5a3a22',
    top: '#2b4acb', topSh: '#1f3596', topHi: '#4563dc', topStyle: 'hoodie', strings: '#f4f2ec', brow: '#55361f', lid: 0.22 },
  jonas: { skin: '#f0bf9a', skinSh: '#d39470', hair: '#b4532a', hairHi: '#d9773f', hairStyle: 'curly', iris: '#3f6f4a',
    top: '#f0a92e', topSh: '#c9831a', topHi: '#f8c35a', topStyle: 'tee', under: '#ffffff', brow: '#9a4321', glasses: true, freckles: true, lid: 0.0 },
  mia: { skin: '#c88b64', skinSh: '#a96c48', hair: '#2a1a14', hairHi: '#4a3027', hairStyle: 'ponytail', iris: '#3b2416',
    top: '#2a9d8f', topSh: '#1f7a6f', topHi: '#3fb7a8', topStyle: 'sweater', brow: '#26160f', earrings: true, lashes: true, lid: 0.08 },
  ben: { skin: '#8a5636', skinSh: '#6c3f24', hair: '#17100c', hairHi: '#33241b', hairStyle: 'short', iris: '#2a170d',
    top: '#e4572e', topSh: '#b9411f', topHi: '#f07650', topStyle: 'hoodie', strings: '#ffffff', brow: '#140c08', lid: 0.1 },
  // background classmates
  s1: { skin: '#f3d0b5', skinSh: '#dba98a', hair: '#e2bd6b', hairHi: '#f2d58f', hairStyle: 'bob', iris: '#4a6a8a', top: '#9b5de5', topSh: '#7a42c0', topHi: '#b27ff0', topStyle: 'sweater', brow: '#b08a45', lashes: true, lid: 0.1 },
  s2: { skin: '#a8714c', skinSh: '#8a5634', hair: '#1d1410', hairHi: '#3a2a20', hairStyle: 'buzz', iris: '#2b1a10', top: '#3d5a80', topSh: '#2c4361', topHi: '#56759c', topStyle: 'tee', under: '#3d5a80', brow: '#1a110c', lid: 0.1 },
  s3: { skin: '#efc4a4', skinSh: '#d39a78', hair: '#3b2a20', hairHi: '#5e4535', hairStyle: 'long', iris: '#4b3220', top: '#ef476f', topSh: '#c73356', topHi: '#f56d8d', topStyle: 'sweater', brow: '#33241b', lashes: true, lid: 0.12 },
  s4: { skin: '#d9a27c', skinSh: '#bb7f5a', hair: '#2e211a', hairHi: '#4d382c', hairStyle: 'swoop', iris: '#3a2618', top: '#06a77d', topSh: '#05825f', topHi: '#2fc69c', topStyle: 'hoodie', strings: '#ffffff', brow: '#2a1d16', lid: 0.15 },
  s5: { skin: '#f5d3bb', skinSh: '#dfae90', hair: '#8c3b20', hairHi: '#b0532f', hairStyle: 'long', iris: '#3f6f4a', top: '#ffd166', topSh: '#e0ad3c', topHi: '#ffe08f', topStyle: 'sweater', brow: '#7a321a', lashes: true, freckles: true, lid: 0.1 },
  s6: { skin: '#6f4329', skinSh: '#55301b', hair: '#120c09', hairHi: '#2b1e16', hairStyle: 'curly', iris: '#24140b', top: '#577590', topSh: '#435a70', topHi: '#6f8eab', topStyle: 'hoodie', strings: '#e9e9e9', brow: '#100a07', lid: 0.12 },
  s7: { skin: '#f0c9a8', skinSh: '#d6a07c', hair: '#c79a55', hairHi: '#e0bb7a', hairStyle: 'short', iris: '#3d5f80', top: '#e76f51', topSh: '#c0563b', topHi: '#f08b70', topStyle: 'tee', under: '#e76f51', brow: '#9c7438', lid: 0.1 },
  s8: { skin: '#b97f58', skinSh: '#9a613d', hair: '#20150f', hairHi: '#3f2c20', hairStyle: 'ponytail', iris: '#2c1a0f', top: '#8ecae6', topSh: '#69a8c6', topHi: '#a9daf0', topStyle: 'sweater', brow: '#1b120c', lashes: true, earrings: true, lid: 0.1 },
  s9: { skin: '#e8b892', skinSh: '#c99370', hair: '#4b3121', hairHi: '#6c4a35', hairStyle: 'bob', iris: '#4b3220', top: '#90be6d', topSh: '#719c51', topHi: '#a9d487', topStyle: 'hoodie', strings: '#ffffff', brow: '#3e281b', lashes: true, lid: 0.1 },
  s10: { skin: '#f6d6c0', skinSh: '#e0b296', hair: '#2b2b2b', hairHi: '#4a4a4a', hairStyle: 'buzz', iris: '#3b4b5b', top: '#264653', topSh: '#1c343e', topHi: '#36606f', topStyle: 'hoodie', strings: '#dddddd', brow: '#262626', glasses: true, lid: 0.1 },
};

let _uid = 0;
function shade(hex, k) { // k<0 darker, k>0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- hair shapes
function hairBack(c) {
  switch (c.hairStyle) {
    case 'ponytail': return `<path d="M -100,-20 C -112,-118 -58,-160 2,-158 C 64,-156 112,-118 100,-20 C 96,10 88,40 76,60 L -76,60 C -88,40 -96,10 -100,-20 Z" fill="${c.hair}"/>
      <path d="M 70,-120 C 150,-120 170,-40 150,40 C 140,90 120,140 96,170 C 110,110 112,50 96,-10 C 90,-50 80,-90 70,-120 Z" fill="${c.hair}"/>`;
    case 'long': return `<path d="M -104,-30 C -114,-124 -58,-160 2,-158 C 64,-156 116,-124 106,-30 C 112,60 126,150 118,220 C 70,232 40,190 30,150 L -30,150 C -40,190 -70,232 -118,220 C -126,150 -112,60 -104,-30 Z" fill="${c.hair}"/>`;
    case 'bob': return `<path d="M -108,-30 C -116,-124 -58,-160 2,-158 C 64,-156 118,-124 108,-30 C 114,30 116,70 106,96 C 80,104 60,96 48,80 L -48,80 C -60,96 -80,104 -106,96 C -116,70 -114,30 -108,-30 Z" fill="${c.hair}"/>`;
    case 'curly': {
      let s = ''; const pts = [[-96,-40],[-100,-80],[-84,-118],[-52,-142],[-12,-152],[30,-148],[66,-132],[92,-100],[102,-60],[98,-24],[-92,-8]];
      for (const [x, y] of pts) s += `<circle cx="${x}" cy="${y}" r="34" fill="${c.hair}"/>`;
      return s;
    }
    default: return `<path d="M -100,-16 C -110,-112 -58,-158 2,-156 C 66,-154 110,-112 100,-16 C 94,-50 88,-70 76,-80 L -76,-80 C -88,-66 -95,-48 -100,-16 Z" fill="${c.hair}"/>`;
  }
}
function hairFront(c) {
  const H = c.hair, Hi = c.hairHi;
  switch (c.hairStyle) {
    case 'swoop': return `<path d="M -100,-34 C -104,-116 -44,-156 18,-152 C 84,-148 112,-104 102,-36 C 96,-70 78,-96 46,-102 C 30,-82 -6,-66 -50,-70 C -74,-62 -90,-50 -100,-34 Z" fill="${H}"/>
      <path d="M -40,-128 C 0,-146 50,-140 74,-118 C 46,-126 12,-124 -14,-112 Z" fill="${Hi}" opacity=".75"/>
      <path d="M 46,-102 C 64,-96 84,-80 96,-58" stroke="${shade(H, -0.25)}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`;
    case 'curly': {
      let s = ''; const pts = [[-70,-104,30],[-36,-122,30],[2,-128,31],[40,-120,30],[72,-100,28],[-88,-70,24],[90,-66,24],[-50,-96,22],[20,-100,22]];
      for (const [x, y, r] of pts) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${H}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.38}" fill="${Hi}" opacity=".55"/>`;
      return s;
    }
    case 'ponytail': return `<path d="M -98,-24 C -104,-112 -52,-150 4,-148 C 62,-146 106,-112 98,-24 C 90,-70 60,-100 6,-110 C -40,-104 -84,-76 -98,-24 Z" fill="${H}"/>
      <path d="M 6,-110 C 2,-130 4,-140 8,-148" stroke="${shade(H, -0.3)}" stroke-width="3" fill="none"/>
      <path d="M -60,-118 C -30,-138 20,-140 50,-126" stroke="${Hi}" stroke-width="7" fill="none" stroke-linecap="round" opacity=".55"/>`;
    case 'long': return `<path d="M -102,-10 C -108,-110 -52,-150 4,-148 C 62,-146 108,-110 102,-10 C 92,-70 60,-104 4,-108 C -50,-104 -90,-72 -102,-10 Z" fill="${H}"/>
      <path d="M -102,-10 C -104,40 -100,90 -112,140 C -120,80 -118,20 -102,-10 Z" fill="${H}"/>
      <path d="M 102,-10 C 104,40 100,90 112,140 C 120,80 118,20 102,-10 Z" fill="${H}"/>
      <path d="M -58,-122 C -24,-140 26,-140 56,-124" stroke="${Hi}" stroke-width="7" fill="none" stroke-linecap="round" opacity=".5"/>`;
    case 'bob': return `<path d="M -104,-6 C -110,-110 -54,-152 4,-150 C 64,-148 110,-110 104,-6 C 96,-50 84,-72 60,-80 C 20,-70 -30,-70 -66,-82 C -86,-66 -98,-40 -104,-6 Z" fill="${H}"/>
      <path d="M -54,-124 C -20,-142 28,-142 58,-126" stroke="${Hi}" stroke-width="7" fill="none" stroke-linecap="round" opacity=".55"/>`;
    case 'short': return `<path d="M -98,-40 C -100,-118 -48,-150 4,-150 C 58,-150 100,-118 98,-40 C 90,-74 70,-96 4,-100 C -60,-96 -88,-76 -98,-40 Z" fill="${H}"/>
      <path d="M -60,-120 C -26,-138 30,-138 62,-120" stroke="${Hi}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".45"/>`;
    case 'buzz': return `<path d="M -96,-50 C -98,-120 -48,-146 4,-146 C 56,-146 98,-120 96,-50 C 88,-84 64,-100 4,-102 C -56,-100 -86,-84 -96,-50 Z" fill="${H}"/>`;
  }
  return '';
}

// ---------------------------------------------------------------- torso
function torso(c, back) {
  const body = `M -182,350 C -186,210 -176,96 -126,46 C -96,18 -48,6 0,6 C 48,6 96,18 126,46 C 176,96 186,210 182,350 Z`;
  let s = `<path d="${body}" fill="url(#${c._id}-top)"/>`;
  if (c.topStyle === 'hoodie') {
    if (!back) s += `<path d="M -86,22 C -76,-18 76,-18 86,22 C 56,52 -56,52 -86,22 Z" fill="${c.topSh}"/>
      <path d="M -22,40 C -24,80 -26,110 -28,138" stroke="${c.strings}" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="M 22,40 C 24,80 26,108 28,134" stroke="${c.strings}" stroke-width="7" fill="none" stroke-linecap="round"/>
      <rect x="-33" y="134" width="10" height="20" rx="4" fill="${shade(c.strings, -0.25)}"/><rect x="23" y="130" width="10" height="20" rx="4" fill="${shade(c.strings, -0.25)}"/>`;
    else s += `<path d="M -98,30 C -110,90 -70,150 0,156 C 70,150 110,90 98,30 C 60,10 -60,10 -98,30 Z" fill="${c.topSh}" opacity=".9"/>
      <path d="M -70,46 C -60,110 60,110 70,46" stroke="${shade(c.topSh, -0.2)}" stroke-width="4" fill="none"/>`;
  } else if (c.topStyle === 'tee') {
    if (!back) s += `<path d="M -48,10 C -40,46 40,46 48,10" fill="${c.under || shade(c.top, 0.5)}" stroke="${c.topSh}" stroke-width="8"/>`;
  } else {
    if (!back) s += `<path d="M -54,10 C -44,52 44,52 54,10" fill="none" stroke="${c.topSh}" stroke-width="12" stroke-linecap="round"/>
      <path d="M -150,300 L 150,300" stroke="${c.topSh}" stroke-width="3" opacity=".35"/>`;
  }
  // fold shading
  s += `<path d="M -120,60 C -140,140 -146,240 -150,350 L -182,350 C -186,210 -176,96 -126,46 Z" fill="${c.topSh}" opacity=".35"/>`;
  s += `<path d="M 126,46 C 150,70 168,110 176,170 C 150,120 130,90 104,70 Z" fill="${c.topHi}" opacity=".25"/>`;
  return s;
}

// ---------------------------------------------------------------- build
function makeChar(key, opts = {}) {
  const c = Object.assign({}, CHARS[key]); c._id = 'ch' + (++_uid) + key; c.key = key;
  const id = c._id;
  const eye = (side) => {
    const x = side * 37;
    return `<g class="eye" transform="translate(${x},-6)">
      <clipPath id="${id}-ec${side < 0 ? 'l' : 'r'}"><ellipse cx="0" cy="0" rx="16.5" ry="19.5"/></clipPath>
      <ellipse cx="0" cy="0" rx="16.5" ry="19.5" fill="#fbfaf7"/>
      <g clip-path="url(#${id}-ec${side < 0 ? 'l' : 'r'})">
        <g class="pupil"><circle cx="0" cy="1" r="11.5" fill="${c.iris}"/><circle cx="0" cy="1" r="11.5" fill="url(#${id}-irisg)"/>
          <circle cx="0" cy="1" r="6.2" fill="#140d0a"/><circle cx="-4" cy="-4" r="3.6" fill="#fff"/><circle cx="4" cy="5" r="1.6" fill="#fff" opacity=".8"/></g>
        <rect class="lid" x="-20" y="-26" width="40" height="10" fill="${c.skin}"/>
        <rect class="llid" x="-20" y="16" width="40" height="10" fill="${c.skin}"/>
        <path d="M -17,-6 C -10,-18 10,-18 17,-6" stroke="${c.skinSh}" stroke-width="2" fill="none" opacity=".25"/>
      </g>
      <path class="lash" d="M -18,-4 C -12,-21 12,-21 18,-4" stroke="#2a1a14" stroke-width="${c.lashes ? 4.5 : 3.2}" fill="none" stroke-linecap="round"/>
      ${c.lashes ? `<path class="lash2" d="M ${side * 16},-10 L ${side * 23},-16" stroke="#2a1a14" stroke-width="3.5" stroke-linecap="round"/>` : ''}
    </g>`;
  };
  const brow = (side) => `<g class="brow" transform="translate(${side * 38},-46)"><path d="M -17,3 C -8,-5 8,-6 17,0" stroke="${c.brow}" stroke-width="${c.key === 'jonas' ? 7 : 8}" fill="none" stroke-linecap="round"/></g>`;
  let freckles = '';
  if (c.freckles) for (const [x, y] of [[-46,22],[-38,28],[-52,30],[-30,24],[46,22],[38,28],[52,30],[30,24]]) freckles += `<circle cx="${x}" cy="${y}" r="2.2" fill="${shade(c.skinSh, -0.1)}" opacity=".55"/>`;
  const glasses = c.glasses ? `<g class="glasses" fill="none" stroke="#2b2f3a" stroke-width="5"><rect x="-62" y="-30" width="50" height="44" rx="16"/><rect x="12" y="-30" width="50" height="44" rx="16"/><path d="M -12,-10 C -6,-16 6,-16 12,-10"/><path d="M -62,-14 L -90,-20"/><path d="M 62,-14 L 90,-20"/></g>
    <g opacity=".35"><path d="M -56,-22 L -40,-26" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M 18,-22 L 34,-26" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>` : '';
  const earring = c.earrings ? `<circle cx="-96" cy="26" r="7" fill="none" stroke="#e8c15a" stroke-width="3"/><circle cx="96" cy="26" r="7" fill="none" stroke="#e8c15a" stroke-width="3"/>` : '';

  const defs = `<defs>
    <linearGradient id="${id}-top" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${c.topHi}"/><stop offset=".45" stop-color="${c.top}"/><stop offset="1" stop-color="${c.topSh}"/></linearGradient>
    <radialGradient id="${id}-face" cx=".38" cy=".36" r=".75"><stop offset="0" stop-color="${shade(c.skin, 0.12)}"/><stop offset=".55" stop-color="${c.skin}"/><stop offset="1" stop-color="${c.skinSh}"/></radialGradient>
    <radialGradient id="${id}-irisg" cx=".5" cy=".65" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient>
    <linearGradient id="${id}-neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.skinSh}"/><stop offset=".6" stop-color="${c.skin}"/></linearGradient>
    <clipPath id="${id}-mclip"><path class="mclip" d=""/></clipPath>
  </defs>`;

  const front = `<g class="front">
    <g class="hairback" transform="translate(0,-150)">${hairBack(c)}</g>
    <g class="body">${torso(c, false)}</g>
    <path d="M -30,-70 L 30,-70 L 34,18 C 12,30 -12,30 -34,18 Z" fill="url(#${id}-neck)"/>
    <g class="head">
      <ellipse class="earL" cx="-94" cy="2" rx="17" ry="25" fill="${c.skin}"/><ellipse class="earL" cx="-94" cy="4" rx="8" ry="13" fill="${c.skinSh}" opacity=".55"/>
      <ellipse class="earR" cx="94" cy="2" rx="17" ry="25" fill="${c.skin}"/><ellipse class="earR" cx="94" cy="4" rx="8" ry="13" fill="${c.skinSh}" opacity=".55"/>
      ${earring}
      <path class="face" d="M -96,-22 C -99,-98 -56,-132 0,-132 C 56,-132 99,-98 96,-22 C 94,40 62,98 0,104 C -62,98 -94,40 -96,-22 Z" fill="url(#${id}-face)"/>
      <path d="M -80,-74 C -40,-56 40,-56 84,-76 C 60,-60 30,-50 0,-50 C -30,-50 -60,-58 -80,-74 Z" fill="${c.skinSh}" opacity=".28"/>
      <g class="feat">
        <ellipse cx="-56" cy="34" rx="20" ry="11" fill="#ff7a7a" class="blush" opacity=".16"/><ellipse cx="56" cy="34" rx="20" ry="11" fill="#ff7a7a" class="blush" opacity=".16"/>
        ${freckles}
        ${eye(-1)}${eye(1)}
        ${brow(-1)}${brow(1)}
        <path class="nose" d="M -2,16 C -4,30 2,38 10,34" stroke="${c.skinSh}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
        <ellipse cx="-2" cy="30" rx="9" ry="5" fill="${c.skinSh}" opacity=".25" class="noseSh"/>
        <g class="mouth" transform="translate(0,62)">
          <path class="mfill" d="" fill="#5b2026"/>
          <g clip-path="url(#${id}-mclip)"><rect class="teeth" x="-30" y="-30" width="60" height="12" rx="3" fill="#fbf7f0"/><ellipse class="tongue" cx="0" cy="24" rx="16" ry="10" fill="#d8656b"/></g>
          <path class="mline" d="" stroke="${shade(c.skinSh, -0.35)}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
          <path class="lowlip" d="" stroke="${c.skinSh}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>
        </g>
        ${glasses}
      </g>
      <g class="hairfront">${hairFront(c)}</g>
      <g class="sweat" opacity="0"><path d="M 104,-70 C 96,-52 98,-40 106,-38 C 114,-40 116,-52 104,-70 Z" fill="#bfe6ff" stroke="#7fbfe6" stroke-width="2"/><path d="M -110,-40 C -116,-26 -114,-18 -108,-16 C -102,-18 -100,-26 -110,-40 Z" fill="#bfe6ff" stroke="#7fbfe6" stroke-width="2"/></g>
    </g>
    <g class="arms"></g>
  </g>`;
  const backv = `<g class="back" style="display:none">
    <g class="body">${torso(c, true)}</g>
    <path d="M -30,-70 L 30,-70 L 34,18 C 12,30 -12,30 -34,18 Z" fill="${c.skinSh}"/>
    <g class="head">
      <ellipse cx="-94" cy="2" rx="17" ry="25" fill="${c.skinSh}"/><ellipse cx="94" cy="2" rx="17" ry="25" fill="${c.skinSh}"/>
      <path d="M -96,-22 C -99,-98 -56,-132 0,-132 C 56,-132 99,-98 96,-22 C 94,40 62,98 0,104 C -62,98 -94,40 -96,-22 Z" fill="${c.skinSh}"/>
      ${backHair(c)}
    </g>
    <g class="barms"></g>
  </g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CHAR_VB.x} ${CHAR_VB.y} ${CHAR_VB.w} ${CHAR_VB.h}" width="${CHAR_VB.w}" height="${CHAR_VB.h}" overflow="visible">${defs}${front}${backv}</svg>`;
  const el = document.createElement('div');
  el.className = 'sprite char'; el.innerHTML = svg;
  el.style.width = CHAR_VB.w + 'px'; el.style.height = CHAR_VB.h + 'px';
  const q = (s) => el.querySelector(s), qa = (s) => [...el.querySelectorAll(s)];
  const R = {
    el, c, key,
    front: q('.front'), back: q('.back'), head: q('.front .head'), bhead: q('.back .head'), body: q('.front .body'), bbody: q('.back .body'),
    feat: q('.feat'), hairfront: q('.hairfront'), hairback: q('.hairback'),
    pupils: qa('.pupil'), lids: qa('.lid'), llids: qa('.llid'), lashes: qa('.lash'), brows: qa('.brow'),
    mfill: q('.mfill'), mline: q('.mline'), lowlip: q('.lowlip'), mclip: q('.mclip'), teeth: q('.teeth'), tongue: q('.tongue'),
    earL: qa('.earL'), earR: qa('.earR'), sweat: q('.sweat'), blush: qa('.blush'), nose: q('.nose'), noseSh: q('.noseSh'),
    arms: q('.front .arms'), barms: q('.back .barms'),
  };
  R.pose = Object.assign({}, DEFAULT_POSE);
  R.set = (p) => poseChar(R, p);
  return R;
}

function backHair(c) {
  const H = c.hair, Hi = c.hairHi;
  switch (c.hairStyle) {
    case 'curly': {
      let s = ''; const pts = [[-90,-60],[-70,-110],[-30,-138],[16,-142],[58,-122],[88,-84],[96,-36],[-96,-14],[-60,-30],[-20,-60],[30,-70],[66,-40],[-40,10],[10,0],[60,8]];
      for (const [x, y] of pts) s += `<circle cx="${x}" cy="${y}" r="34" fill="${H}"/><circle cx="${x - 9}" cy="${y - 11}" r="12" fill="${Hi}" opacity=".45"/>`;
      return s;
    }
    case 'ponytail': return `<path d="M -100,-10 C -110,-116 -56,-156 2,-154 C 62,-152 112,-116 100,-10 C 96,30 70,60 0,64 C -70,60 -96,30 -100,-10 Z" fill="${H}"/>
      <circle cx="0" cy="-60" r="14" fill="${shade(H, -0.3)}"/><path d="M -20,-60 C -40,20 -10,110 10,170 C 30,110 40,30 20,-60 Z" fill="${H}"/>
      <path d="M -8,-40 C -14,20 0,90 8,140" stroke="${Hi}" stroke-width="6" fill="none" opacity=".5"/>`;
    case 'long': return `<path d="M -106,-20 C -114,-120 -58,-158 2,-156 C 64,-154 116,-120 106,-20 C 112,70 126,160 110,230 C 40,244 -40,244 -110,230 C -126,160 -112,70 -106,-20 Z" fill="${H}"/>
      <path d="M -40,-120 C -50,0 -46,120 -40,220 M 30,-120 C 40,0 38,120 30,220" stroke="${Hi}" stroke-width="5" fill="none" opacity=".4"/>`;
    case 'bob': return `<path d="M -108,-20 C -116,-120 -58,-158 2,-156 C 64,-154 118,-120 108,-20 C 114,40 114,80 104,100 C 40,112 -40,112 -104,100 C -114,80 -114,40 -108,-20 Z" fill="${H}"/>
      <path d="M -50,-130 C -20,-60 -20,40 -30,96" stroke="${Hi}" stroke-width="5" fill="none" opacity=".4"/>`;
    default: return `<path d="M -100,-10 C -110,-116 -56,-156 2,-154 C 62,-152 110,-116 100,-10 C 96,26 74,52 0,56 C -74,52 -96,26 -100,-10 Z" fill="${H}"/>
      <path d="M -50,-120 C -20,-136 30,-134 60,-114" stroke="${Hi}" stroke-width="7" fill="none" opacity=".4" stroke-linecap="round"/>`;
  }
}

const DEFAULT_POSE = { view: 'front', tilt: 0, yaw: 0, nod: 0, lean: 0, bodyTurn: 0, lookX: 0, lookY: 0, blink: 0, lid: null,
  browL: 0, browR: 0, browAng: 0, open: 0, wide: 0, round: 0, smile: 0.25, squint: 0, sweat: 0, blush: 0.16,
  arms: 'none', armT: 0, breathe: 0, ipadImg: null };

// ---------------------------------------------------------------- mouth geometry
function mouthPaths(p) {
  const open = clamp(p.open), round = clamp(p.round), wide = clamp(p.wide);
  const w = 46 + 18 * wide - 16 * round + 6 * Math.max(0, p.smile);
  const h = 2 + 40 * open * (1 - 0.15 * wide);
  const cy = -p.smile * 9; // corners up when smiling
  const L = -w / 2, Rr = w / 2;
  if (h < 4) {
    const line = `M ${L},${cy} C ${L * 0.4},${cy + 7 + p.smile * 8} ${Rr * 0.4},${cy + 7 + p.smile * 8} ${Rr},${cy}`;
    return { fill: '', clip: '', line, low: `M ${L * 0.45},${cy + 13 + p.smile * 7} C ${L * 0.1},${cy + 16 + p.smile * 7} ${Rr * 0.1},${cy + 16 + p.smile * 7} ${Rr * 0.45},${cy + 13 + p.smile * 7}`, h };
  }
  const top = -h * 0.28 + p.smile * 3, bot = h * 1.05 + p.smile * 4;
  const rw = round * w * 0.12;
  const fill = `M ${L},${cy} C ${L * 0.55 + rw},${top - 2} ${Rr * 0.55 - rw},${top - 2} ${Rr},${cy} C ${Rr * 0.7 - rw},${bot} ${L * 0.7 + rw},${bot} ${L},${cy} Z`;
  return { fill, clip: fill, line: `M ${L},${cy} C ${L * 0.55 + rw},${top - 2} ${Rr * 0.55 - rw},${top - 2} ${Rr},${cy}`, low: `M ${L * 0.5},${bot * 0.92 + 6} C ${L * 0.15},${bot + 9} ${Rr * 0.15},${bot + 9} ${Rr * 0.5},${bot * 0.92 + 6}`, h, top, bot };
}

// ---------------------------------------------------------------- arms
// Arm poses are drawn in torso space. 'desk' = forearms forward onto desk (front view: elbows out, hands low);
// 'hold' = holding an iPad in front of the chest (back of iPad to camera); 'shout' = hands up, holding iPad facing camera.
function armsMarkup(R, p) {
  const c = R.c, sl = c.top, slSh = c.topSh, sk = c.skin;
  const sleeve = (d, w = 58) => `<path d="${d}" stroke="${slSh}" stroke-width="${w + 4}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${sl}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  const hand = (x, y, r = 25, rot = 0) => `<g transform="translate(${x},${y}) rotate(${rot})"><ellipse cx="0" cy="0" rx="${r}" ry="${r * 1.12}" fill="${sk}"/><path d="M ${-r * 0.7},${-r * 0.4} C ${-r * 0.2},${-r * 0.75} ${r * 0.3},${-r * 0.75} ${r * 0.75},${-r * 0.35}" stroke="${c.skinSh}" stroke-width="3" fill="none" opacity=".5"/></g>`;
  if (p.arms === 'desk') {
    return sleeve(`M -150,90 C -190,190 -170,280 -110,318`) + sleeve(`M 150,90 C 190,190 170,280 110,318`) + hand(-92, 322, 24, 20) + hand(92, 322, 24, -20);
  }
  if (p.arms === 'hold' || p.arms === 'holdlow') {
    const y = p.arms === 'holdlow' ? 330 : 250 - 30 * p.armT;
    const iw = 300, ih = 210;
    return sleeve(`M -150,90 C -200,180 -190,${y + 20} -150,${y + 40}`) + sleeve(`M 150,90 C 200,180 190,${y + 20} 150,${y + 40}`) +
      `<g transform="translate(0,${y})"><rect x="${-iw / 2}" y="${-ih / 2}" width="${iw}" height="${ih}" rx="22" fill="#2f3440"/><rect x="${-iw / 2 + 4}" y="${-ih / 2 + 4}" width="${iw - 8}" height="${ih - 8}" rx="19" fill="url(#ipadBack)"/>
       <circle cx="${-iw / 2 + 30}" cy="${-ih / 2 + 30}" r="11" fill="#1a1d24"/><circle cx="${-iw / 2 + 30}" cy="${-ih / 2 + 30}" r="5" fill="#2f3a52"/>
       <rect x="${-iw / 2}" y="${-ih / 2}" width="${iw}" height="${ih}" rx="22" fill="none" stroke="#5a6170" stroke-width="3"/></g>` +
      hand(-150, y + 30, 27, 30) + hand(150, y + 30, 27, -30);
  }
  if (p.arms === 'shout') { // holds his iPad up, screen to the camera
    const y = 270 - 40 * p.armT, iw = 250, ih = 350;
    const scr = p.ipadImg || 'assets/pdfview.png';
    return sleeve(`M -150,90 C -230,170 -220,${y} -165,${y}`) + sleeve(`M 150,90 C 230,170 220,${y} 165,${y}`) +
      `<g transform="translate(0,${y - 40}) rotate(${-3 + 2 * p.armT})"><rect x="${-iw / 2 - 14}" y="${-ih / 2 - 14}" width="${iw + 28}" height="${ih + 28}" rx="30" fill="#16181d"/>
       <clipPath id="${R.c._id}-scr"><rect x="${-iw / 2}" y="${-ih / 2}" width="${iw}" height="${ih}" rx="14"/></clipPath>
       <image href="${scr}" x="${-iw / 2}" y="${-ih / 2}" width="${iw}" height="${ih}" preserveAspectRatio="xMidYMin slice" clip-path="url(#${R.c._id}-scr)"/>
       <rect x="${-iw / 2}" y="${-ih / 2}" width="${iw}" height="${ih}" rx="14" fill="url(#scrGlare)"/></g>` +
      hand(-162, y - 10, 28, 10) + hand(162, y - 10, 28, -10);
  }
  if (p.arms === 'show') { // turning the iPad towards the neighbour (screen left), seen at an angle
    const scr = p.ipadImg || 'assets/write.png';
    return sleeve(`M -150,90 C -190,190 -160,280 -120,300`) + sleeve(`M 150,90 C 200,190 180,280 80,300`) +
      `<g transform="translate(-40,250) matrix(0.62,-0.08,0,1,0,0)"><rect x="-164" y="-224" width="328" height="448" rx="30" fill="#16181d"/>
       <clipPath id="${R.c._id}-scr2"><rect x="-150" y="-210" width="300" height="420" rx="14"/></clipPath>
       <image href="${scr}" x="-150" y="-210" width="300" height="420" preserveAspectRatio="xMidYMin slice" clip-path="url(#${R.c._id}-scr2)"/>
       <rect x="-150" y="-210" width="300" height="420" rx="14" fill="url(#scrGlare)"/></g>` +
      hand(-130, 330, 26, 10) + hand(70, 320, 26, -10);
  }
  if (p.arms === 'stretch') { // relaxed: arms up and back
    const k = p.armT;
    return sleeve(`M -150,90 C ${-200 - 30 * k},${60 - 120 * k} ${-210 - 10 * k},${40 - 260 * k} ${-170 + 40 * k},${60 - 380 * k}`) +
      sleeve(`M 150,90 C ${200 + 30 * k},${60 - 120 * k} ${210 + 10 * k},${40 - 260 * k} ${170 - 40 * k},${60 - 380 * k}`) +
      hand(-170 + 40 * k, 60 - 380 * k - 20, 25, 0) + hand(170 - 40 * k, 60 - 380 * k - 20, 25, 0);
  }
  if (p.arms === 'reach') { // reaching forward into a bag / pulling out iPad
    const k = p.armT;
    return sleeve(`M -150,90 C -190,190 -170,280 -110,318`) + sleeve(`M 150,90 C ${210 + 20 * k},${180 - 40 * k} ${220},${260 - 80 * k} ${190},${300 - 110 * k}`) + hand(-92, 322, 24, 20) + hand(190, 300 - 110 * k, 26, -10);
  }
  return '';
}
function backArmsMarkup(R, p) {
  const c = R.c;
  const sleeve = (d, w = 58) => `<path d="${d}" stroke="${c.topSh}" stroke-width="${w + 4}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${c.top}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  return sleeve('M -150,90 C -200,170 -196,260 -150,300') + sleeve('M 150,90 C 200,170 196,260 150,300');
}

// ---------------------------------------------------------------- pose application
function poseChar(R, np) {
  const p = Object.assign({}, DEFAULT_POSE, np);
  const old = R.pose; R.pose = p;
  const isBack = p.view === 'back';
  R.front.style.display = isBack ? 'none' : '';
  R.back.style.display = isBack ? '' : 'none';
  const br = 1 + 0.006 * Math.sin(p.breathe);
  const bodyT = `translate(${p.lean * 40},${-3 * Math.sin(p.breathe)}) scale(${1 + p.bodyTurn * -0.06},${br})`;
  if (isBack) {
    R.bbody.setAttribute('transform', bodyT);
    R.bhead.setAttribute('transform', `translate(${p.lean * 60 + p.yaw * -10},${-150 + p.nod}) rotate(${p.tilt})`);
    if (old.arms !== p.arms || old.view !== p.view) R.barms.innerHTML = p.arms !== 'none' ? backArmsMarkup(R, p) : '';
    return;
  }
  R.body.setAttribute('transform', bodyT);
  R.head.setAttribute('transform', `translate(${p.lean * 60 + p.yaw * 6},${-150 + p.nod}) rotate(${p.tilt})`);
  const yaw = clamp(p.yaw, -1, 1);
  R.feat.setAttribute('transform', `translate(${yaw * 20},${p.lookY * 1.5})`);
  R.hairfront.setAttribute('transform', `translate(${yaw * 9},0)`);
  R.hairback.setAttribute('transform', `translate(${p.lean * 60 + p.yaw * -4},${-150 + p.nod * 0.8}) rotate(${p.tilt})`);
  R.earL.forEach((e) => e.setAttribute('transform', `translate(${yaw > 0 ? yaw * 16 : yaw * 6},0)`));
  R.earR.forEach((e) => e.setAttribute('transform', `translate(${yaw < 0 ? yaw * 16 : yaw * 6},0)`));
  R.nose.setAttribute('transform', `translate(${yaw * 10},0)`); R.noseSh.setAttribute('transform', `translate(${yaw * 10},0)`);
  const px = clamp(p.lookX, -1, 1) * 6, py = clamp(p.lookY, -1, 1) * 6;
  R.pupils.forEach((e) => e.setAttribute('transform', `translate(${px},${py})`));
  const lidBase = p.lid != null ? p.lid : (R.c.lid || 0);
  const lidAmt = clamp(lidBase + (1 - lidBase) * p.blink + Math.max(0, p.lookY) * 0.25);
  R.lids.forEach((e) => e.setAttribute('height', 6 + lidAmt * 40));
  R.lashes.forEach((e) => e.setAttribute('transform', `translate(0,${lidAmt * 36})scale(1,${1 - lidAmt * 1.6})`));
  const sq = clamp(p.squint + Math.max(0, p.smile) * 0.15);
  R.llids.forEach((e) => e.setAttribute('y', 22 - sq * 14));
  R.brows.forEach((e, i) => {
    const side = i === 0 ? -1 : 1; const raise = i === 0 ? p.browL : p.browR;
    e.setAttribute('transform', `translate(${side * 38},${-46 - raise * 10 + lidAmt * 4}) rotate(${side * p.browAng * 14})`);
  });
  const m = mouthPaths(p);
  R.mfill.setAttribute('d', m.fill); R.mclip.setAttribute('d', m.clip || 'M0,0Z'); R.mline.setAttribute('d', m.line); R.lowlip.setAttribute('d', m.low);
  if (m.top != null) { R.teeth.setAttribute('y', m.top - 6); R.tongue.setAttribute('cy', m.bot - 6); }
  R.sweat.setAttribute('opacity', p.sweat);
  R.blush.forEach((e) => e.setAttribute('opacity', p.blush));
  if (old.arms !== p.arms || old.armT !== p.armT || old.view !== p.view || R._armsDirty) { R.arms.innerHTML = armsMarkup(R, p); R._armsDirty = false; }
}

// Mouth shape from a lip-sync sample {a: amplitude 0..1, r: roundness 0..1}
function lipPose(s, gain = 1) {
  if (!s) return { open: 0 };
  const a = clamp(s.a * gain);
  return { open: Math.pow(a, 0.8), round: s.r * a, wide: (1 - s.r) * 0.4 * a };
}
