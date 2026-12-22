"""Goldene Ziffern für Serien und den Münz-Multiplikator: weiche Stränge mit dunklem Rand, wie Folienballons.

  FIGUR_TMP=<ordner> python ziffern.py      schreibt src/game/assets/figuren/ziffern.fig
"""
import json
import os
import subprocess
import sys

import numpy as np
from skimage.measure import marching_cubes

import formen as F
from formen import Figure, euler, UNION

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src', 'game', 'assets', 'figuren', 'ziffern.fig')
TMP = os.path.join(os.environ.get('FIGUR_TMP', '/tmp/figuren'), 'ziffern')
R = 0.112  # halbe Strichbreite
FACE = euler(90, 0, 0)  # Ring in die Bildebene drehen

# Striche: L = gerade, Q = Bogen über einen Stützpunkt, O = Ring (Mitte, Halbachsen)
T = 0.388
GLYPHS = {
    '0': [('O', (0, 0), (0.222, T))],
    '1': [('L', (0.05, -T), (0.05, T)), ('Q', (-0.17, 0.20), (-0.02, 0.27), (0.05, T))],
    '2': [('Q', (-0.215, 0.18), (-0.205, T), (0.0, T)), ('Q', (0.0, T), (0.222, T), (0.222, 0.165)), ('Q', (0.222, 0.165), (0.222, 0.01), (-0.205, -T)), ('L', (-0.205, -T), (0.235, -T))],
    '3': [('Q', (-0.205, 0.255), (-0.165, T), (0.0, T)), ('Q', (0.0, T), (0.205, T), (0.205, 0.215)), ('Q', (0.205, 0.215), (0.205, 0.035), (-0.03, 0.035)), ('Q', (-0.03, 0.035), (0.23, 0.035), (0.23, -0.175)), ('Q', (0.23, -0.175), (0.23, -T), (0.0, -T)), ('Q', (0.0, -T), (-0.185, -T), (-0.225, -0.235))],
    '4': [('L', (0.085, T), (-0.24, -0.13)), ('L', (-0.24, -0.13), (0.265, -0.13)), ('L', (0.105, 0.36), (0.105, -T))],
    '5': [('L', (0.205, T), (-0.165, T)), ('L', (-0.165, T), (-0.195, 0.03)), ('Q', (-0.195, 0.03), (-0.09, 0.115), (0.02, 0.115)), ('Q', (0.02, 0.115), (0.232, 0.105), (0.232, -0.13)), ('Q', (0.232, -0.13), (0.232, -T), (0.0, -T)), ('Q', (0.0, -T), (-0.165, -T), (-0.222, -0.255))],
    '6': [('O', (0, -0.148), (0.226, 0.240)), ('Q', (0.13, T), (-0.226, 0.29), (-0.226, -0.13))],
    '7': [('L', (-0.215, T), (0.215, T)), ('Q', (0.215, T), (0.01, 0.04), (-0.075, -T))],
    '8': [('O', (0, 0.203), (0.188, 0.185)), ('O', (0, -0.165), (0.226, 0.223))],
    '9': [('O', (0, 0.148), (0.226, 0.240)), ('Q', (-0.13, -T), (0.226, -0.29), (0.226, 0.13))],
    '×': [('L', (-0.17, -0.17), (0.17, 0.17)), ('L', (-0.17, 0.17), (0.17, -0.17))],
}


def strokes(p, items, r, depth, z):
    for i, s in enumerate(items):
        k = 0.018 if i else 0.0
        v = lambda q: (q[0], q[1], z)
        if s[0] == 'O':
            p.torus((*s[1], z), s[2][0], s[2][1], r, depth, k, FACE)
        elif s[0] == 'L':
            a, b = np.array(v(s[1])), np.array(v(s[2]))
            m = (a + b) / 2
            p.bez(a, m, b, r, r, r, k, r / depth, (0, 0, 1))
        else:
            p.bez(v(s[1]), v(s[2]), v(s[3]), r, r, r, k, r / depth, (0, 0, 1))


def main():
    os.makedirs(TMP, exist_ok=True)
    vtx, idx, glyphs = [], [], {}
    count = first = 0
    for ch, items in GLYPHS.items():
        part = {}
        for kind, (r, depth, z, tri) in enumerate(((R, 0.105, 0.0, 1300), (R + 0.043, 0.085, -0.055, 700))):
            f = Figure(ch)
            p = f.part('z', 0xffffff)
            strokes(p, items, r, depth, z)
            s = F.finalize(f.compile())
            h = 0.0085
            lo = s.lo - 0.05
            n = np.array([(int(v) // 8 + 1) * 8 for v in np.ceil((s.hi + 0.05 - lo) / h)])
            V, T_, _, _ = marching_cubes(F.volume(*s.a, lo, h, n, 8, np.full((n // 8 + 1), 2, np.uint8)), 0.0)
            V = (V * h + lo).astype(np.float64)
            N = np.empty_like(V)
            o = np.zeros(3)
            for i, q in enumerate(V):
                F.gradient(*s.a, *q, 0.004, False, o)
                N[i] = o
            fn = np.cross(V[T_[:, 1]] - V[T_[:, 0]], V[T_[:, 2]] - V[T_[:, 0]])
            if ((fn * N[T_[:, 0]]).sum(1) > 0).mean() < 0.5:
                T_ = T_[:, ::-1]
            V.astype(np.float32).tofile(f'{TMP}/roh.pos'), N.astype(np.float32).tofile(f'{TMP}/roh.att')
            T_.astype(np.uint32).tofile(f'{TMP}/roh.idx'), np.array([0.12] * 3, np.float32).tofile(f'{TMP}/roh.wgt')
            subprocess.run(['node', f'{HERE}/netz.mjs', 'einfach', TMP, str(tri)], check=True, capture_output=True)
            keep = np.fromfile(f'{TMP}/netz.keep', np.uint32)
            t = np.fromfile(f'{TMP}/netz.idx', np.uint32)
            vtx.append(np.concatenate([V[keep], N[keep], np.full((len(keep), 1), kind)], 1))
            idx.append(t + count)
            count += len(keep)
            part[kind] = len(t)
        glyphs[ch] = [first, sum(part.values()), round(float(max(abs(vtx[-1][:, 0]).max(), 0.1)), 4)]
        first += sum(part.values())
        print(ch, part)
    A = np.concatenate(vtx)
    lo, hi = A[:, :3].min(0), A[:, :3].max(0)
    scale = float((hi - lo).max())
    vt = np.zeros(len(A), np.dtype([('p', '<u2', 4), ('n', 'i1', 4), ('u', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)]))
    vt['p'][:, :3] = np.round((A[:, :3] - lo) / scale * 65535)
    vt['n'][:, :3] = np.round(A[:, 3:6] * 127)
    vt['j'][:, 0] = A[:, 6]
    vt.tofile(f'{TMP}/fertig.vtx')
    np.concatenate(idx).astype(np.uint32).tofile(f'{TMP}/fertig.idx')
    json.dump({'name': 'ziffern', 'lo': [round(float(v), 6) for v in lo], 'scale': round(scale, 6), 'glyphs': glyphs}, open(f'{TMP}/kopf.json', 'w'))
    print(subprocess.run(['node', f'{HERE}/netz.mjs', 'packen', TMP, OUT], check=True, capture_output=True, text=True).stdout)


main()
