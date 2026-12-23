"""Erzeugt die Oberflächen der Spielwelt: Farbe (sRGB) und Höhe je Schicht, alles nahtlos kachelbar.

Aufruf:  python texturen.py [name …]     (ohne Namen: alle)
Ergebnis: ../src/game/assets/tex/<name>.c.webp (Farbe) und <name>.h.webp (Höhe)
Zum Ansehen: --blatt <datei.png> schreibt eine beleuchtete Übersicht.
"""
import sys
from pathlib import Path

import numpy as np
from numba import njit
from PIL import Image

from rauschen import (N, blur, cavity, fbm, fill, grid, hexrgb, lerp, noise, normal_from_height, per_id, rng, smooth, stroke, worley)

OUT = Path(__file__).resolve().parent.parent / 'src/game/assets/tex'
LAYERS = {}


def layer(name):
    def deco(fn):
        LAYERS[name] = fn
        return fn
    return deco


def norm01(h):
    lo, hi = np.percentile(h, 0.2), np.percentile(h, 99.8)
    return np.clip((h - lo) / (hi - lo + 1e-9), 0, 1)


def result(alb, h, strength=6.0, cav=0.10, q=(80, 80)):
    """cav: wie stark Vertiefungen die Farbe abdunkeln (Schmutz sammelt sich unten)."""
    h = norm01(h)
    if cav:
        alb = alb * (1 + cav * cavity(h))[..., None]
    return dict(alb=np.clip(alb, 0, 1), h=h, strength=strength, q=q)


# ---------------------------------------------------------------- Mauerwerk


def bricks(nx, ny, joint_x, joint_y, seed, shift=0.5, wobble=0.0, round_=2.0):
    """Verband aus nx × ny Steinen. Liefert Abstand zum Rand (0–1 innen), Nummer, Lage im Stein."""
    u, v = grid()
    if wobble:
        u = u + wobble * noise(12, 12, seed + 1)
        v = v + wobble * noise(12, 12, seed + 2)
    y = np.mod(v, 1) * ny
    row = np.floor(y).astype(int) % ny
    x = np.mod(u + (row % 2) * shift / nx, 1) * nx
    col = np.floor(x).astype(int) % nx
    fx, fy = x - np.floor(x), y - np.floor(y)
    # Abstand zur Fuge in Pixeln
    dx = np.minimum(fx, 1 - fx) * N / nx - joint_x / 2
    dy = np.minimum(fy, 1 - fy) * N / ny - joint_y / 2
    r = round_
    qx, qy = np.maximum(r - dx, 0), np.maximum(r - dy, 0)
    d = r - np.sqrt(qx * qx + qy * qy)
    return d, row * nx + col, fx, fy


@layer('ziegel')
def ziegel():
    d, ident, fx, fy = bricks(8, 24, 2.6, 2.6, 11, wobble=0.0016, round_=2.2)
    edge = d + 1.1 * noise(64, 64, 3)
    m = smooth(-0.4, 1.3, edge)
    tone = per_id(ident, 21)
    hue = per_id(ident, 22)
    a = lerp(hexrgb(0xA9583F), hexrgb(0xC47A58), tone)
    a = lerp(a, hexrgb(0x8A4636), (hue > 0.82) * 0.75)
    a = lerp(a, hexrgb(0xD19A78), (hue < 0.10) * 0.6)
    grain = fbm(40, 3, 5) + 0.5 * noise(150, 150, 6)
    a = a * (1 + 0.13 * grain)[..., None]
    # Brandspuren und helle Ausblühungen
    a = lerp(a, a * 0.72, smooth(0.25, 0.6, fbm(9, 3, 8)) * 0.5)
    mortar = fill(0xBDB1A2) * (1 + 0.10 * fbm(60, 3, 9))[..., None]
    alb = lerp(mortar, a, m)
    alb = lerp(alb, alb * 1.10 + 0.02, smooth(0.2, 0.7, fbm(5, 4, 12)) * 0.35)
    h = m * (0.78 + 0.16 * per_id(ident, 23)) + 0.06 * grain * m + 0.05 * noise(120, 120, 13)
    return result(alb, h, 5.0, 0.07, (76, 60))


@layer('quader')
def quader():
    d, ident, fx, fy = bricks(4, 6, 2.4, 2.4, 31, wobble=0.0008, round_=3.0)
    m = smooth(-0.2, 2.2, d)
    u, v = grid()
    strata = noise(3, 40, 33) * 0.6 + noise(5, 90, 34) * 0.4
    grain = fbm(48, 3, 35)
    a = lerp(hexrgb(0xE3D6C0), hexrgb(0xF2E9D8), per_id(ident, 36))
    a = lerp(a, hexrgb(0xD8C4A4), (per_id(ident, 37) > 0.8) * 0.6)
    a = a * (1 + 0.05 * strata + 0.05 * grain)[..., None]
    alb = lerp(fill(0xA99B86), a, m)
    pits = smooth(0.42, 0.6, noise(90, 60, 38))
    alb = lerp(alb, alb * 0.86, pits * 0.6)
    h = m * (0.82 + 0.1 * per_id(ident, 39)) + 0.035 * strata + 0.05 * grain - 0.12 * pits
    return result(alb, h, 4.0, 0.05)


@layer('putz')
def putz():
    f1, f2, ident, _, _ = worley(90, seed=41)
    grains = np.clip(1 - f1 * 1.5, 0, 1) * per_id(ident, 42, 0.2, 1)
    h = 0.6 * grains + 0.35 * fbm(30, 4, 43) + 0.25 * noise(170, 170, 44)
    stain = fbm(3, 5, 45)
    streak = noise(26, 2, 46) * 0.5 + noise(60, 3, 47) * 0.5
    t = 0.945 + 0.028 * stain + 0.018 * streak + 0.035 * (grains - 0.3)
    alb = np.stack([t, t * 0.995, t * 0.985], -1)
    return result(alb, h, 2.2, 0.035, (74, 42))


