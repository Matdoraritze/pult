"""Wolkenband für den Himmel: Haufenwolken als echte Dichtefelder, beleuchtet aus drei Richtungen.

Ergebnis: ../src/game/assets/himmel.c.webp (RGB) und himmel.a.webp (Deckung), je 2048 × 512, über 120° Breite kachelbar, 0–48° Höhe
  R = Licht von der Seite, G = Himmelslicht (oben hell, Unterseite dunkel), B = Durchleuchtung von hinten, A = Deckung
Die Lichtstimmungen im Spiel färben daraus jeweils ihre eigenen Wolken.
"""
import sys
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage

from rauschen import fbm, rng, smooth

OUT = Path(__file__).resolve().parent.parent / 'src/game/assets'
W, H = 2048, 512


@njit(cache=True)
def _hash(ix, iy, iz, s):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + s * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFF) / 65536.0


@njit(cache=True)
def _cell(x, y, z, s):
    """Abstand zum nächsten Zellpunkt."""
    ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    b = 9.0
    for a in range(-1, 2):
        for c in range(-1, 2):
            for e in range(-1, 2):
                px = ix + a + _hash(ix + a, iy + c, iz + e, s) - x
                py = iy + c + _hash(ix + a, iy + c, iz + e, s + 7) - y
                pz = iz + e + _hash(ix + a, iy + c, iz + e, s + 13) - z
                d = px * px + py * py + pz * pz
                if d < b:
                    b = d
    return np.sqrt(b)


@njit(cache=True, parallel=True, fastmath=True)
def _density(nx, ny, nz, ax, lobes, seed):
    """Dichte im Kasten [−ax, ax] × [0, 1] × [−0.6, 0.6]."""
    out = np.zeros((ny, nx, nz), np.float32)
    k = lobes.shape[0]
    for j in prange(ny):
        y = (j + 0.5) / ny
        for i in range(nx):
            x = ((i + 0.5) / nx * 2 - 1) * ax
            for l in range(nz):
                z = ((l + 0.5) / nz * 2 - 1) * 0.6
                d = 9.0
                for q in range(k):
                    ex = (x - lobes[q, 0]) / lobes[q, 3]
                    ey = (y - lobes[q, 1]) / (lobes[q, 3] * lobes[q, 4])
                    ez = (z - lobes[q, 2]) / lobes[q, 3]
                    r = (np.sqrt(ex * ex + ey * ey + ez * ez) - 1) * lobes[q, 3]
                    # weiches Vereinigen
                    h = max(0.05 - abs(d - r), 0.0) / 0.05
                    d = min(d, r) - h * h * 0.05 * 0.25
                if d > 0.16:
                    continue
                n = (0.5 - _cell(x * 5, y * 5, z * 5, seed)) * 0.20
                n += (0.5 - _cell(x * 11, y * 11, z * 11, seed + 31)) * 0.105
                n += (0.5 - _cell(x * 24, y * 24, z * 24, seed + 57)) * 0.055
                n += (0.5 - _cell(x * 50, y * 50, z * 50, seed + 91)) * 0.026
                d -= n
                # flache, weiche Unterseite
                base = 0.10 + 0.05 * (0.5 - _cell(x * 4, 1.5, z * 4, seed + 5))
                d = max(d, (base - y) * 0.9)
                if d < 0:
                    out[j, i, l] = min(1.0, -d / 0.045)
    return out


def march(dens, axis, shear, step):
    """Aufsummierte Dichte längs einer Achse mit Scherung – Licht, das von dort einfällt."""
    n = dens.shape[axis]
    acc = np.zeros_like(dens)
    cur = np.zeros(tuple(s for a, s in enumerate(dens.shape) if a != axis), np.float32)
    rngs = range(n - 1, -1, -1)
    for i in rngs:
        sl = [slice(None)] * 3
        sl[axis] = i
        cur = ndimage.shift(cur, shear, order=1, mode='constant') if any(shear) else cur
        acc[tuple(sl)] = cur
        cur = cur + dens[tuple(sl)] * step
    return acc


