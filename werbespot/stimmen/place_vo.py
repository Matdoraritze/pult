"""Cut the chosen takes into lines, place them on the timeline, write vo.wav + timing/lipsync/captions JS.
usage: place_vo.py asr.json choice.json out_dir"""
import sys, json, re, difflib, os
import numpy as np, soundfile as sf
from scipy import signal

SR = 48000; FPS = 30
asr = json.load(open(sys.argv[1])); choice = json.load(open(sys.argv[2])); OUT = sys.argv[3]
os.makedirs(OUT, exist_ok=True)

LINUS = [
    ('L1a', 'Kein Problem.'),
    ('L1b', 'Ich hab deine Handschrift Punkt com.'),
    ('L2', 'Einmal meine Buchstaben gezeichnet.'),
    ('L3', 'Arbeitsblatt rein, Antworten eintippen, und jede Antwort landet in meiner Handschrift unter der richtigen Aufgabe.'),
    ('L4', 'Druckschrift oder Schreibschrift, Füller oder Kuli. Alles einstellbar.'),
    ('L5', 'Sogar Mindmaps, Zeitstrahlen und Tabellen.'),
    ('L6', 'Und dann als PDF, oder radierbar in GoodNotes.'),
    ('L7', 'Deine Handschrift Punkt com.'),
    ('L8', 'Deine Aufgaben. Deine Handschrift. Einfacher.'),
]
OTHERS = {'J1': ('jonas', 'Linus! In zwei Minuten müssen wir unser Arbeitsblatt abgeben!'), 'J2': ('jonas', 'Zwei Minuten? Locker.'),
          'M1': ('mia', 'Warte mal, was ist das denn?'), 'B1': ('ben', 'Zeig mal her!')}
SPK = {k: v[0] for k, v in OTHERS.items()}; SPK.update({k: 'linus' for k, _ in LINUS})

def norm(w): return re.sub(r'[^a-zäöüß0-9]', '', w.lower())
def load(f):
    x, sr = sf.read(f); x = x.mean(1) if x.ndim > 1 else x
    if sr != SR: x = signal.resample_poly(x, SR, sr)
    return x.astype(np.float64)

def align(exp_words, asr_words):
    """map expected words to (t0,t1) using ASR words; interpolate gaps."""
    a = [norm(w[0]) for w in asr_words]; e = [norm(w) for w in exp_words]
    sm = difflib.SequenceMatcher(a=e, b=a, autojunk=False)
    times = [None] * len(e)
    for bl in sm.get_matching_blocks():
        for k in range(bl.size): times[bl.a + k] = (asr_words[bl.b + k][1], asr_words[bl.b + k][2])
    # fuzzy fill: unmatched expected word -> best similar ASR word in the gap
    for i in range(len(e)):
        if times[i] is None:
            prev = next((times[j] for j in range(i - 1, -1, -1) if times[j]), None)
            nxt = next((times[j] for j in range(i + 1, len(e)) if times[j]), None)
            lo = prev[1] if prev else 0; hi = nxt[0] if nxt else lo + 0.4
            cands = [(difflib.SequenceMatcher(a=e[i], b=norm(w[0])).ratio(), w) for w in asr_words if w[1] >= lo - 0.05 and w[2] <= hi + 0.05]
            cands = [c for c in cands if c[0] > 0.5]
            if cands: w = max(cands, key=lambda c: c[0])[1]; times[i] = (w[1], w[2])
    for i in range(len(e)):
        if times[i] is None:
            prev = next(((j, times[j]) for j in range(i - 1, -1, -1) if times[j]), None)
            nxt = next(((j, times[j]) for j in range(i + 1, len(e)) if times[j]), None)
            if prev and nxt:
                k = (i - prev[0]) / (nxt[0] - prev[0]); t = prev[1][1] + (nxt[1][0] - prev[1][1]) * k
                times[i] = (t, t + 0.2)
            elif prev: times[i] = (prev[1][1] + 0.05, prev[1][1] + 0.3)
            else: times[i] = (nxt[1][0] - 0.3, nxt[1][0] - 0.05)
    matched = sum(1 for bl in sm.get_matching_blocks() for _ in range(bl.size))
    return times, matched / max(1, len(e))

