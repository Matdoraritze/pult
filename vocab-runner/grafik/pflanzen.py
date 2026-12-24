"""Blattwerk mit Deckung: Laubbüschel, Nadelzweige, Efeu, Blüten, Gräser – und für die Tempelstadt Palmwedel, Riesenblätter,
Lianen. Ergebnis: ../src/game/assets/blatt.c.webp (Farbe) und blatt.a.webp (Deckung) sowie dschungel.c/.a.webp, je 1024². Getrennt, weil Safari in Bildern mit Deckung die Farbe unter durchsichtigen Stellen
verwirft: Ferne Bäume bekämen dunkle Ränder."""
import sys
from pathlib import Path

import numpy as np
from numba import njit
from PIL import Image
from scipy import ndimage

from rauschen import hexrgb, rng

OUT = Path(__file__).resolve().parent.parent / 'src/game/assets'
S = 1024


@njit(cache=True)
def leaf(col, alp, cx, cy, ang, length, width, r, g, b, heart, light, rib):
    """Blatt ab dem Stiel (cx, cy) in Richtung ang: Umriss je nach heart herzförmig oder schmal, mit Mittelrippe."""
    n = col.shape[0]
    ca, sa = np.cos(ang), np.sin(ang)
    rad = int(length + width) + 2
    for j in range(max(0, int(cy) - rad), min(n, int(cy) + rad + 1)):
        for i in range(max(0, int(cx) - rad), min(n, int(cx) + rad + 1)):
            dx = i + 0.5 - cx
            dy = j + 0.5 - cy
            t = (dx * ca + dy * sa) / length
            if t < -0.06 or t > 1:
                continue
            s = (-dx * sa + dy * ca) / width
            tt = max(t, 0.0)
            # breiteste Stelle bei 0,3 (herzförmig) bis 0,5
            p = tt ** (0.42 + 0.25 * (1 - heart)) * (1 - tt) ** 0.85 * 1.95
            if t < 0:
                p = 0.10
            if p <= 0:
                continue
            d = abs(s) / p
            if d >= 1:
                continue
            a = min(1.0, (1 - d) * p * width * 0.9)
            side = 1.0 if s > 0 else -1.0
            vein = 0.05 * np.sin((t * 9.0 - abs(s) * 2.2) * 3.14159)
            shade = light * (1.0 + 0.13 * side * (1 - d) + vein + rib * max(0.0, 1 - abs(s) * width / 1.3) + 0.08 * (t - 0.4))
            col[j, i, 0] += (r * shade - col[j, i, 0]) * a
            col[j, i, 1] += (g * shade - col[j, i, 1]) * a
            col[j, i, 2] += (b * shade - col[j, i, 2]) * a
            alp[j, i] = max(alp[j, i], a)


@njit(cache=True)
def line(col, alp, x0, y0, x1, y1, w0, w1, r, g, b):
    n = col.shape[0]
    k = int(max(abs(x1 - x0), abs(y1 - y0)) * 1.5) + 2
    for q in range(k):
        t = q / (k - 1)
        x, y, w = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w0 + (w1 - w0) * t
        for j in range(max(0, int(y - w - 1)), min(n, int(y + w + 2))):
            for i in range(max(0, int(x - w - 1)), min(n, int(x + w + 2))):
                d = np.sqrt((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2)
                a = min(1.0, max(0.0, w + 0.5 - d))
                if a > 0:
                    sh = 0.8 + 0.4 * (y - j) / max(w, 1) * 0.3
                    col[j, i, 0] += (r * sh - col[j, i, 0]) * a
                    col[j, i, 1] += (g * sh - col[j, i, 1]) * a
                    col[j, i, 2] += (b * sh - col[j, i, 2]) * a
                    alp[j, i] = max(alp[j, i], a)


def tile(n):
    return np.zeros((n, n, 3)), np.zeros((n, n))


def cluster(seed, count, length, width, colors, heart=1.0, spread=1.0, n=512, twigs=9):
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in colors]
    c0 = np.array([n * 0.5, n * 0.52])
    ends = []
    for q in range(twigs):
        a = (q + r.random() * 0.7) / twigs * 2 * np.pi
        l = n * (0.22 + 0.17 * r.random()) * spread
        e = c0 + np.array([np.cos(a), np.sin(a)]) * l
        line(col, alp, c0[0], c0[1], e[0], e[1], 3.4, 1.2, 0.30, 0.22, 0.14)
        ends.append((a, l))
    items = []
    for q in range(count):
        a, l = ends[int(r.integers(0, twigs))]
        t = r.random() ** 0.62
        p = c0 + np.array([np.cos(a), np.sin(a)]) * l * t + r.normal(size=2) * n * 0.030
        d = np.hypot(*(p - c0)) / (n * 0.5)
        items.append((r.random() * 0.75 + 0.25 * d, p, a + r.normal() * 0.85))
    items.sort(key=lambda z: z[0])
    for q, (h, p, a) in enumerate(items):
        k = q / count
        c = pal[int(r.random() * len(pal))]
        light = 0.42 + 0.66 * k**0.9
        s = 0.75 + 0.5 * r.random()
        leaf(col, alp, p[0], p[1], a, length * s, width * s, c[0], c[1], c[2], heart, light * (0.9 + 0.2 * r.random()), 0.22)
    return col, alp


