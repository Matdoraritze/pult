"""Figur fertig machen: Netz aus dem Abstandsfeld, vereinfachen, Gelenkgewichte, Texturen backen, Datei schreiben.

    python backen.py juna [ben …] [--dreiecke 13000] [--entwurf]
"""
import json
import math
import os
import subprocess
import sys
import time

import numpy as np
import xatlas
from numba import njit, prange
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes

import formen as F
import gelenke as G
from figuren import ALL, DANGLE

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../src/game/assets/figuren')
TMP = os.environ.get('FIGUR_TMP', '/tmp/figur')


@njit(fastmath=True, parallel=True, cache=True)
def attributes(P, idx, B, M, V, e):
    n = len(V)
    N = np.empty((n, 3), np.float32)
    I = np.empty(n, np.int32)
    for i in prange(n):
        o = np.zeros(3)
        x, y, z = V[i]
        for _ in range(3):  # Punkt genau auf die Fläche ziehen
            d, _k = F.field(P, idx, B, M, x, y, z, False, 1.0)
            F.gradient(P, idx, B, M, x, y, z, e, False, o)
            x, y, z = x - o[0] * d * 0.8, y - o[1] * d * 0.8, z - o[2] * d * 0.8
        V[i, 0], V[i, 1], V[i, 2] = x, y, z
        N[i] = o
        I[i] = F.field(P, idx, B, M, x, y, z, False, 1.0)[1]
    return N, I


@njit(fastmath=True, parallel=True, cache=True)
def raster(uv, tri, pos, nrm, size):
    """Lage und Normale je Texel"""
    A = np.zeros((size, size, 7), np.float32)
    nt = len(tri)
    # nach Zeilen aufteilen, damit nichts doppelt geschrieben wird
    bands = 64
    for b in prange(bands):
        y0b, y1b = size * b // bands, size * (b + 1) // bands
        for t in range(nt):
            i, j, k = tri[t]
            ax, ay, bx, by, cx, cy = uv[i, 0] * size, uv[i, 1] * size, uv[j, 0] * size, uv[j, 1] * size, uv[k, 0] * size, uv[k, 1] * size
            y0, y1 = max(y0b, int(min(ay, by, cy) - 1.5)), min(y1b, int(max(ay, by, cy) + 2.5))
            if y0 >= y1:
                continue
            x0, x1 = max(0, int(min(ax, bx, cx) - 1.5)), min(size, int(max(ax, bx, cx) + 2.5))
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-12:
                continue
            tol = -1.2 / max(1.0, math.sqrt(abs(den)))  # einen Texel über den Rand hinaus
            for y in range(y0, y1):
                for x in range(x0, x1):
                    px, py = x + 0.5, y + 0.5
                    u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                    v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                    w = 1 - u - v
                    m = min(u, v, w)
                    if m < tol:
                        continue
                    q = 2.0 if m >= 0 else 1.0 + m
                    if q <= A[y, x, 6]:
                        continue
                    for c in range(3):
                        A[y, x, c] = pos[i, c] * u + pos[j, c] * v + pos[k, c] * w
                        A[y, x, 3 + c] = nrm[i, c] * u + nrm[j, c] * v + nrm[k, c] * w
                    A[y, x, 6] = q
    return A


@njit(fastmath=True, parallel=True, cache=True)
def bake(P, idx, B, M, C, A, D, ao):
    h, w = A.shape[:2]
    N = np.zeros((h, w, 3), np.float32)
    S = np.zeros((h, w, 7), np.float32)
    for j in prange(h):
        o = np.zeros(3)
        s = np.zeros(6)
        for i in range(w):
            if A[j, i, 6] <= 0:
                continue
            nx, ny, nz = A[j, i, 3], A[j, i, 4], A[j, i, 5]
            l = math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9
            nx, ny, nz = nx / l, ny / l, nz / l
            x0, y0, z0 = A[j, i, 0], A[j, i, 1], A[j, i, 2]
            # von außen auf die wahre Oberfläche zugehen
            t = 0.010
            d0, _ = F.field(P, idx, B, M, x0 + nx * t, y0 + ny * t, z0 + nz * t, False, 1.0)
            while d0 < 0 and t < 0.03:
                t += 0.004
                d0, _ = F.field(P, idx, B, M, x0 + nx * t, y0 + ny * t, z0 + nz * t, False, 1.0)
            k = -1
            for _ in range(40):
                x, y, z = x0 + nx * t, y0 + ny * t, z0 + nz * t
                d, k = F.field(P, idx, B, M, x, y, z, False, 1.0)
                if abs(d) < 0.0001 or t < -0.03:
                    break
                t -= d * 0.8
            if t <= -0.03:
                x, y, z = x0, y0, z0
                d, k = F.field(P, idx, B, M, x, y, z, False, 1.0)
            F.gradient(P, idx, B, M, x, y, z, 0.0005, True, o)
            N[j, i, 0], N[j, i, 1], N[j, i, 2] = o[0], o[1], o[2]
            F.surface(P, idx[k], idx[k + 1], C[k], x, y, z, s)
            for c in range(6):
                S[j, i, c] = s[c]
            if ao and ((i | j) & 1) == 0:
                S[j, i, 6] = F.occlusion(P, idx, B, M, x, y, z, o, D)
    return N, S