def cloud(seed, wide, tall, nx=560, ny=300, nz=130):
    r = rng(seed)
    ax = wide / tall
    k = int(10 + 9 * ax)
    lobes = np.zeros((k, 5))
    for q in range(k):
        t = (q + r.random()) / k * 2 - 1
        env = (1 - abs(t) ** 2.2)
        rad = (0.16 + 0.20 * env * r.random()) * 1.0
        lobes[q] = [t * (ax - 0.30), 0.14 + env * (0.62 * r.random() ** 0.8) * 0.9, r.normal() * 0.10, rad, 0.80 + 0.25 * r.random()]
    d = _density(nx, ny, nz, ax, lobes, seed * 13)
    s = 2 * ax / nx  # Voxel in x
    sy = 1 / ny
    # Achsen: 0 = y (oben = großer Index), 1 = x, 2 = z (großer Index = zum Betrachter)
    side = march(d, 1, (-0.75 * (s / sy), -0.45 * s / (1.2 / nz)), s)    # von rechts oben, etwas vorn
    top = march(d, 0, (0.0, 0.0), sy)                                   # von oben
    back = march(d[:, :, ::-1], 2, (-0.45 * (1.2 / nz) / sy, 0.0), 1.2 / nz)[:, :, ::-1]  # von hinten oben
    sig = 26.0
    def tr(t):
        return 0.62 * np.exp(-sig * t) + 0.38 * np.exp(-sig * 0.18 * t)
    L1, L2, L3 = tr(side), tr(top * 0.8), tr(back)
    # entlang z zum Betrachter: vorn = großer Index
    a = 1 - np.exp(-d * sig * 1.5 * 1.2 / nz)
    out = np.zeros((ny, nx, 4), np.float32)
    T = np.ones((ny, nx), np.float32)
    for l in range(nz - 1, -1, -1):
        w = T * a[:, :, l]
        out[..., 0] += w * L1[:, :, l]
        out[..., 1] += w * L2[:, :, l]
        out[..., 2] += w * L3[:, :, l]
        T *= 1 - a[:, :, l]
    al = 1 - T
    out[..., :3] /= np.maximum(al, 1e-4)[..., None]
    out[..., 3] = al
    # Unterseite weich auslaufen lassen, oben = Bildanfang
    y = (np.arange(ny) + 0.5) / ny
    out[..., 3] *= smooth(0.04, 0.16, y)[:, None]
    return out[::-1], 2 * ax


def paste(pano, kind, cx, base, w, haze, flip=False):
    """Bild im (H, W) mit Breite w Pixel einsetzen, Unterkante bei base (Pixel von unten). haze: Dunst 0–1."""
    im, aspect = kind
    if flip:
        # Seitenlicht bliebe sonst falsch herum: gespiegelt wird nur in der Ferne, wo der Dunst es verdeckt
        im = im[:, ::-1]
    h = int(w / aspect)
    ch = [np.asarray(Image.fromarray(im[..., k]).resize((w, h), Image.LANCZOS)) for k in range(4)]
    im = np.stack(ch, -1)
    y1 = H - base
    y0 = y1 - h
    for j in range(max(0, y0), min(H, y1)):
        xs = np.mod(np.arange(w) + int(cx - w / 2), W)
        src = im[j - y0]
        a = np.clip(src[:, 3], 0, 1) * (1 - haze * 0.45)
        rgb = src[:, :3] * (1 - haze * 0.45) + 0.72 * haze * 0.45
        dst = pano[j, xs]
        out_a = a + dst[:, 3] * (1 - a)
        pano[j, xs, :3] = np.where(out_a[:, None] > 1e-4, (rgb * a[:, None] + dst[:, :3] * dst[:, 3:4] * (1 - a[:, None])) / np.maximum(out_a[:, None], 1e-4), rgb)
        pano[j, xs, 3] = out_a