def conifer(seed, n=512):
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in (0x2F5B3A, 0x3E7046, 0x558A54, 0x6F9F62)]
    # Hauptzweig von links nach rechts, Seitenzweige schräg nach vorn
    y0 = n * 0.5
    rows = []
    for q in range(26):
        t = q / 25
        x = n * (0.06 + 0.86 * t)
        for sgn in (-1, 1):
            l = n * 0.40 * (1 - t) ** 0.75 * (0.8 + 0.3 * r.random()) + n * 0.03
            rows.append((r.random(), x, sgn, l))
    rows.sort()
    line(col, alp, n * 0.02, y0, n * 0.95, y0, 5, 1.5, 0.30, 0.22, 0.15)
    for k, (_, x, sgn, l) in enumerate(rows):
        a = sgn * (0.95 + 0.12 * r.normal())
        ex, ey = x + np.cos(a) * l, y0 + np.sin(a) * l
        line(col, alp, x, y0, ex, ey, 2.2, 1.0, 0.32, 0.25, 0.16)
        m = int(l / 3.4)
        for i in range(m):
            t = (i + r.random()) / m
            px, py = x + (ex - x) * t, y0 + (ey - y0) * t
            c = pal[int(r.random() ** 0.9 * 4)]
            for s2 in (-1, 1):
                leaf(col, alp, px, py, a + s2 * (0.62 + 0.2 * r.random()), 19 * (1 - 0.4 * t) + 5, 2.3, c[0], c[1], c[2], 0.0, 0.55 + 0.55 * k / len(rows) + 0.12 * r.random(), 0.1)
    return col, alp


def blossoms(seed, n=256):
    """Blumen über Blattgrün – Blüten hell und neutral, damit das Spiel sie einfärben kann."""
    r = rng(seed)
    col, alp = tile(n)
    g = [hexrgb(c) for c in (0x4F8030, 0x6A9C3C, 0x3F6B27)]
    for q in range(120):
        c = g[int(r.random() * 3)]
        x = n * (0.12 + 0.76 * r.random())
        leaf(col, alp, x, n * (0.98 - 0.15 * r.random()), -np.pi / 2 + r.normal() * 0.4, n * (0.22 + 0.4 * r.random()), 7, c[0], c[1], c[2], 0.2, 0.45 + 0.6 * q / 120, 0.2)
    for q in range(26):
        x, y = n * (0.13 + 0.74 * r.random()), n * (0.13 + 0.5 * r.random())
        R = n * (0.055 + 0.02 * r.random())
        for k in range(6):
            a = k / 6 * 2 * np.pi + r.random() * 0.3
            leaf(col, alp, x, y, a, R * 1.25, R * 0.72, 0.98, 0.95, 0.95, 0.9, 0.82 + 0.2 * r.random(), -0.12)
        leaf(col, alp, x - R * 0.28, y, 0.0, R * 0.56, R * 0.36, 0.98, 0.78, 0.22, 0.6, 1.0, 0.0)
    return col, alp


def tuft(seed, n=256):
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in (0x55852E, 0x77A83E, 0x93B84E, 0xB8C76A, 0x638F33)]
    for q in range(150):
        c = pal[int(r.random() * 5)]
        x = n * (0.5 + 0.20 * r.normal())
        leaf(col, alp, x, n * 0.995, -np.pi / 2 + (x / n - 0.5) * 1.3 + r.normal() * 0.18, n * (0.35 + 0.6 * r.random()), 4.4, c[0], c[1], c[2], 0.0, 0.40 + 0.7 * q / 150, 0.2)
    return col, alp


def ivy(seed, n=256):
    return cluster(seed, 95, 40, 19, (0x2F5A2B, 0x3F7034, 0x568743, 0x34632F), 1.0, 1.12, n, 9)