@layer('beton')
def beton():
    u, v = grid()
    # Schalungstafeln 1,5 × 0,75 m (Kachel 3 m), Ankerlöcher
    def seam(t, n, w):
        f = np.mod(t * n + 0.5, 1) - 0.5
        return np.exp(-((f * N / n) / w) ** 2)
    s = np.maximum(seam(u, 2, 1.3), seam(v, 4, 1.3))
    tone = noise(2, 4, 51) * 0.0
    px = np.floor(np.mod(u, 1) * 2).astype(int)
    py = np.floor(np.mod(v, 1) * 4).astype(int)
    panel = per_id(py * 2 + px, 52, -1, 1)
    hx = np.mod(u * 4, 1) - 0.5
    hy = np.mod(v * 4, 1) - 0.5
    r = np.hypot(hx * N / 4, hy * N / 4)
    hole = 1 - smooth(3.2, 5.0, r)
    ring = np.exp(-(((r - 6.5) / 1.6) ** 2))
    mott = fbm(5, 5, 53)
    fine = fbm(60, 3, 54)
    f1, _, idn, _, _ = worley(46, seed=55, jitter=1)
    pores = (1 - smooth(0.05, 0.16, f1)) * (per_id(idn, 56) > 0.72)
    drip = smooth(0.1, 0.7, noise(34, 1, 57) + 0.5 * noise(80, 2, 58)) * smooth(-0.3, 0.6, fbm(3, 3, 59))
    t = 0.80 + 0.045 * mott + 0.02 * fine + 0.022 * panel - 0.07 * drip
    alb = np.stack([t, t * 0.985, t * 0.955], -1)
    alb = lerp(alb, alb * 0.80, s * 0.75)
    alb = lerp(alb, alb * 0.55, np.maximum(hole, pores * 0.6))
    h = 0.6 + 0.10 * mott + 0.06 * fine + 0.05 * panel - 0.3 * s - 0.5 * hole + 0.08 * ring - 0.35 * pores
    return result(alb, h, 3.4, 0.03, (78, 76))


@layer('kacheln')
def kacheln():
    # glasierte Wandfliesen 20 × 10 cm, Kachel 1,6 m
    d, ident, fx, fy = bricks(8, 16, 2.4, 2.4, 61, round_=2.4)
    m = smooth(0.0, 1.6, d)
    bulge = np.clip(d / 9, 0, 1) ** 0.6
    t = 0.90 + 0.05 * per_id(ident, 62, -1, 1) + 0.012 * fbm(20, 3, 63)
    a = np.stack([t, t * 0.985, t * 0.95], -1)
    a = lerp(a, a * hexrgb(0xF0E2CC), (per_id(ident, 64) > 0.85) * 0.7)
    alb = lerp(fill(0x8D857A), a, m)
    h = m * 0.55 + 0.45 * bulge * m + 0.02 * noise(24, 24, 65) + 0.03 * per_id(ident, 66) * m
    return result(alb, h, 3.6, 0.03, (80, 80))


# ---------------------------------------------------------------- Boden


@njit(cache=True)
def _stones(z, col, n, cx, cy, size, base, tint, planes, nplanes):
    """Gebrochene Steine: jeder ein kleiner Körper aus Ebenen, höchster gewinnt."""
    for s in range(cx.size):
        r = size[s]
        rad = int(r * 1.5) + 2
        for j in range(-rad, rad + 1):
            for i in range(-rad, rad + 1):
                x = i / r
                y = j / r
                hz = 1e9
                for k in range(nplanes):
                    a, b, c, d = planes[s, k]
                    t = (d - a * x - b * y) / c
                    if t < hz:
                        hz = t
                if hz <= 0:
                    continue
                zz = base[s] + hz * r
                jj = int(cy[s] + j) % n
                ii = int(cx[s] + i) % n
                if zz > z[jj, ii]:
                    z[jj, ii] = zz
                    col[jj, ii, 0] = tint[s, 0]
                    col[jj, ii, 1] = tint[s, 1]
                    col[jj, ii, 2] = tint[s, 2]


def crushed(count, rmin, rmax, colors, seed, stack=1.0, flat=0.55):
    r = rng(seed)
    # Grund unter den Steinen: dunkles, feines Material statt Löcher
    z = -rmax * stack * 0.55 + 0.10 * rmax * fbm(40, 3, seed + 5)
    col = fill(np.array([hexrgb(c) for c in colors]).mean(0) * 0.62) * (1 + 0.2 * fbm(70, 2, seed + 6))[..., None]
    size = rmin + (rmax - rmin) * r.random(count) ** 1.6
    # von unten nach oben schichten
    base = np.linspace(-1, 1, count) * rmax * stack
    pl = np.zeros((count, 11, 4))
    for k in range(11):
        if k < 7:  # Seitenflächen
            ang = (k + r.random(count) * 0.8) / 7 * 2 * np.pi
            up = 0.25 + 0.75 * r.random(count)
            dist = 0.72 + 0.28 * r.random(count)
        else:  # Deckflächen
            ang = r.random(count) * 2 * np.pi
            up = 1.6 + 2.4 * r.random(count)
            dist = 0.0 + flat + 0.25 * r.random(count)
        ln = np.sqrt(1 + up * up)
        pl[:, k, 0] = np.cos(ang) / ln
        pl[:, k, 1] = np.sin(ang) / ln
        pl[:, k, 2] = up / ln
        pl[:, k, 3] = dist if k < 7 else dist
    # Farben auswählen und streuen
    cols = np.array([hexrgb(c) for c in colors])
    c0 = cols[r.integers(0, len(cols), count)]
    c1 = cols[r.integers(0, len(cols), count)]
    t = r.random((count, 1))
    tint = (c0 * t + c1 * (1 - t)) * (0.82 + 0.36 * r.random((count, 1)))
    _stones(z, col, N, r.random(count) * N, r.random(count) * N, size, base, tint, pl, 11)
    return z, col


@layer('schotter')
def schotter():
    z, col = crushed(3600, 7.0, 13.5, [0x8F8880, 0x7A746E, 0xA39A8E, 0x6B6864, 0x968472, 0xB0A698, 0x85786A], 71, 0.75)
    h = norm01(z)
    ao = np.clip((z - blur(z, 7)) / 9, -1, 1)
    grain = fbm(110, 2, 72)
    alb = col * (1 + 0.10 * grain + 0.32 * ao)[..., None]
    dust = smooth(0.1, 0.6, fbm(4, 4, 73))
    alb = lerp(alb, alb * hexrgb(0xF0D9BE) * 1.06, dust * 0.5)
    return result(alb, z, 13.0, 0.0, (72, 66))


@layer('asphalt')
def asphalt():
    f1, f2, ident, _, _ = worley(110, seed=81)
    g1, g2, id2, _, _ = worley(64, seed=82)
    stone = (1 - smooth(0.22, 0.52, f1)) * (per_id(ident, 83) > 0.45)
    big = (1 - smooth(0.25, 0.42, g1)) * (per_id(id2, 84) > 0.72)
    base = 0.335 + 0.022 * fbm(4, 5, 85) + 0.03 * fbm(80, 2, 86)
    a = np.stack([base, base * 1.0, base * 1.015], -1)
    tone = per_id(ident, 87, 0.38, 0.62)
    a = lerp(a, np.stack([tone, tone * 0.985, tone * 0.955], -1), stone * 0.75)
    t2 = per_id(id2, 88, 0.44, 0.70)
    a = lerp(a, np.stack([t2, t2 * 0.97, t2 * 0.93], -1), big * 0.7)
    # feine Risse
    c1, c2, _, _, _ = worley(3, seed=89, u=grid()[0] + 0.02 * fbm(12, 4, 90), v=grid()[1] + 0.02 * fbm(12, 4, 91))
    crack = np.exp(-(((c2 - c1) * N / 3 / 1.1) ** 2)) * smooth(0.05, 0.4, noise(4, 4, 92))
    a = lerp(a, a * 0.45, crack * 0.8)
    h = 0.5 + 0.26 * stone + 0.34 * big + 0.10 * fbm(100, 2, 93) - 0.6 * crack
    return result(a, h, 2.6, 0.06, (70, 40))


