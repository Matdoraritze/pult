# Schritt 5
# Packt die geprüften Aufnahmen: MP3 (mono, 22,05 kHz, 32 kbit/s), je 32 Wörter eine Datei, dazu das Verzeichnis.
# Aufruf: paket.py <Zielordner> <aufnahmen.json>  – aufnahmen.json: [[npz-Datei, Wortliste.json], …], frühere gewinnen
import sys, json, os, glob, numpy as np, lameenc
ziel, plan = sys.argv[1], json.load(open(sys.argv[2])); JE = 32
WEG = {'bullshit', 'crap', 'damn', 'to damn', 'to piss'}  # gehört in keine Lern-App
key = lambda s: ' '.join(s.lower().replace('’', "'").replace('.', '').replace('!', '').replace('?', '').split())
def mp3(a):
    e = lameenc.Encoder(); e.set_bit_rate(32); e.set_in_sample_rate(22050); e.set_channels(1); e.set_quality(2); e.silence()
    return bytes(e.encode((np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()) + e.flush())
wort = {}
for npz, liste in plan:
    W = json.load(open(liste))['woerter']; d = np.load(npz)
    for i in sorted(d.files, key=int):
        k = key(W[int(i)])
        if '|' in k or k in wort or k in WEG: continue
        wort[k] = mp3(d[i])
# Reihenfolge der Wortlisten: Startliste, Schulwortschatz, dann nach Häufigkeit, zuletzt die Verben mit „to“
platz = {}
for l in ('liste.json', 'liste_x.json'):
    for w in json.load(open(l))['woerter']: platz.setdefault(key(w), len(platz))
reihe = sorted(wort, key=lambda k: platz[k])
os.makedirs(ziel, exist_ok=True)
for f in glob.glob(ziel + '/*.bin'): os.remove(f)
words, sizes = [], []
for n in range(0, len(reihe), JE):
    g = reihe[n:n + JE]; words.append('|'.join(g)); sizes.append([len(wort[k]) for k in g])
    open(f'{ziel}/{n // JE:03d}.bin', 'wb').write(b''.join(wort[k] for k in g))
json.dump({'words': words, 'sizes': sizes}, open(ziel + '/verzeichnis.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(reihe), 'Aufnahmen,', len(words), 'Pakete,', sum(map(sum, sizes)) // 1024, 'KB')
