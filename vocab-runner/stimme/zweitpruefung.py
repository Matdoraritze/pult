# Schritt 6. Zweite Prüfung der fertigen Aufnahmen mit anderen Nachbarwörtern. Schwache Wörter werden neu gesprochen und
# nur ersetzt, wenn die neue Fassung zweimal in verschiedener Umgebung verstanden wird.
# Aufruf: zweitpruefung.py <Teil> <Teile> <Ordner> <wie viele Wörter vom Anfang>
import sys, json, io, random, time, av
src = open('bau_nachlese.py').read(); src = src[:src.index('gut={}; ')]
teil, von, d, viele = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], int(sys.argv[4])
sys.argv = ['x', '0', '1', 'liste_n.json', 'z']; T, V = teil, von; exec(src)
E = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
Z = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
ORD = {1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth'}
def zahl(t):
    n = int(re.match(r'\d+', t)[0])
    if n > 99: return {100: 'hundred', 1000: 'thousand'}.get(n, t)
    if not t.isdigit(): return ORD.get(n, (E[n] if n < 20 else Z[n // 10][:-1] + 'ie') + 'th')
    return E[n] if n < 20 else Z[n // 10] + ('' if n % 10 == 0 else ' ' + E[n % 10])
norm = lambda s: re.sub(r"[^a-z' ]", ' ', re.sub(r'\d+(st|nd|rd|th)?', lambda m: zahl(m[0]), s.lower())).replace('mom', 'mum').strip()
I = json.load(open(d + '/verzeichnis.json')); alle = [(b, i, w) for b, l in enumerate(I['words']) for i, w in enumerate(l.split('|'))][:viele]
random.seed(11); random.shuffle(alle); meine = alle[T::V]
def laden(b, i):
    x = open(f'{d}/{b:03d}.bin', 'rb').read(); z = I['sizes'][b]; a = sum(z[:i]); r = av.AudioResampler('fltp', 'mono', 22050)
    return np.concatenate([f.to_ndarray()[0] for fr in av.open(io.BytesIO(x[a:a + z[i]]), format='mp3').decode(audio=0) for f in r.resample(fr)])
t = time.time(); schwach, sicher = [], []
for g in range(0, len(meine), 6):
    G = [(w, laden(b, i)) for b, i, w in meine[g:g + 6]]
    for (w, a), ok in zip(G, hoeren(G)): (sicher if ok else schwach).append((w, a))
    if g // 6 % 25 == 0: print(f'Teil {T}: {g + len(G)}/{len(meine)}, schwach {len(schwach)}, {time.time() - t:.0f}s', flush=True)
erst = len(schwach); neu = {}
for spk, ls, ns in [('cori', 1.2, .3), ('p228', 1.28, .2), ('cori', 1.4, .15), ('p228', 1.12, .35), ('cori', 1.1, .6), ('p228', 1.4, .1)]:
    def runde(L):
        ok = set()
        for g in range(0, len(L), 3):
            G = L[g:g + 3]; N = random.sample(sicher, 3); M = [N[0], G[0], N[1], *G[1:2], N[2], *G[2:3]]
            r = hoeren(M); ok |= {w for (w, _), o in zip(M, r) if o}
        return [x for x in L if x[0] in ok]
    L = [(w, syn(w, spk, ls, ns)) for w, _ in schwach if w not in neu]; L = runde(L); random.shuffle(L); L = runde(L)
    neu |= dict(L); print(f'Teil {T}: {spk} {ls}: ersetzt {len(neu)} von {erst}, {time.time() - t:.0f}s', flush=True)
json.dump({'woerter': list(neu), 'gross': []}, open(f'liste_z{T}.json', 'w')); np.savez(f'z_{T}.npz', **{str(i): a for i, a in enumerate(neu.values())})
print('FERTIG', T, len(meine), 'geprüft,', erst, 'schwach,', len(neu), 'ersetzt; bleibt:', [w for w, _ in schwach if w not in neu], flush=True)