if __name__ == '__main__':
    small = '--klein' in sys.argv
    k = 0.5 if small else 1
    kinds = [cloud(s, w, t, int(560 * k), int(300 * k), int(130 * k)) for s, w, t in ((3, 1.0, 0.62), (8, 1.0, 0.46), (15, 0.8, 0.62), (21, 1.0, 0.34))]
    pano = np.zeros((H, W, 4))
    # hohe Schleierwolken
    u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
    c = fbm(6, 6, 5, 0.55, fy=22, u=u + 0.03 * fbm(5, 3, 9, u=u, v=v), v=v)
    m = fbm(4, 3, 14, u=u, v=v)
    al = smooth(0.05, 0.75, c * 0.8 + 0.35 * m) * 0.42 * smooth(0.0, 0.25, 1 - v) * smooth(0.02, 0.4, 1 - v)
    pano[..., 3] = al
    pano[..., :3] = [0.86, 0.9, 0.62]
    r = rng(77)
    # ferne Reihe dicht am Horizont, dann mittlere, dann große – dazwischen bleibt viel freier Himmel
    for i in range(13):
        paste(pano, kinds[int(r.integers(0, 4))], (i + r.random() * 0.9) / 13 * W, int(-6 + 14 * r.random()), int(150 + 150 * r.random()), 0.9, r.random() < 0.5)
    for x, b, w, q in ((150, 22, 430, 1), (560, 34, 380, 3), (900, 16, 470, 0), (1330, 30, 520, 3), (1790, 24, 400, 1)):
        paste(pano, kinds[q], x, b, w, 0.42)
    for x, b, w, q in ((330, 92, 620, 0), (1120, 120, 760, 1), (1700, 158, 500, 3)):
        paste(pano, kinds[q], x, b, w, 0.0)
    for x, b, w, q in ((760, 262, 330, 3), (30, 300, 260, 1)):
        paste(pano, kinds[q], x, b, w, 0.0)
    rgb = np.clip(pano, 0, 1)
    # Farbe unter durchsichtigen Stellen auffüllen, damit Ränder nicht ausfransen
    a = rgb[..., 3:4]
    f = ndimage.gaussian_filter(rgb[..., :3] * a, (6, 6, 0), mode=('nearest', 'wrap', 'nearest')) / np.maximum(ndimage.gaussian_filter(a, (6, 6, 0), mode=('nearest', 'wrap', 'nearest')), 1e-3)
    col = np.where(a > 0.04, rgb[..., :3], np.clip(f, 0, 1))
    img = (np.concatenate([col, a], -1) * 255 + 0.5).astype(np.uint8)
    OUT.mkdir(parents=True, exist_ok=True)
    # Farbe und Deckung getrennt: so bleibt jede Browser-Farbumrechnung außen vor
    Image.fromarray(img[..., :3]).save(OUT / 'himmel.c.webp', quality=74, method=6)
    Image.fromarray(np.repeat(img[..., 3:4], 3, -1)).save(OUT / 'himmel.a.webp', quality=70, method=6)
    for n in ('himmel.c.webp', 'himmel.a.webp'):
        print(n, (OUT / n).stat().st_size // 1024, 'kB')
    if '--bild' in sys.argv:
        # Probe: Nachmittag, Abendrot
        el = (1 - v) * 48
        def look(zen, hor, sun, sha, side, back):
            t = np.clip(el / 40, 0, 1)[..., None] ** 0.6
            sky = np.array(hor) * (1 - t) + np.array(zen) * t
            L = (rgb[..., 0] * side + rgb[..., 2] * back)[..., None]
            cl = np.array(sha) * (0.55 + 0.75 * rgb[..., 1:2]) + np.array(sun) * L
            return sky * (1 - a) + cl * a
        A = look((0.16, 0.36, 0.72), (0.72, 0.80, 0.86), (1.05, 0.92, 0.74), (0.42, 0.50, 0.62), 0.9, 0.1)
        B = look((0.20, 0.24, 0.48), (1.0, 0.55, 0.26), (1.25, 0.62, 0.30), (0.36, 0.28, 0.40), 0.25, 0.9)
        o = np.clip(np.concatenate([A, B], 0), 0, 1) ** (1 / 2.2)
        Image.fromarray((o * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--bild') + 1])