def energy_bounds(x, t0, t1, pad0=0.06, pad1=0.12):
    """refine segment [t0,t1] to speech onset/offset using energy, searching a little outward."""
    fr = int(0.005 * SR); n = len(x) // fr
    db = 20 * np.log10(np.array([np.sqrt(np.mean(x[i * fr:(i + 1) * fr] ** 2)) + 1e-9 for i in range(n)]))
    ref = np.percentile(db, 97); thr = ref - 38
    i0 = int(max(0, t0 - 0.18) / 0.005); i1 = int(min(len(x) / SR, t1 + 0.35) / 0.005)
    a = int(t0 / 0.005)
    while a > i0 and db[a - 1] > thr: a -= 1
    b = int(t1 / 0.005)
    while b < min(i1, n - 1) and db[b] > thr: b += 1
    return max(0, a * 0.005 - pad0), min(len(x) / SR, b * 0.005 + pad1)

def cut(x, a, b, fade=0.012):
    y = x[int(a * SR):int(b * SR)].copy(); f = int(fade * SR)
    if len(y) > 2 * f: y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y

segs = {}  # key -> dict(audio, words[(w,t0,t1)] relative to segment start)
# Linus: one take, split into lines
lf = choice['linus']; lx = load(lf); lw = asr[lf]['words']
allw = [w for _, s in LINUS for w in s.split()]
times, score = align(allw, lw)
print('linus align score', round(score, 3))
k = 0
for key, s in LINUS:
    ws = s.split(); tt = times[k:k + len(ws)]; k += len(ws)
    a, b = energy_bounds(lx, tt[0][0], tt[-1][1])
    # never cut into the neighbouring line
    segs[key] = {'audio': cut(lx, a, b), 'words': [(w, t0 - a, t1 - a) for w, (t0, t1) in zip(ws, tt)], 'src': (a, b)}
for key, (spk, s) in OTHERS.items():
    f = choice[key]; x = load(f); ws = s.split(); tt, sc = align(ws, asr[f]['words'])
    a, b = energy_bounds(x, tt[0][0], tt[-1][1], 0.05, 0.15)
    segs[key] = {'audio': cut(x, a, b), 'words': [(w, t0 - a, t1 - a) for w, (t0, t1) in zip(ws, tt)], 'src': (a, b)}
    print(key, f.split('/')[-1], 'score', round(sc, 2), 'dur', round(b - a, 2))
def tighten(y, words, k=0.22, base=0.08, mx=0.26, minrun=0.16):
    """shrink internal pauses (prop. to their length), remap word times (adapted from the earlier spot's post.py)."""
    fr = int(.01 * SR); nfr = len(y) // fr
    db = 20 * np.log10(np.array([np.sqrt(np.mean(y[i * fr:(i + 1) * fr] ** 2)) + 1e-9 for i in range(nfr)]))
    sil = db < np.percentile(db, 97) - 36
    runs = []; i = 0
    while i < nfr:
        if sil[i]:
            j = i
            while j < nfr and sil[j]: j += 1
            if (j - i) * .01 >= minrun and i > 3 and j < nfr - 3: runs.append((i * fr, j * fr))
            i = j
        else: i += 1
    cuts = []  # (start, end) removed regions in samples
    for a, b in runs:
        gap = (b - a) / SR; keep = min(gap, base + k * gap, mx)
        c0 = a + int(keep * SR / 2); c1 = b - int(keep * SR / 2)
        if c1 > c0: cuts.append((c0, c1))
    xf = int(.008 * SR); out = []; cur = 0
    for c0, c1 in cuts: out.append(y[cur:c0]); cur = c1
    out.append(y[cur:]); z = out[0]
    for pc in out[1:]:
        f = np.linspace(1, 0, xf); z = np.concatenate([z[:-xf], z[-xf:] * f + pc[:xf] * (1 - f), pc[xf:]])
    def remap(t):
        s_ = int(t * SR); rem = 0
        for c0, c1 in cuts:
            if s_ >= c1: rem += (c1 - c0) - xf
            elif s_ > c0: rem += (s_ - c0)
        return (s_ - rem) / SR
    return z, [(w, remap(a), remap(b)) for w, a, b in words]