def drop_cavities(V, T):
    """Hohlräume (unter der Kapuze, im Schuh …) sieht niemand: geschlossene Flächen mit umgekehrtem Volumen weglassen"""
    n = len(V)
    g = coo_matrix((np.ones(len(T) * 2, bool), (np.concatenate([T[:, 0], T[:, 1]]), np.concatenate([T[:, 1], T[:, 2]]))), (n, n))
    k, lab = connected_components(g, False)
    vol = np.bincount(lab[T[:, 0]], (V[T[:, 0]] * np.cross(V[T[:, 1]], V[T[:, 2]])).sum(1), k)
    big = np.sign(vol[np.argmax(np.abs(vol))])
    t = T[(vol * big > 1e-8)[lab[T[:, 0]]]]
    used = np.unique(t)
    m = np.zeros(n, int)
    m[used] = np.arange(len(used))
    return V[used], m[t]


def smooth_normals(V, T):
    e1, e2 = V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]
    n = np.cross(e1, e2)
    N = np.zeros_like(V)
    for c in range(3):
        a, b = V[T[:, (c + 1) % 3]] - V[T[:, c]], V[T[:, (c + 2) % 3]] - V[T[:, c]]
        w = np.arccos(np.clip((a * b).sum(1) / (np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1) + 1e-12), -1, 1))
        np.add.at(N, T[:, c], n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-15) * w[:, None])
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


def eye_mesh(fig, off):
    """Augäpfel als Kugelkappen; uv = Winkel vom Blick aus (x nach rechts der Figur, y nach oben), Kennung über den Bereich"""
    V, N, U, T = [], [], [], []
    for e, eye in enumerate(fig.eyes):
        c, r, ax = np.array(eye[:3]), eye[3], np.array(eye[4:7])
        right = F.norm(np.cross([0, 1, 0], -ax))
        up = np.cross(-ax, right)
        rings, segs = 6, 18
        start = off + len(V)
        V.append(c + ax * r), N.append(ax), U.append((0.0, 0.0))
        for i in range(1, rings + 1):
            a = 1.18 * i / rings
            for j in range(segs):
                b = 2 * math.pi * j / segs
                d = ax * math.cos(a) + (right * math.cos(b) + up * math.sin(b)) * math.sin(a)
                V.append(c + d * r), N.append(d), U.append((a * math.cos(b), a * math.sin(b)))
        for j in range(segs):
            k = (j + 1) % segs
            T.append((start, start + 1 + k, start + 1 + j))
            for i in range(rings - 1):
                a0, b0, a1, b1 = (start + 1 + i * segs + j, start + 1 + i * segs + k, start + 1 + (i + 1) * segs + j, start + 1 + (i + 1) * segs + k)
                T.extend([(a0, b0, b1), (a0, b1, a1)])
        U[-(1 + rings * segs):] = [(2.5 + e + u / 4, 0.5 + v / 4) for u, v in U[-(1 + rings * segs):]]
    T = np.array(T).reshape(-1, 3)
    V, N = np.array(V), np.array(N)
    if len(T):
        # Umlaufsinn nach außen
        a = np.cross(V[T[:, 1] - off] - V[T[:, 0] - off], V[T[:, 2] - off] - V[T[:, 0] - off])
        flip = (a * N[T[:, 0] - off]).sum(1) < 0
        T[flip] = T[flip][:, ::-1]
    return V.reshape(-1, 3), N.reshape(-1, 3), np.array(U).reshape(-1, 2), T


def srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)


def dilate(img, mask):
    i = distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[i[0], i[1]]