def granite(seed, speck=1.0):
    """Körnung von Granit um 1,0."""
    f1, _, i1, _, _ = worley(120, seed=seed)
    a = per_id(i1, seed + 1)
    dark = (a > 0.80) * -0.26 + (a < 0.18) * 0.16
    return 1 + speck * (dark * (1 - smooth(0.2, 0.7, f1)) + 0.05 * noise(150, 150, seed + 2))


@layer('pflaster')
def pflaster():
    # Granitsteine in Reihen, Kachel 2 m, 12 × 13 Steine
    r = rng(101)
    nx, ny = 12, 13
    u, v = grid()
    uu = u + 0.004 * noise(20, 20, 102) + 0.0025 * noise(50, 50, 103)
    vv = v + 0.004 * noise(20, 20, 104) + 0.0025 * noise(50, 50, 105)
    y = np.mod(vv, 1) * ny
    row = np.floor(y).astype(int) % ny
    fy = y - np.floor(y)
    # unregelmäßige Breiten je Reihe
    cuts = np.zeros((ny, nx + 1))
    for j in range(ny):
        w = 1 + 0.42 * (r.random(nx) - 0.5) * 2
        cuts[j, 1:] = np.cumsum(w) / w.sum()
    off = r.random(ny)
    x = np.mod(uu + off[row], 1)
    col = np.zeros((N, N), int)
    fx = np.zeros((N, N))
    wd = np.zeros((N, N))
    for j in range(ny):
        mk = row == j
        c = np.clip(np.searchsorted(cuts[j], x[mk], side='right') - 1, 0, nx - 1)
        col[mk] = c
        a, b = cuts[j][c], cuts[j][c + 1]
        fx[mk] = (x[mk] - a) / (b - a)
        wd[mk] = b - a
    ident = row * nx + col
    dx = np.minimum(fx, 1 - fx) * wd * N - 1.6
    dy = np.minimum(fy, 1 - fy) * N / ny - 1.6
    rr = 7.0
    d = rr - np.hypot(np.maximum(rr - dx, 0), np.maximum(rr - dy, 0))
    m = smooth(0.0, 2.2, d)
    dome = np.clip(np.minimum(dx, dy) / 17, 0, 1)
    dome = 1 - (1 - dome) ** 2.4
    palette = np.array([hexrgb(c) for c in (0x8E8B88, 0xA19C95, 0x7D7F84, 0xB3AAA0, 0x948880, 0x86888C)])
    pick = (per_id(ident, 106) * len(palette)).astype(int)
    a = palette[pick] * (0.90 + 0.2 * per_id(ident, 107))[..., None]
    a = a * granite(108, 0.55)[..., None]
    joint = fill(0x6E6557) * (1 + 0.16 * fbm(90, 2, 109))[..., None]
    moss = smooth(0.15, 0.55, fbm(6, 4, 110))
    joint = lerp(joint, fill(0x5F6B3E), moss * 0.55)
    alb = lerp(joint, a, m)
    tiltx, tilty = per_id(ident, 111, -1, 1), per_id(ident, 112, -1, 1)
    h = m * (0.45 + 0.5 * dome + 0.10 * per_id(ident, 113, -1, 1) + 0.10 * tiltx * (fx - 0.5) + 0.10 * tilty * (fy - 0.5)) + 0.05 * fbm(60, 3, 114) * m + 0.03 * noise(150, 150, 115)
    return result(alb, h, 8.0, 0.05, (78, 80))


@layer('platten')
def platten():
    # Gehwegplatten 50 × 50 cm im Verband, Kachel 2 m
    d, ident, fx, fy = bricks(4, 4, 2.2, 2.2, 121, round_=2.6, wobble=0.0004)
    m = smooth(-0.1, 1.6, d)
    t = per_id(ident, 122, -1, 1)
    a = lerp(hexrgb(0xC3BBB0), hexrgb(0xD6CFC5), per_id(ident, 123))
    a = a * (granite(124, 0.34) + 0.03 * fbm(6, 4, 125))[..., None]
    gum = worley(9, seed=126, jitter=1)
    spots = (1 - smooth(0.06, 0.10, gum[0])) * (per_id(gum[2], 127) > 0.62)
    a = lerp(a, a * 0.78, spots * 0.7)
    wear = smooth(0.1, 0.6, fbm(5, 4, 128))
    a = lerp(a, a * 0.90, wear * 0.6)
    alb = lerp(fill(0x7C7468), a, m)
    h = m * (0.8 + 0.10 * t + 0.10 * per_id(ident, 129, -1, 1) * (fx - 0.5) + 0.10 * per_id(ident, 130, -1, 1) * (fy - 0.5)) + 0.05 * noise(120, 120, 131) + 0.05 * fbm(40, 2, 132)
    return result(alb, h, 3.0, 0.04, (76, 74))


@layer('bahnsteig')
def bahnsteig():
    # Terrazzoplatten 50 cm, Kachel 2 m
    d, ident, fx, fy = bricks(4, 4, 1.8, 1.8, 141, shift=0.0, round_=1.5)
    m = smooth(-0.1, 1.2, d)
    f1, f2, i1, _, _ = worley(44, seed=142, jitter=1)
    g1, g2, i2, _, _ = worley(96, seed=143, jitter=1)
    a = fill(0xD3CEC6) * (1 + 0.02 * fbm(12, 3, 144) + 0.03 * per_id(ident, 145, -1, 1))[..., None]
    pal = np.array([hexrgb(c) for c in (0x8F8A84, 0xF1ECE3, 0xB59D84, 0x6F6E70, 0xC8B9A4)])
    c1 = pal[(per_id(i1, 146) * 5).astype(int)]
    c2 = pal[(per_id(i2, 147) * 5).astype(int)]
    chip = smooth(0.10, 0.18, f2 - f1) * (per_id(i1, 148) > 0.52) * (1 - smooth(0.34, 0.42, f1))
    chip2 = smooth(0.12, 0.22, g2 - g1) * (per_id(i2, 149) > 0.55) * (1 - smooth(0.30, 0.40, g1))
    a = lerp(a, c2, chip2 * 0.6)
    a = lerp(a, c1, chip * 0.75)
    alb = lerp(fill(0x8A847B), a, m)
    h = m * 0.8 + 0.02 * noise(100, 100, 150) + 0.03 * per_id(ident, 151) * m
    return result(alb, h, 1.6, 0.02, (78, 72))