def fern(seed, n=256):
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in (0x3F7430, 0x5A9040, 0x79AC4E)]
    for q in range(13):
        a = -np.pi / 2 + (q / 12 - 0.5) * 2.5
        L = n * (0.44 + 0.10 * r.random())
        k = 26
        for i in range(k):
            t = i / k
            x = n * 0.5 + np.cos(a) * L * t
            y = n * 0.96 + np.sin(a) * L * t * 1.25 + 24 * t * t * abs(np.cos(a))
            c = pal[int(r.random() * 3)]
            for s in (-1, 1):
                leaf(col, alp, x, y, a + s * 1.15, n * 0.12 * (1 - t) ** 0.7 + 3, 5.2, c[0], c[1], c[2], 0.2, 0.55 + 0.5 * r.random(), 0.15)
    return col, alp


def palm(seed, n=512):
    """Palmwedel von links (Stiel) nach rechts (Spitze): Rippe mit langen, schmalen Fiedern, die zur Spitze kürzer werden."""
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in (0x3E7A32, 0x57923A, 0x79AE45, 0x9DC257, 0x4A8538)]
    y0 = n * 0.5
    rows = []
    for q in range(46):
        t = q / 45
        for sgn in (-1, 1):
            rows.append((t + r.random() * 0.12, n * (0.10 + 0.74 * t), sgn, n * (0.44 * np.sin(np.pi * (0.16 + 0.80 * t)) ** 0.8 + 0.05)))
    rows.sort(reverse=True)
    for k, (_, x, sgn, l) in enumerate(rows):
        c = pal[int(r.random() * 5)]
        t = (x / n - 0.10) / 0.74
        a = sgn * (1.18 - 0.78 * t + 0.05 * r.normal())
        leaf(col, alp, x, y0 + sgn * 2, a, l * (0.92 + 0.12 * r.random()), 10.5 - 3 * t, c[0], c[1], c[2], 0.1, 0.62 + 0.42 * k / len(rows) + 0.10 * r.random(), 0.3)
    line(col, alp, 0, y0, n * 0.90, y0, 6.5, 1.4, 0.62, 0.66, 0.30)
    return col, alp


def broad(seed, n=512):
    """Fächer aus breiten, eingeschnittenen Riesenblättern, unten verankert."""
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in (0x2F6B33, 0x3F8040, 0x5B9A48, 0x74AE50)]
    order = [0.0, 1.0, 0.16, 0.84, 0.33, 0.67, 0.5, 0.24, 0.76]
    for q, f in enumerate(order):
        a = -np.pi / 2 + (f - 0.5) * 2.3 + r.normal() * 0.04
        stem = n * (0.16 + 0.10 * r.random()) * (1.15 if q < 7 else 0.6)
        x0, y0 = n * 0.5, n * 0.97
        x1, y1 = x0 + np.cos(a) * stem, y0 + np.sin(a) * stem
        line(col, alp, x0, y0, x1, y1, 5, 3.4, 0.42, 0.52, 0.24)
        c = pal[int(r.random() * 4)]
        L, W = n * (0.33 + 0.09 * r.random()), n * (0.13 + 0.03 * r.random())
        before = alp.copy(), col.copy()
        leaf(col, alp, x1, y1, a, L, W, c[0], c[1], c[2], 0.95, 0.66 + 0.40 * q / len(order), 0.5)
        # Einschnitte: keilförmige Lücken vom Rand zur Rippe
        yy, xx = np.mgrid[0:n, 0:n] + 0.5
        t = ((xx - x1) * np.cos(a) + (yy - y1) * np.sin(a)) / L
        s = (-(xx - x1) * np.sin(a) + (yy - y1) * np.cos(a)) / W
        cut = np.zeros((n, n), bool)
        for i in range(5):
            tc = 0.26 + i * 0.135
            cut |= np.abs(t - tc - 0.16 * np.abs(s)) < 0.030 * np.clip((np.abs(s) - 0.34) / 0.4, 0, 1)
        cut &= (t > 0) & (t < 1) & (np.abs(s) < 1.3)
        alp[cut], col[cut] = before[0][cut], before[1][cut]
    return col, alp


def vine(seed, n=256):
    """Hängende Liane: mehrere Ranken von oben nach unten mit Blattpaaren."""
    r = rng(seed)
    col, alp = tile(n)
    pal = [hexrgb(c) for c in (0x3E7032, 0x55893C, 0x74A448, 0x93B954)]
    for q in range(7):
        x = n * (0.12 + 0.76 * (q + r.random() * 0.6) / 7)
        end = n * (0.55 + 0.42 * r.random())
        ph, am = r.random() * 6, n * 0.03
        y, side = 0.0, 1
        px, py = x, 0.0
        while y < end:
            y += 9 + 5 * r.random()
            nx = x + am * np.sin(ph + y / n * 7)
            line(col, alp, px, py, nx, y, 1.6, 1.4, 0.33, 0.30, 0.16)
            px, py = nx, y
            side = -side
            c = pal[int(r.random() * 4)]
            z = 1 - 0.35 * y / n
            leaf(col, alp, nx, y, np.pi / 2 + side * (0.85 + 0.3 * r.random()), 27 * z, 11 * z, c[0], c[1], c[2], 0.8, 0.62 + 0.45 * r.random(), 0.25)
    return col, alp