def half(a):
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def build(name, target, draft):
    t0 = time.time()
    log = lambda s: print(f'  {time.time() - t0:5.1f}s {s}', flush=True)
    tmp = os.path.join(TMP, name)
    os.makedirs(tmp, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    fig, J = ALL[name]()
    s = F.finalize(fig.compile())
    D = DANGLE.get(name) or DANGLE['*'](J)
    D = D(J) if callable(D) else D
    h = 0.004 if draft else 0.0028
    lo = s.lo - 0.012
    bs = 8
    n = np.array([(int(v) // bs + 1) * bs for v in np.ceil((s.hi + 0.012 - lo) / h)])
    Fb = F.blocks(*s.a, lo, h, n, bs)
    Vol = F.volume(*s.a, lo, h, n, bs, Fb)
    V, T, _, _ = marching_cubes(Vol, 0.0)
    del Vol
    T = T[:, ::-1]
    V = (V * h + lo).astype(np.float64)
    log(f'{name}: Gitter {tuple(n)}, {len(T)} Dreiecke')
    V, T = drop_cavities(V, T)
    N, I = attributes(*s.a, V, 0.0012)
    # Vorzeichen des Umlaufs prüfen
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if ((fn * N[T[:, 0]]).sum(1) > 0).mean() < 0.5:
        T = T[:, ::-1]
    kinds = [p.skin for p in fig.parts]
    imp = np.array([p.importance for p in fig.parts])[I]
    Wt = np.zeros((len(V), len(G.BONES)), np.float32)
    for k in set(kinds):
        sel = np.isin(I, [i for i, q in enumerate(kinds) if q == k])
        if sel.any():
            Wt[sel] = G.weights(k, V[sel], J, D)
    # Gewichte zu wenigen Kanälen bündeln: gleiche Gelenke links/rechts teilen sich einen
    ch = np.stack([sum(Wt[:, G.B[b + q]] for q in 'LR') for b in ('armH', 'arm', 'foreH', 'fore', 'hand', 'legH', 'leg', 'shinH', 'shin', 'toe')] + [Wt[:, G.B['spine']], Wt[:, G.B['t2']]], 1)
    att = np.concatenate([N * imp[:, None], ch, (I[:, None] % 7) / 7.0], 1).astype(np.float32)
    wts = np.array([0.32] * 3 + [0.10] * ch.shape[1] + [0.05], np.float32)
    V.astype(np.float32).tofile(f'{tmp}/roh.pos'), att.tofile(f'{tmp}/roh.att'), T.astype(np.uint32).tofile(f'{tmp}/roh.idx'), wts.tofile(f'{tmp}/roh.wgt')
    print('  ', subprocess.run(['node', f'{HERE}/netz.mjs', 'einfach', tmp, str(target)], capture_output=True, text=True, check=True).stdout.strip())
    keep = np.fromfile(f'{tmp}/netz.keep', np.uint32)
    T = np.fromfile(f'{tmp}/netz.idx', np.uint32).reshape(-1, 3).astype(np.int64)
    V, Wt, I, imp = V[keep], Wt[keep], I[keep], imp[keep]
    N = smooth_normals(V, T)
    log('vereinfacht')
    # Abwicklung; wichtige Teile (Gesicht) bekommen mehr Fläche
    size = 1024
    c = np.array([0, J['head'][1] + 0.17, 0])
    dens = np.where((I >= 0) & (np.array([p.skin in ('head', 'hair') for p in fig.parts])[I]), 1.35, 1.0)
    # Streckung je Dreieck geht nur über die Lage: Kopf um seine Mitte vergrößern
    Vs = V.copy()
    Vs[dens > 1] = c + (V[dens > 1] - c) * 1.35
    co = xatlas.ChartOptions()
    co.max_iterations = 2
    co.max_cost = 3.0
    co.normal_deviation_weight = 1.6
    po = xatlas.PackOptions()
    po.resolution = size
    po.padding = 3
    po.bilinear = True
    po.bruteForce = not draft
    # Texeldichte so wählen, dass alles genau in ein Quadrat passt
    lo_, hi_, best = 0.0, None, None
    dens_ = 0.0
    for _ in range(5):
        atlas = xatlas.Atlas()
        atlas.add_mesh(Vs.astype(np.float32), T.astype(np.uint32), N.astype(np.float32))
        po.texels_per_unit = dens_
        po.resolution = 0 if dens_ else size
        atlas.generate(co, po)
        w = max(atlas.width, atlas.height)
        dens_ = dens_ or atlas.texels_per_unit
        if w <= size and (best is None or dens_ > best[0]):
            best = (dens_, atlas)
        if w <= size and w > size * 0.985:
            break
        dens_ *= min(1.25, max(0.7, size / w * (0.995 if w > size else 1.004)))
    if best is None:
        raise RuntimeError('Abwicklung passt nicht')
    atlas = best[1]
    vm, T, uv = atlas[0]
    uv = uv * np.array([atlas.width, atlas.height]) / size
    V, N, Wt = V[vm], N[vm], Wt[vm]
    T = T.astype(np.int64)
    log(f'Abwicklung: {atlas.chart_count} Teile, {len(V)} Punkte, Füllung {atlas.utilization:.0%}, {atlas.width}×{atlas.height}')
    big = size if draft else size * 2
    A = raster(uv.astype(np.float64), T, V, N, big)
    mask = A[..., 6] > 0
    Nb, Sb = bake(*s.a, s.C, A, F.DIRS, True)
    log('Texturen gerechnet')
    # Verschattung liegt nur auf jedem zweiten Texel vor
    ao = Sb[0::2, 0::2, 6]
    aom = mask[0::2, 0::2]
    ao = dilate(ao, aom)
    alb = dilate(Sb[..., :3], mask)
    par = dilate(Sb[..., 3:6], mask)
    nrm = dilate(Nb, mask)
    if not draft:
        alb, nrm, par = half(alb), half(nrm), half(par)
        nrm /= np.linalg.norm(nrm, axis=2, keepdims=True) + 1e-9
    else:
        ao = np.repeat(np.repeat(ao, 2, 0), 2, 1)
    par, ao = half(par), half(ao)
    # Glanz 0–0,8 · Leuchten darüber | 0 Haut, 0,5 Stoff, 1 Metall | Verschattung
    gl = np.clip(par[..., 0], 0, 1) * 0.8 + np.clip(par[..., 2], 0, 1) * 0.2
    gl = np.where(par[..., 2] > 0.02, 0.8 + 0.2 * np.clip(par[..., 2], 0, 1), gl)
    save = lambda a, n, q: Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)).save(f'{OUT}/{name}.{n}.webp', quality=q, method=6, use_sharp_yuv=True)
    save(srgb(alb), 'c', 88)
    save(nrm * 0.5 + 0.5, 'n', 78)
    save(np.stack([gl, par[..., 1], ao], 2), 'p', 84)
    # Augen anhängen
    eV, eN, eU, eT = eye_mesh(fig, len(V))
    if len(eV):
        eW = np.zeros((len(eV), len(G.BONES)))
        eW[:, G.B['head']] = 1
        V, N, uv, T, Wt = np.concatenate([V, eV]), np.concatenate([N, eN]), np.concatenate([uv, eU]), np.concatenate([T, eT]), np.concatenate([Wt, eW])
    jo, we = G.quantize(Wt)
    lo, hi = V.min(0), V.max(0)
    scale = float((hi - lo).max())
    vt = np.zeros(len(V), np.dtype([('p', '<u2', 4), ('n', 'i1', 4), ('u', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)]))
    vt['p'][:, :3] = np.round((V - lo) / scale * 65535)
    vt['n'][:, :3] = np.round(N * 127)
    vt['u'] = np.round(np.clip(uv, 0, 4) / 4 * 65535)
    vt['j'], vt['w'] = jo, we
    vt.tofile(f'{tmp}/fertig.vtx')
    T.astype(np.uint32).tofile(f'{tmp}/fertig.idx')
    e = fig.eyes[0] if fig.eyes else None
    head = {
        'name': name,
        'lo': [round(float(v), 6) for v in lo],
        'scale': round(scale, 6),
        'bones': G.BONES,
        'joints': [[round(float(v), 5) for v in p] for p in G.positions(J, D)],
        'dangle': {'parent': D['parent'], 'tip': [round(float(v), 5) for v in D['tip']], 'stiff': D['stiff'], 'damp': D['damp'], 'gain': D['gain']},
        'eye': None if e is None else {'iris': round(e[7] / e[3], 4), 'pupil': round(e[8] / e[3], 4), 'color': [round(float(v), 4) for v in e[9:12]], 'lid': [round(float(v), 4) for v in s.C[0][:3]]},
        'height': round(float(hi[1]), 4),
    }
    json.dump(head, open(f'{tmp}/kopf.json', 'w'))
    print('  ', subprocess.run(['node', f'{HERE}/netz.mjs', 'packen', tmp, f'{OUT}/{name}.fig'], capture_output=True, text=True, check=True).stdout.strip())
    sizes = {n: os.path.getsize(f'{OUT}/{name}.{n}') // 1024 for n in ('fig', 'c.webp', 'n.webp', 'p.webp')}
    log(f'fertig {sizes} zusammen {sum(sizes.values())} kB')


if __name__ == '__main__':
    a = sys.argv[1:]
    draft = '--entwurf' in a
    tri = int(a[a.index('--dreiecke') + 1]) if '--dreiecke' in a else 13000
    names = [x for x in a if x in ALL] or ([] if len([x for x in a if not x.startswith('--') and not x.isdigit()]) else list(ALL))
    for nm in names:
        build(nm, tri, draft)