@layer('kies')
def kies():
    z, col = crushed(5200, 3.2, 6.8, [0xCDB797, 0xD9C8AB, 0xB79E7E, 0xE6D9C2, 0xA58D70, 0xC4AE90], 161, 0.5, 0.5)
    sand = blur(z, 3)
    ao = np.clip((z - blur(z, 4)) / 5, -1, 1)
    base = fill(0xC8B08E) * (1 + 0.10 * fbm(70, 3, 162) + 0.06 * fbm(5, 4, 163))[..., None]
    mk = smooth(0.35, 0.65, norm01(z) + 0.25 * fbm(7, 3, 164))
    alb = lerp(base, col, mk * 0.85) * (1 + 0.20 * ao)[..., None]
    h = lerp(blur(z, 1.2) * 0.7, z, mk)
    return result(alb, h, 6.0, 0.0, (62, 45))


@layer('erde')
def erde():
    z, col = crushed(4200, 3.5, 9.0, [0x5A4433, 0x6B523C, 0x4A382B, 0x7B6048, 0x584536], 171, 0.6, 0.6)
    ao = np.clip((z - blur(z, 5)) / 6, -1, 1)
    alb = col * (1 + 0.12 * fbm(90, 2, 172) + 0.28 * ao)[..., None]
    return result(alb, z, 9.0, 0.0, (60, 45))


@layer('riffel')
def riffel():
    # Riffelblech, Kachel 0,6 m
    u, v = grid()
    k = 8
    x, y = u * k, v * k
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix - 0.5, y - iy - 0.5
    s = np.where((ix + iy) % 2 == 0, 1.0, -1.0)
    a = (fx + s * fy) / np.sqrt(2)
    b = (fx - s * fy) / np.sqrt(2)
    q = (a / 0.42) ** 2 + (b / 0.13) ** 2
    bump = np.sqrt(np.clip(1 - q, 0, 1))
    scr = noise(4, 150, 181) * 0.5 + noise(150, 4, 182) * 0.3
    t = 0.70 + 0.03 * fbm(6, 4, 183) + 0.05 * scr + 0.10 * bump
    alb = np.stack([t, t, t * 1.01], -1)
    alb = lerp(alb, alb * 0.72, smooth(0.0, 0.6, fbm(5, 4, 184)) * (1 - smooth(0, 0.3, bump)) * 0.6)
    h = bump + 0.03 * scr
    return result(alb, h, 5.0, 0.05, (78, 78))


# ---------------------------------------------------------------- Holz, Metall, Dach


@layer('holz')
def holz():
    # Bretter längs u, 8 Stück auf 1,2 m
    u, v = grid()
    k = 8
    idx = np.floor(v * k).astype(int)
    fv = v * k - idx
    off = per_id(idx, 191)
    ring = 0
    for j in range(k):
        mk = idx == j
        warp = fbm(3, 3, 192 + j, fy=10)
        g = np.sin((fv * 5.5 + warp * 2.6 + off * 7) * np.pi * 2) * 0.5 + 0.5
        ring = ring + mk * g
    fibre = noise(5, 200, 201) * 0.6 + noise(9, 120, 202) * 0.4
    a = lerp(hexrgb(0x9C6F48), hexrgb(0xC79A6B), ring * 0.55 + 0.25)
    a = a * (0.86 + 0.28 * per_id(idx, 203))[..., None] * (1 + 0.16 * fibre)[..., None]
    d = np.minimum(fv, 1 - fv) * N / k
    gap = 1 - smooth(1.0, 2.6, d)
    # Stoßfugen und Schrauben
    e = np.mod(u + off, 1)
    de = np.minimum(e, 1 - e) * N
    gap = np.maximum(gap, 1 - smooth(0.8, 2.0, de))
    sx = np.minimum(np.abs(de - 9), 50)
    sy = np.minimum(np.abs(fv - 0.25), np.abs(fv - 0.75)) * N / k
    screw = 1 - smooth(1.8, 2.8, np.hypot(sx, sy))
    alb = lerp(a, a * 0.28, gap)
    alb = lerp(alb, fill(0x77716A), screw * 0.8)
    h = 0.75 - 0.75 * gap + 0.08 * ring + 0.10 * fibre + 0.05 * per_id(idx, 204) - 0.15 * screw
    return result(alb, h, 4.0, 0.04, (76, 76))


@layer('metall')
def metall():
    # blankes Metall, Schliff längs u
    brush = noise(3, 230, 211) * 0.6 + noise(6, 160, 212) * 0.4
    blot = fbm(5, 5, 213)
    t = 0.80 + 0.045 * brush + 0.035 * blot
    alb = np.stack([t, t * 0.995, t * 0.985], -1)
    h = 0.5 + 0.25 * brush + 0.06 * fbm(50, 2, 214)
    return result(alb, h, 0.8, 0.0, (74, 40))


@layer('lack')
def lack():
    # Anstrich auf Stahl: glatt, kleine Abplatzer mit Rost, Regenläufer
    chip = smooth(0.50, 0.56, fbm(14, 4, 221) + 0.35 * fbm(3, 2, 222))
    rim = smooth(0.44, 0.50, fbm(14, 4, 221) + 0.35 * fbm(3, 2, 222)) - chip
    run = smooth(0.25, 0.8, noise(40, 1, 223) + 0.4 * noise(90, 2, 224)) * smooth(-0.2, 0.6, fbm(3, 3, 225))
    t = 0.945 + 0.02 * fbm(5, 4, 226) + 0.012 * noise(120, 120, 227)
    a = np.stack([t, t * 0.995, t * 0.985], -1)
    a = lerp(a, a * hexrgb(0xD9B598), run * 0.35)
    rust = lerp(hexrgb(0x7A4326), hexrgb(0xA4623A), norm01(fbm(60, 3, 228)))
    a = lerp(a, a * 0.7, rim * 0.5)
    a = lerp(a, rust, chip * 0.9)
    h = 0.7 - 0.35 * chip + 0.05 * chip * fbm(70, 2, 229) + 0.03 * fbm(40, 3, 230)
    return result(a, h, 1.8, 0.02, (78, 72))


@layer('dachziegel')
def dachziegel():
    # Reihen von Pfannen, 8 × 6 auf 2 m; v läuft vom First zur Traufe
    u, v = grid()
    nx, ny = 8, 6
    y = v * ny
    row = np.floor(y).astype(int)
    fy = y - row
    x = u * nx
    col = np.floor(x).astype(int)
    fx = x - col
    ident = row * nx + col
    s = np.sin(fx * 2 * np.pi - 0.6) * 0.5 + 0.5
    prof = s**0.8
    lip = smooth(0.90, 1.0, fy)
    h = 0.75 * prof + 0.45 * fy + 0.04 * per_id(ident, 231, -1, 1)
    h = h - 0.25 * lip * (fy > 0.97)
    a = lerp(hexrgb(0xB0583A), hexrgb(0xD07F58), per_id(ident, 232))
    a = lerp(a, hexrgb(0x8A4632), (per_id(ident, 233) > 0.84) * 0.7)
    a = a * (1 + 0.10 * fbm(50, 3, 234))[..., None]
    shade = 0.72 + 0.28 * smooth(0.0, 0.22, fy)
    a = a * shade[..., None]
    moss = smooth(0.25, 0.6, fbm(7, 4, 235))
    a = lerp(a, a * hexrgb(0xB7B08A), moss * 0.45)
    return result(a, h + 0.02 * fbm(60, 2, 236), 10.0, 0.05, (78, 80))