def orchids(seed, n=256):
    """Große helle Blüten über breitem Blattgrün – das Spiel färbt sie ein."""
    r = rng(seed)
    col, alp = tile(n)
    g = [hexrgb(c) for c in (0x3F8040, 0x5B9A48, 0x2F6B33)]
    for q in range(26):
        c = g[int(r.random() * 3)]
        leaf(col, alp, n * (0.3 + 0.4 * r.random()), n * 0.99, -np.pi / 2 + (q / 25 - 0.5) * 2.2, n * (0.35 + 0.3 * r.random()), 15, c[0], c[1], c[2], 0.4, 0.5 + 0.5 * q / 26, 0.3)
    for q in range(9):
        x, y = n * (0.18 + 0.64 * ((q * 0.38) % 1)), n * (0.17 + 0.42 * r.random())
        R = n * (0.088 + 0.03 * r.random())
        for k in range(5):
            a = k / 5 * 2 * np.pi + q
            leaf(col, alp, x, y, a, R * 1.35, R * 0.86, 0.98, 0.94, 0.95, 0.9, 0.84 + 0.18 * r.random(), -0.16)
        leaf(col, alp, x, y, -np.pi / 2 + r.normal() * 0.6, R * 0.75, R * 0.22, 0.98, 0.76, 0.20, 0.5, 1.0, 0.0)
    return col, alp


def sheet(name, tiles, quality=70):
    C, A = np.zeros((S, S, 3)), np.zeros((S, S))
    for x, y, t in tiles:
        n = t[0].shape[0]
        C[y:y + n, x:x + n], A[y:y + n, x:x + n] = t
    # Farbe unter die Ränder ziehen
    f = C * A[..., None]
    w = A.copy()
    fill_c = np.zeros_like(C)
    done = np.zeros((S, S), bool)
    for s in (2, 5, 12, 30):
        b = ndimage.gaussian_filter(f, (s, s, 0)) / np.maximum(ndimage.gaussian_filter(w, s), 1e-4)[..., None]
        ok = (ndimage.gaussian_filter(w, s) > 0.02) & ~done
        fill_c[ok] = b[ok]
        done |= ok
    col = np.where(A[..., None] > 0.5, C, np.clip(fill_c, 0, 1))
    img = np.concatenate([np.clip(col, 0, 1), np.clip(A, 0, 1)[..., None]], -1)
    im = Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGBA')
    im.convert('RGB').save(OUT / f'{name}.c.webp', quality=quality, method=6)
    # 16 Stufen genügen für weiche Ränder
    cover = Image.fromarray((np.round(np.clip(A, 0, 1) * 15) * 17).astype(np.uint8), 'L')
    cover.save(OUT / f'{name}.a.webp', lossless=True, quality=100, method=6)
    for q in ('c', 'a'):
        print(name, q, (OUT / f'{name}.{q}.webp').stat().st_size // 1024, 'kB')
    if '--bild' in sys.argv:
        bg = Image.new('RGBA', (S, S), (120, 150, 190, 255))
        Image.alpha_composite(bg, im).convert('RGB').save(f"{sys.argv[sys.argv.index('--bild') + 1]}-{name}.png")


if __name__ == '__main__':
    want = [a for a in sys.argv[1:] if a in ('blatt', 'dschungel')] or ['blatt', 'dschungel']
    if 'blatt' in want:
        linden = (0x4C7A2C, 0x5F9135, 0x79A942, 0x8FBB50, 0x567F31)
        sheet('blatt', [
            (0, 0, cluster(1, 250, 54, 27, linden)),
            (512, 0, cluster(2, 170, 60, 30, linden, 0.9, 1.05)),
            (0, 512, conifer(3)),
            (512, 512, blossoms(4)),
            (768, 512, tuft(5)),
            (512, 768, ivy(6)),
            (768, 768, fern(7)),
        ])
    if 'dschungel' in want:
        canopy = (0x34702F, 0x4A8838, 0x66A043, 0x86B84E, 0x3F7A34)
        sheet('dschungel', [
            (0, 0, cluster(11, 190, 78, 25, canopy, 0.55, 1.02, 512, 10)),
            (512, 0, broad(12)),
            (0, 512, palm(13)),
            (512, 512, orchids(14)),
            (768, 512, tuft(15)),
            (512, 768, vine(16)),
            (768, 768, fern(17)),
        ])