for key in segs:
    if SPK[key] == 'linus':
        before = len(segs[key]['audio']) / SR
        segs[key]['audio'], segs[key]['words'] = tighten(segs[key]['audio'], segs[key]['words'])
        print('tighten', key, round(before, 2), '->', round(len(segs[key]['audio']) / SR, 2))
import subprocess, tempfile
TEMPO = {'L2': 1.15, 'L3': 1.15, 'L4': 1.15, 'L5': 1.15, 'L6': 1.15, 'L7': 1.06, 'L8': 1.06}
for key, tp in TEMPO.items():
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/i.wav', segs[key]['audio'].astype(np.float32), SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', d + '/i.wav', '-af', f'rubberband=tempo={tp}:pitchq=quality:transients=crisp:formant=preserved', d + '/o.wav'], check=True)
        y, _ = sf.read(d + '/o.wav')
    segs[key]['audio'] = y; segs[key]['words'] = [(w, a / tp, b / tp) for w, a, b in segs[key]['words']]
for key in segs: segs[key]['dur'] = len(segs[key]['audio']) / SR
for key, _ in LINUS: print(key, round(segs[key]['dur'], 2), segs[key]['words'][0][0], '...', segs[key]['words'][-1][0])

# ---------------------------------------------------------------- placement
T = {}
def put(key, t):
    T[key] = round(t, 3); T[key + '_e'] = round(t + segs[key]['dur'], 3)
    return T[key + '_e']
e = put('J1', 0.15)
e = put('L1a', e + 0.32)
e = put('L1b', e + 0.2)
F0 = e + 0.62 + 1.4
e = put('L2', F0 + 0.45)
e = put('L3', e + 0.5)
e = put('L4', e + 0.72)
e = put('L5', e + 0.35)
e = put('L6', e + 0.35)
e = put('M1', e + 0.6)
e = put('L7', e + 0.3)
e = put('B1', e + 0.6)
e = put('J2', e + 1.0 + 3.1 + 0.3)
bell = e + 0.45; endIn = bell + 3.0
T['endIn'] = round(endIn, 3)
e = put('L8', endIn + 0.8)
END = max(e + 1.6, endIn + 4.0)
T['bell_audio'] = round(bell, 3); T['END'] = round(END, 3)
def wstart(key, idx): return round(T[key] + segs[key]['words'][idx][1], 3)
def wend(key, idx): return round(T[key] + segs[key]['words'][idx][2], 3)
T['J1_w1e'] = wend('J1', 0); T['J1_zwei'] = wstart('J1', 2)
T['L1b_dhc'] = wstart('L1b', 2)
T['L5_mind'] = wstart('L5', 1); T['L5_zeit'] = wstart('L5', 2); T['L5_tab'] = wstart('L5', 4)
T['L6_pdf'] = wstart('L6', 3); T['L6_gn'] = wstart('L6', 7); T['L6_rad'] = wstart('L6', 5)
T['L8_w1'] = wstart('L8', 0); T['L8_w2'] = wstart('L8', 2); T['L8_w3'] = wstart('L8', 4)
T['L4_schreib'] = wstart('L4', 2); T['L4_fueller'] = wstart('L4', 3); T['L4_kuli'] = wstart('L4', 5); T['L4_alles'] = wstart('L4', 6)
T['L3_antw'] = wstart('L3', 2); T['L3_jede'] = wstart('L3', 5)
print('END', END)

N = int((END + 0.5) * SR)
vo = np.zeros(N)
for key in segs:
    i = int(T[key] * SR); y = segs[key]['audio']; vo[i:i + len(y)] += y
sf.write(os.path.join(OUT, 'vo.wav'), vo.astype(np.float32), SR, subtype='FLOAT')