@layer('blechdach')
def blechdach():
    # Stehfalzblech: Falze alle 50 cm (Kachel 2 m), längs v
    u, v = grid()
    f = np.mod(u * 4 + 0.5, 1) - 0.5
    px = f * N / 4
    seam = np.exp(-((px / 2.2) ** 2))
    idx = np.floor(np.mod(u * 4 + 0.5, 4)).astype(int)
    q = np.mod(v * 2 + (idx % 2) * 0.5, 1)
    lap = np.exp(-(((np.minimum(q, 1 - q)) * N / 2 / 1.4) ** 2))
    t = 0.80 + 0.03 * fbm(5, 5, 241) + 0.03 * per_id(idx, 242, -1, 1) + 0.03 * noise(30, 2, 243)
    alb = np.stack([t * 0.985, t, t * 1.0], -1)
    alb = lerp(alb, alb * 0.74, np.exp(-((np.abs(px) - 4.5) / 2.2) ** 2) * 0.6 + lap * 0.4)
    h = 0.4 + 0.6 * seam + 0.06 * lap + 0.04 * fbm(4, 3, 244)
    return result(alb, h, 5.0, 0.0, (78, 76))


# ---------------------------------------------------------------- Pflanzen


def leaves(count, length, width, colors, seed, tip=1.0, mid=0.10, up=None, hsv=0.3, order=None):
    r = rng(seed)
    col = np.zeros((N, N, 3)) + hexrgb(colors[0]) * 0.35
    hei = np.zeros((N, N))
    alp = np.zeros((N, N))
    pal = np.array([hexrgb(c) for c in colors])
    k = len(pal)
    for i in range(count):
        t = i / count
        c = pal[min(k - 1, int(r.random() ** 0.8 * k))]
        # tiefere Blätter dunkler
        light = 0.38 + 0.72 * t**0.8
        c = c * light * (0.86 + hsv * r.random())
        ang = r.random() * 2 * np.pi if up is None else up + r.normal() * 0.55
        s = 0.7 + 0.6 * r.random()
        stroke(col, hei, alp, r.random() * N, r.random() * N, ang, length * s, width * s, c[0], c[1], c[2], t, tip, 3.0, mid)
    return col, hei


@layer('gras')
def gras():
    col, hei = leaves(17000, 15, 1.35, [0x4E7D2C, 0x5F9434, 0x77A83E, 0x8DB84C, 0x6A9A3A, 0xA9BF5E], 251, tip=1.4, mid=0.18, up=-np.pi / 2, hsv=0.35)
    tone = fbm(4, 4, 252)
    col = col * (1 + 0.14 * tone)[..., None]
    col = lerp(col, col * np.array([1.16, 1.03, 0.72]), smooth(0.1, 0.6, fbm(5, 4, 253)) * 0.45)
    return result(col, blur(hei, 0.8), 4.0, 0.05, (58, 36))


@layer('laub')
def laub():
    col, hei = leaves(3400, 13, 7.0, [0x3F6B27, 0x4F8030, 0x6A9C3C, 0x86B34A, 0x5B8C35], 261, tip=0.9, mid=0.22, hsv=0.35)
    return result(col, blur(hei, 0.5), 5.5, 0.05, (64, 48))


@layer('rinde')
def rinde():
    u, v = grid()
    w = 0.03 * fbm(5, 4, 271)
    f1, f2, ident, _, _ = worley(16, 5, seed=272, jitter=1, u=u + w, v=v + 0.5 * w)
    plate = smooth(0.02, 0.30, f2 - f1)
    fibre = noise(70, 9, 273) * 0.6 + noise(140, 18, 274) * 0.4
    a = lerp(hexrgb(0x6E5742), hexrgb(0x9A8166), per_id(ident, 275)) * (1 + 0.22 * fibre)[..., None]
    alb = lerp(fill(0x3B2D22), a, plate)
    alb = lerp(alb, alb * hexrgb(0xC9D0A0), smooth(0.2, 0.6, fbm(5, 4, 276)) * 0.35)
    h = plate * (0.7 + 0.2 * per_id(ident, 277)) + 0.16 * fibre
    return result(alb, h, 7.0, 0.05, (74, 76))


# ---------------------------------------------------------------- Ausgabe


# ---------------------------------------------------------------- Versunkene Tempelstadt


def moss_over(alb, h, amount, seed, col=(0x5E7A33, 0x86994A)):
    """Moos: weiche Polster dort, wo amount groß ist; überdeckt Farbe und füllt Vertiefungen."""
    f1, _, ident, _, _ = worley(64, seed=seed)
    tuft = np.clip(1 - f1 * 1.25, 0, 1) * per_id(ident, seed + 1, 0.5, 1)
    fine = fbm(70, 3, seed + 2)
    k = smooth(0.35, 0.75, amount + 0.22 * fine + 0.16 * (tuft - 0.4))
    c = lerp(hexrgb(col[0]), hexrgb(col[1]), np.clip(0.25 + 0.6 * tuft + 0.35 * fine, 0, 1))
    c = c * (0.86 + 0.3 * tuft)[..., None]
    return lerp(alb, c, k * 0.94), h * (1 - k * 0.35) + k * (0.30 + 0.16 * tuft), k


def ashlar(rows, seed, joint=3.2, wob=0.004):
    """Schichtenmauerwerk mit unregelmäßigen Breiten: Abstand zur Fuge (Pixel), Nummer, Lage im Stein."""
    r = rng(seed)
    u, v = grid()
    uu = u + wob * noise(9, 9, seed + 1) + wob * 0.5 * noise(28, 28, seed + 2)
    vv = np.mod(v + wob * noise(9, 9, seed + 3) + wob * 0.5 * noise(28, 28, seed + 4), 1)
    edge = np.concatenate([[0], np.cumsum(rows) / np.sum(rows)])
    row = np.clip(np.searchsorted(edge, vv, side='right') - 1, 0, len(rows) - 1)
    fy = (vv - edge[row]) / (edge[row + 1] - edge[row])
    hh = (edge[row + 1] - edge[row]) * N
    fx, wd, col = np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N), int)
    for j in range(len(rows)):
        n = 3 + int(r.random() < 0.5)
        w = 1 + 0.55 * (r.random(n) - 0.5) * 2
        cut = np.concatenate([[0], np.cumsum(w) / w.sum()])
        mk = row == j
        x = np.mod(uu[mk] + r.random(), 1)
        c = np.clip(np.searchsorted(cut, x, side='right') - 1, 0, n - 1)
        fx[mk], wd[mk], col[mk] = (x - cut[c]) / (cut[c + 1] - cut[c]), (cut[c + 1] - cut[c]) * N, c
    dx, dy = np.minimum(fx, 1 - fx) * wd - joint, np.minimum(fy, 1 - fy) * hh - joint
    return dx, dy, row * 8 + col, fx, fy


def cracks(fx, seed, width=0.035, amount=0.35):
    """Feine Risse entlang der Grenzen großer, verbogener Zellen."""
    u, v = grid()
    f1, f2, ident, _, _ = worley(fx, seed=seed, u=u + 0.03 * noise(7, 7, seed + 1) + 0.008 * noise(40, 40, seed + 2), v=v + 0.03 * noise(7, 7, seed + 3) + 0.008 * noise(40, 40, seed + 4))
    gate = smooth(0.0, 0.3, fbm(4, 3, seed + 5) + amount - 0.35)
    return (1 - smooth(0.0, width, f2 - f1)) * gate


@layer('tempelstein')
def tempelstein():
    # große, verwitterte Quader, Kachel 2,4 m; Moos wächst aus den Fugen
    dx, dy, ident, fx, fy = ashlar([1.1, 0.85, 1.2, 0.95], 401)
    rr = 9.0
    d = rr - np.hypot(np.maximum(rr - dx, 0), np.maximum(rr - dy, 0)) + 1.6 * noise(40, 40, 405)
    m = smooth(-0.5, 5.0, d)
    tone = per_id(ident, 406)
    a = lerp(hexrgb(0xB9AD93), hexrgb(0xD3C7A8), tone)
    a = lerp(a, hexrgb(0xA59F90), (per_id(ident, 407) > 0.72) * 0.7)
    grain = fbm(44, 4, 408)
    big = fbm(5, 4, 409)
    a = a * (1 + 0.10 * grain + 0.09 * big)[..., None]
    # dunkle Wasserläufe, helle Flechten
    drip = smooth(0.05, 0.6, noise(30, 2, 410) + 0.5 * noise(70, 3, 411)) * smooth(-0.2, 0.5, fbm(4, 3, 412))
    a = lerp(a, a * np.array([0.66, 0.68, 0.64]), drip * 0.6)
    lf1, _, li, _, _ = worley(22, seed=413, jitter=1)
    lichen = (1 - smooth(0.16, 0.34, lf1 + 0.10 * noise(80, 80, 414))) * (per_id(li, 415) > 0.70)
    a = lerp(a, hexrgb(0xDADCB8), lichen * 0.55)
    crk = cracks(5, 416, 0.03)
    pits = smooth(0.40, 0.62, noise(70, 70, 420))
    a = lerp(a, a * 0.6, np.maximum(crk * 0.8, pits * 0.35))
    alb = lerp(fill(0x5B5342), a, m)
    h = m * (0.62 + 0.10 * per_id(ident, 421, -1, 1) + 0.12 * per_id(ident, 422, -1, 1) * (fx - 0.5) + 0.12 * per_id(ident, 423, -1, 1) * (fy - 0.5)) + 0.05 * grain + 0.05 * big - 0.22 * crk - 0.12 * pits * m
    alb, h, _ = moss_over(alb, h, 0.62 * (1 - smooth(-1.0, 11.0, d)) + 0.55 * smooth(0.12, 0.6, fbm(3, 4, 424)), 425)
    return result(alb, h, 6.5, 0.06, (72, 66))


def carve(paint, S=4):
    """Flächen zeichnen (weiß = erhaben): paint(draw, M) in einem Feld von M × M; Ergebnis N × N mit weichen Kanten."""
    from PIL import ImageDraw
    M = N * S
    im = Image.new('L', (M, M), 0)
    paint(ImageDraw.Draw(im), M)
    return np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255


@layer('relief')
def relief():
    # Bildfelder 1 × 1 m im Wechsel: Sonne, Treppenmäander, Maske, Welle – Kachel 2 m
    def paint(d, M):
        P = M / 2
        def poly(x, y, pts, c):
            d.polygon([((x + a) * P, (y + b) * P) for a, b in pts], fill=c)
        def ring(x, y, r0, r1, c):
            d.ellipse([(x - r1) * P, (y - r1) * P, (x + r1) * P, (y + r1) * P], fill=c)
            if r0:
                d.ellipse([(x - r0) * P, (y - r0) * P, (x + r0) * P, (y + r0) * P], fill=0)
        for x in range(2):
            for y in range(2):
                d.rectangle([(x + 0.035) * P, (y + 0.035) * P, (x + 0.965) * P, (y + 0.965) * P], fill=210)
                d.rectangle([(x + 0.085) * P, (y + 0.085) * P, (x + 0.915) * P, (y + 0.915) * P], fill=0)
        # Sonne mit Strahlen und Gesicht
        cx, cy = 0.5, 0.5
        for i in range(16):
            a = i * np.pi / 8
            w = 0.07 if i % 2 == 0 else 0.045
            l = 0.375 if i % 2 == 0 else 0.33
            p = lambda r, t: (cx + r * np.cos(t), cy + r * np.sin(t))
            poly(0, 0, [p(0.235, a - w / 0.235 / 1.1), p(l, a), p(0.235, a + w / 0.235 / 1.1)], 235)
        ring(cx, cy, 0, 0.222, 255)
        ring(cx, cy, 0, 0.185, 90)
        ring(cx, cy, 0, 0.165, 235)
        for s in (-1, 1):
            d.ellipse([(cx + s * 0.07 - 0.032) * P, (cy - 0.055) * P, (cx + s * 0.07 + 0.032) * P, (cy - 0.01) * P], fill=20)
        d.rectangle([(cx - 0.018) * P, (cy - 0.05) * P, (cx + 0.018) * P, (cy + 0.045) * P], fill=255)
        d.rounded_rectangle([(cx - 0.075) * P, (cy + 0.07) * P, (cx + 0.075) * P, (cy + 0.105) * P], 0.015 * P, fill=20)
        # Treppenmäander
        def fret(x0, y0, flip):
            f = lambda a, b: (x0 + (1 - a if flip else a), y0 + b)
            w = 0.075
            path = [(0.14, 0.86), (0.14, 0.14), (0.86, 0.14), (0.86, 0.72), (0.30, 0.72), (0.30, 0.30), (0.70, 0.30), (0.70, 0.56), (0.46, 0.56), (0.46, 0.44)]
            for (ax, ay), (bx, by) in zip(path[:-1], path[1:]):
                p0, p1 = f(ax, ay), f(bx, by)
                d.rectangle([(min(p0[0], p1[0]) - w / 2) * P, (min(p0[1], p1[1]) - w / 2) * P, (max(p0[0], p1[0]) + w / 2) * P, (max(p0[1], p1[1]) + w / 2) * P], fill=240)
            for i in range(4):
                a, b = f(0.34 + i * 0.13, 0.86 - 0.02), f(0.34 + i * 0.13 + 0.09, 0.90)
                d.rectangle([min(a[0], b[0]) * P, a[1] * P, max(a[0], b[0]) * P, b[1] * P], fill=200)
        fret(1, 0, False)
        fret(0, 1, True)
        # Maske mit Federkrone
        mx, my = 1.5, 1.56
        for i in range(7):
            a = -np.pi / 2 + (i - 3) * 0.34
            q = lambda r, t: (mx + r * np.cos(t), my + r * np.sin(t))
            poly(0, 0, [q(0.16, a - 0.17), q(0.36, a - 0.12), q(0.41, a), q(0.36, a + 0.12), q(0.16, a + 0.17)], 200 if i % 2 else 235)
        d.rounded_rectangle([(mx - 0.20) * P, (my - 0.15) * P, (mx + 0.20) * P, (my + 0.29) * P], 0.09 * P, fill=255)
        for s in (-1, 1):
            ring(mx + s * 0.095, my - 0.01, 0, 0.066, 30)
            ring(mx + s * 0.095, my - 0.01, 0, 0.034, 240)
            ring(mx + s * 0.27, my + 0.05, 0.03, 0.062, 225)
        poly(0, 0, [(mx - 0.03, my + 0.02), (mx + 0.03, my + 0.02), (mx + 0.055, my + 0.12), (mx - 0.055, my + 0.12)], 170)
        d.rounded_rectangle([(mx - 0.12) * P, (my + 0.165) * P, (mx + 0.12) * P, (my + 0.24) * P], 0.02 * P, fill=30)
        for i in range(5):
            d.rectangle([(mx - 0.105 + i * 0.046) * P, (my + 0.17) * P, (mx - 0.105 + i * 0.046 + 0.034) * P, (my + 0.205) * P], fill=235)
    c = blur(carve(paint), 1.1)
    chip = smooth(0.30, 0.62, fbm(16, 4, 441))
    c = c * (1 - 0.75 * chip)
    grain, big = fbm(48, 4, 442), fbm(4, 4, 443)
    pits = smooth(0.42, 0.64, noise(80, 80, 444))
    a = fill(0xC9BC9C) * (1 + 0.10 * grain + 0.08 * big)[..., None]
    a = lerp(a * np.array([0.60, 0.60, 0.56]), a * 1.06, smooth(0.05, 0.6, c))
    a = lerp(a, a * 0.7, pits * 0.4)
    h = 0.42 + 0.46 * c + 0.045 * grain - 0.07 * pits - 0.12 * cracks(4, 445, 0.03)
    edge = blur(np.abs(c - blur(c, 6)), 5)
    alb, h, _ = moss_over(a, h, 0.34 * (1 - smooth(0.0, 0.5, c)) + 0.8 * smooth(0.18, 0.62, fbm(4, 4, 447)) - 0.2 * edge, 448)
    return result(alb, h, 8.0, 0.05, (74, 70))