# ---------------------------------------------------------------- lip sync per character
nf = int(END * FPS) + 2
LS = {}
sos_lo = signal.butter(2, [250, 1000], 'band', fs=SR, output='sos'); sos_hi = signal.butter(2, [1400, 3800], 'band', fs=SR, output='sos')
for spk in ['linus', 'jonas', 'mia', 'ben']:
    tr = np.zeros(N)
    for key in segs:
        if SPK[key] == spk: i = int(T[key] * SR); y = segs[key]['audio']; tr[i:i + len(y)] += y
    lo = signal.sosfilt(sos_lo, tr); hi = signal.sosfilt(sos_hi, tr)
    hop = SR // FPS; a = np.zeros(nf); r = np.zeros(nf)
    for f in range(nf):
        c = int((f + 1.0) * hop)  # 1 frame lead: mouth opens slightly before the sound
        s0, s1 = max(0, c - hop), min(N, c + hop)
        if s1 <= s0: continue
        a[f] = np.sqrt(np.mean(tr[s0:s1] ** 2)); el = np.mean(lo[s0:s1] ** 2); eh = np.mean(hi[s0:s1] ** 2)
        r[f] = np.clip((el / (el + eh + 1e-12) - 0.72) * 4, 0, 1)
    if a.max() > 0:
        ref = np.percentile(a[a > a.max() * 0.05], 90); a = np.clip(a / ref, 0, 1.2)
        a = np.where(a < 0.08, 0, a)
        a = np.convolve(a, [0.25, 0.5, 0.25], 'same')
    LS[spk] = {'a': [round(float(v), 3) for v in a], 'r': [round(float(v), 2) for v in r]}

# ---------------------------------------------------------------- captions
def disp(words):
    out = []; i = 0
    while i < len(words):
        w = words[i]
        if i + 3 < len(words) and norm(words[i][0]) == 'deine' and norm(words[i + 1][0]) == 'handschrift' and norm(words[i + 2][0]) == 'punkt':
            last = words[i + 3]; tail = '.' if last[0].endswith('.') else ''
            out.append(['deinehandschrift.com' + tail, w[1], last[2]]); i += 4; continue
        out.append([w[0], w[1], w[2]]); i += 1
    return out
CAPS = []
for key in sorted(segs, key=lambda k: T[k]):
    ws = disp([(w, T[key] + a, T[key] + b) for w, a, b in segs[key]['words']])
    if key == 'L8': continue  # end card shows the slogan itself
    chunk = []
    for w in ws:
        chunk.append(w)
        brk = len(chunk) >= 4 or w[0][-1] in '.!?' or (w[0][-1] == ',' and len(chunk) >= 2)
        if brk: CAPS.append({'t0': chunk[0][1], 't1': chunk[-1][2], 'who': SPK[key], 'words': chunk}); chunk = []
    if chunk: CAPS.append({'t0': chunk[0][1], 't1': chunk[-1][2], 'who': SPK[key], 'words': chunk})
for i in range(len(CAPS) - 1):  # keep each caption until the next one starts (max 0.5 s extra)
    CAPS[i]['t1'] = round(min(CAPS[i + 1]['t0'] - 0.02, CAPS[i]['t1'] + 0.5), 3)
for c in CAPS: c['words'] = [[w, round(a, 3), round(b, 3)] for w, a, b in c['words']]

js = os.path.join(OUT, '..', 'spot2', 'data') if False else os.path.join(OUT, 'js')
os.makedirs(js, exist_ok=True)
open(os.path.join(js, 'timing.js'), 'w').write('window.T = ' + json.dumps(T) + ';\n')
open(os.path.join(js, 'lipsync.js'), 'w').write('window.LS = ' + json.dumps(LS) + ';\n')
open(os.path.join(js, 'captions.js'), 'w').write('window.CAPS = ' + json.dumps(CAPS, ensure_ascii=False) + ';\n')
json.dump(T, open(os.path.join(OUT, 'timing.json'), 'w'), indent=1)
print(json.dumps({k: T[k] for k in ['J1', 'L1b', 'L2', 'L3', 'L4', 'L6', 'M1', 'B1', 'J2', 'bell_audio', 'L8', 'END']}))