@layer('fels')
def fels():
    # Felswand: gebrochene Flächen in drei Größen, Bänke, Moos auf den Absätzen – Kachel 4 m
    u, v = grid()
    wu, wv = u + 0.035 * fbm(4, 4, 461), v + 0.035 * fbm(4, 4, 462)
    h = 0
    lines = 0
    for i, (fx, fy, amp) in enumerate(((4, 5, 1.0), (9, 11, 0.5), (21, 24, 0.22))):
        f1, f2, ident, ddx, ddy = worley(fx, fy, seed=463 + i * 7, jitter=1, u=wu, v=wv)
        plane = per_id(ident, 464 + i * 7, -0.5, 0.5) + 0.9 * per_id(ident, 465 + i * 7, -1, 1) * ddx + per_id(ident, 466 + i * 7, 0.1, 1.2) * ddy
        h = h + amp * plane
        lines = lines + amp * (1 - smooth(0.0, 0.12, f2 - f1))
    bank = np.mod(wv * 6 + 0.35 * noise(3, 6, 484), 1)
    h = h * 0.42 + 0.30 * smooth(0.0, 0.10, bank) * (1 - 0.7 * bank) + 0.22 * fbm(9, 5, 485) + 0.06 * fbm(60, 3, 486)
    h = norm01(blur(h, 0.9))
    cav = cavity(h, (3, 9, 22))
    tone = fbm(4, 4, 487)
    a = lerp(hexrgb(0x8E7E68), hexrgb(0xCDBB9A), np.clip(0.45 + 0.35 * cav + 0.35 * tone, 0, 1))
    a = lerp(a, hexrgb(0x86847C), smooth(0.05, 0.6, fbm(5, 4, 488)) * 0.6)
    a = a * (1 + 0.10 * fbm(60, 3, 489))[..., None]
    a = lerp(a, a * 0.62, np.clip(lines, 0, 1) * 0.35)
    streak = smooth(0.1, 0.6, noise(24, 2, 490) + 0.5 * noise(60, 3, 491))
    a = lerp(a, a * np.array([0.74, 0.72, 0.68]), streak * 0.45)
    # Moos liegt dort, wo die Fläche nach oben zeigt
    slope = blur(np.roll(h, -3, 0) - np.roll(h, 3, 0), 2)
    slope = slope / (np.std(slope) * 2)
    a, h2, _ = moss_over(a, h, 0.62 * smooth(0.1, 1.0, slope) * smooth(-0.35, 0.3, fbm(4, 4, 492)) + 0.35 * smooth(0.2, 0.6, fbm(3, 4, 493)), 494, (0x55702F, 0x7F9445))
    return result(a, h2, 9.0, 0.10, (66, 58))


@layer('tempelboden')
def tempelboden():
    # unregelmäßige Bodenplatten, glatt getreten, Gras in den Fugen – Kachel 3 m
    u, v = grid()
    f1, f2, ident, ddx, ddy = worley(5, 5, seed=481, jitter=0.72, u=u + 0.010 * noise(14, 14, 482), v=v + 0.010 * noise(14, 14, 483))
    gap = (f2 - f1) * N / 5 * 0.5 + 1.2 * noise(50, 50, 484)
    m = smooth(2.2, 6.5, gap)
    a = lerp(hexrgb(0xBDB095), hexrgb(0xD9CDAF), per_id(ident, 485))
    a = lerp(a, hexrgb(0xA9A291), (per_id(ident, 486) > 0.75) * 0.65)
    grain = fbm(50, 4, 487)
    a = a * (granite(488, 0.30) + 0.07 * grain + 0.06 * fbm(5, 4, 489))[..., None]
    wear = smooth(0.0, 0.6, fbm(4, 3, 490))
    a = lerp(a, a * 1.08, wear * 0.6)
    crk = cracks(4, 491, 0.028, 0.42)
    a = lerp(a, a * 0.55, crk * 0.8)
    alb = lerp(fill(0x5E5340), a, m)
    dome = 1 - (1 - np.clip(gap / 26, 0, 1)) ** 2.2
    h = m * (0.48 + 0.24 * dome + 0.10 * per_id(ident, 495, -1, 1) + 0.12 * per_id(ident, 496, -1, 1) * ddx + 0.12 * per_id(ident, 497, -1, 1) * ddy) + 0.04 * grain - 0.18 * crk
    alb, h, _ = moss_over(alb, h, 0.85 * (1 - smooth(1.0, 9.0, gap)) * (0.55 + 0.45 * smooth(-0.3, 0.3, fbm(4, 3, 498))) + 0.42 * smooth(0.25, 0.7, fbm(3, 4, 499)), 500)
    return result(alb, h, 6.0, 0.06, (72, 66))


@layer('dschungelboden')
def dschungelboden():
    # Moos, Farnspitzen und altes Laub, Kachel 2 m
    f1, _, ident, _, _ = worley(34, seed=510)
    pad = np.clip(1 - f1 * 1.1, 0, 1) * per_id(ident, 509, 0.6, 1)
    moss = lerp(hexrgb(0x4C6A2C), hexrgb(0x93A850), np.clip(0.15 + 0.7 * pad + 0.3 * fbm(80, 3, 508), 0, 1))
    col, hei = leaves(2600, 13, 2.6, [0x5C7D30, 0x74953E, 0x8FAA4C, 0x688A3A], 511, tip=1.3, mid=0.2, hsv=0.3)
    k = smooth(0.12, 0.4, hei)
    alb = lerp(moss, col * 1.15, k * 0.8)
    c2, h2 = leaves(260, 14, 7.0, [0x9A7444, 0xB08A52, 0x8A6238, 0xBE9A5C], 512, tip=0.9, mid=0.35, hsv=0.3)
    q = smooth(0.10, 0.35, h2) * smooth(-0.25, 0.25, fbm(4, 4, 513))
    alb = lerp(alb, c2 * 1.1, q * 0.9)
    h = 0.45 * pad + 0.4 * k * hei + 0.45 * q * h2 + 0.14 * fbm(5, 3, 514)
    alb = alb * (1 + 0.16 * fbm(4, 4, 515))[..., None]
    return result(alb, blur(h, 0.7), 6.0, 0.10, (60, 42))


@layer('mosaik')
def mosaik():
    # Steinchen von gut 3 cm, Kachel 1 m: Türkis und Tiefblau mit goldener Rosette
    n = 30
    u, v = grid()
    uu, vv = u + 0.0035 * noise(26, 26, 521), v + 0.0035 * noise(26, 26, 522)
    x, y = np.mod(uu, 1) * n, np.mod(vv, 1) * n
    i, j = np.floor(x).astype(int) % n, np.floor(y).astype(int) % n
    fx, fy = x - np.floor(x), y - np.floor(y)
    e = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)) * N / n
    m = smooth(0.7, 2.3, e)
    ci, cj = i + 0.5 - n / 2, j + 0.5 - n / 2
    r, a = np.hypot(ci, cj), np.arctan2(cj, ci)
    petal = 8.4 + 3.1 * np.cos(a * 8)
    band = np.maximum(np.abs(ci), np.abs(cj))
    ident = j * n + i
    pal = lambda *c: np.array([hexrgb(q) for q in c])
    sea, gold, white, deep = pal(0x2F9C96, 0x3FB0A6, 0x268A8C, 0x57BFB0), pal(0xD9A941, 0xE8C062, 0xC8923A), pal(0xEFE7D2, 0xE2D7BC), pal(0x1F5C7A, 0x246A88, 0x1B4F6C)
    t = per_id(ident, 523)
    take = lambda p: p[(t * len(p)).astype(int)]
    c = take(sea)
    c = np.where((r < petal)[..., None], take(deep), c)
    c = np.where((np.abs(r - petal) < 0.75)[..., None], take(gold), c)
    c = np.where((r < 3.2)[..., None], take(gold), c)
    c = np.where((r < 1.6)[..., None], take(white), c)
    c = np.where((band > 13.4)[..., None], take(gold), c)
    c = np.where(((band > 11.6) & (band < 13.4))[..., None], np.where((((i + j) % 4) < 2)[..., None], take(white), take(deep)), c)
    c = c * (0.86 + 0.26 * per_id(ident, 524))[..., None] * (1 + 0.05 * fbm(60, 2, 525))[..., None]
    lost = (per_id(ident, 526) > 0.965)
    m = m * (1 - lost)
    alb = lerp(fill(0x9C917C) * (1 + 0.1 * fbm(70, 2, 527))[..., None], c, m)
    h = m * (0.72 + 0.16 * per_id(ident, 528, -1, 1) + 0.25 * per_id(ident, 529, -1, 1) * (fx - 0.5) + 0.25 * per_id(ident, 530, -1, 1) * (fy - 0.5))
    return result(alb, h, 4.5, 0.03, (80, 72))



def lit(res, sun=(0.55, 0.45, 0.70)):
    s = np.array(sun) / np.linalg.norm(sun)
    nx, ny, nz = normal_from_height(res['h'], res['strength'])
    ndl = np.clip(nx * s[0] + ny * s[1] + nz * s[2], 0, 1)
    lin = res['alb'] ** 2.2
    out = lin * (ndl[..., None] * np.array([1.25, 1.12, 0.92]) + (0.28 + 0.12 * ny)[..., None] * np.array([0.75, 0.88, 1.1]))
    return np.clip(out, 0, 1) ** (1 / 2.2)


def save(name, res):
    OUT.mkdir(parents=True, exist_ok=True)
    qc, qh = res['q']
    Image.fromarray((res['alb'] * 255 + 0.5).astype(np.uint8)).save(OUT / f'{name}.c.webp', quality=qc, method=6)
    Image.fromarray((res['h'] * 255 + 0.5).astype(np.uint8)).convert('RGB').save(OUT / f'{name}.h.webp', quality=qh, method=6)
    a, b = (OUT / f'{name}.c.webp').stat().st_size, (OUT / f'{name}.h.webp').stat().st_size
    m = (res['alb'] ** 2.2).reshape(-1, 3).mean(0)
    print(f'{name:12s} {a / 1024:6.1f} + {b / 1024:5.1f} kB   mittel(lin) {m.round(3)}  staerke {res["strength"]}', flush=True)
    return a + b


if __name__ == '__main__':
    args = sys.argv[1:]
    sheet = None
    if '--blatt' in args:
        i = args.index('--blatt')
        sheet = args[i + 1]
        del args[i:i + 2]
    names = args or list(LAYERS)
    total = 0
    tiles = []
    for n in names:
        res = LAYERS[n]()
        total += save(n, res)
        if sheet:
            im = lit(res)
            tiles.append(np.tile(im, (1, 1, 1)))
    print(f'gesamt {total / 1024:.0f} kB')
    if sheet:
        cols = min(len(tiles), 5)
        rows = -(-len(tiles) // cols)
        out = np.zeros((rows * N, cols * N, 3))
        for i, t in enumerate(tiles):
            y, x = i // cols * N, i % cols * N
            out[y:y + N, x:x + N] = t
        Image.fromarray((out * 255).astype(np.uint8)).save(sheet)
