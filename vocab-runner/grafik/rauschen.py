"""Kachelbares Rauschen und kleine Bild-Helfer (alles periodisch, damit Texturen nahtlos aneinanderpassen)."""
import numpy as np
from numba import njit, prange
from scipy import ndimage

N = 512


def rng(seed):
    return np.random.default_rng(seed)


def grid(n=N):
    """u nach rechts, v nach unten, je 0–1 (Pixelmitten)."""
    a = (np.arange(n) + 0.5) / n
    return np.meshgrid(a, a)


@njit(cache=True, parallel=True)
def _gradnoise(u, v, fx, fy, gx, gy):
    h, w = u.shape
    out = np.empty((h, w))
    for j in prange(h):
        for i in range(w):
            x = u[j, i] * fx
            y = v[j, i] * fy
            xi = int(np.floor(x))
            yi = int(np.floor(y))
            xf = x - xi
            yf = y - yi
            a = xf * xf * xf * (xf * (xf * 6 - 15) + 10)
            b = yf * yf * yf * (yf * (yf * 6 - 15) + 10)
            x0 = xi % fx
            x1 = (xi + 1) % fx
            y0 = yi % fy
            y1 = (yi + 1) % fy
            n00 = gx[y0, x0] * xf + gy[y0, x0] * yf
            n10 = gx[y0, x1] * (xf - 1) + gy[y0, x1] * yf
            n01 = gx[y1, x0] * xf + gy[y1, x0] * (yf - 1)
            n11 = gx[y1, x1] * (xf - 1) + gy[y1, x1] * (yf - 1)
            out[j, i] = (n00 * (1 - a) + n10 * a) * (1 - b) + (n01 * (1 - a) + n11 * a) * b
    return out


def noise(fx, fy=None, seed=0, n=N, u=None, v=None):
    """Gradientenrauschen mit fx × fy Zellen je Kachel, etwa −0,7 … 0,7."""
    fy = fy or fx
    r = rng(seed * 7919 + fx * 31 + fy)
    a = r.random((fy, fx)) * np.pi * 2
    if u is None:
        u, v = grid(n)
    return _gradnoise(np.mod(u, 1.0), np.mod(v, 1.0), fx, fy, np.cos(a), np.sin(a))


def fbm(fx, octaves=4, seed=0, gain=0.5, fy=None, n=N, u=None, v=None):
    fy = fy or fx
    out = 0
    amp = 1.0
    tot = 0.0
    for o in range(octaves):
        out = out + amp * noise(fx * 2**o, fy * 2**o, seed + o * 101, n, u, v)
        tot += amp
        amp *= gain
    return out / tot * 1.6


@njit(cache=True, parallel=True)
def _worley(u, v, fx, fy, px, py):
    h, w = u.shape
    f1 = np.empty((h, w))
    f2 = np.empty((h, w))
    ident = np.empty((h, w), np.int64)
    dx = np.empty((h, w))
    dy = np.empty((h, w))
    asp = fx / fy
    for j in prange(h):
        for i in range(w):
            x = u[j, i] * fx
            y = v[j, i] * fy
            xi = int(np.floor(x))
            yi = int(np.floor(y))
            b1 = 1e9
            b2 = 1e9
            bi = 0
            bx = 0.0
            by = 0.0
            for oy in range(-2, 3):
                for ox in range(-2, 3):
                    cx = (xi + ox) % fx
                    cy = (yi + oy) % fy
                    ex = xi + ox + px[cy, cx] - x
                    ey = yi + oy + py[cy, cx] - y
                    d = ex * ex + ey * ey
                    if d < b1:
                        b2 = b1
                        b1 = d
                        bi = cy * fx + cx
                        bx = ex
                        by = ey
                    elif d < b2:
                        b2 = d
            f1[j, i] = np.sqrt(b1)
            f2[j, i] = np.sqrt(b2)
            ident[j, i] = bi
            dx[j, i] = -bx
            dy[j, i] = -by
    return f1, f2, ident, dx, dy


def worley(fx, fy=None, seed=0, jitter=0.85, n=N, u=None, v=None):
    """Zellrauschen: Abstand zum nächsten/zweitnächsten Punkt, Zellnummer, Lage in der Zelle."""
    fy = fy or fx
    r = rng(seed * 104729 + 17)
    px = 0.5 + (r.random((fy, fx)) - 0.5) * jitter
    py = 0.5 + (r.random((fy, fx)) - 0.5) * jitter
    if u is None:
        u, v = grid(n)
    return _worley(np.mod(u, 1.0), np.mod(v, 1.0), fx, fy, px, py)


def per_id(ident, seed, lo=0.0, hi=1.0):
    """Ein fester Zufallswert je Zelle."""
    r = rng(seed)
    t = r.random(int(ident.max()) + 1) * (hi - lo) + lo
    return t[ident]


def blur(a, s):
    if a.ndim == 3:
        return np.stack([blur(a[..., k], s) for k in range(a.shape[2])], -1)
    return ndimage.gaussian_filter(a, s, mode='wrap')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    if isinstance(t, np.ndarray) and t.ndim == 2 and (np.ndim(a) == 1 or np.ndim(b) == 1 or np.ndim(a) == 3 or np.ndim(b) == 3):
        t = t[..., None]
    return a + (b - a) * t


def normal_from_height(h, strength):
    """Höhe (beliebige Einheit) → Normale (x nach rechts, y nach OBEN im Bild)."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    nx, ny, nz = -gx, gy, np.ones_like(h)
    k = 1 / np.sqrt(nx * nx + ny * ny + nz * nz)
    return nx * k, ny * k, nz * k


def cavity(h, scales=(2, 5, 12)):
    """Vertiefungen dunkler, Erhebungen heller (unechte Verdeckung aus der Höhe), etwa −1 … 1."""
    out = 0
    for s in scales:
        d = h - blur(h, s)
        out = out + d / (np.std(d) * 2.2 + 1e-6)
    return np.clip(out / len(scales), -1.5, 1.5)


@njit(cache=True)
def stroke(col, hei, alp, cx, cy, ang, length, width, r, g, b, h, tip, soft, mid):
    """Ein Blatt/Halm: spitz zulaufende Ellipse mit Mittelrippe, übermalt Tieferes. Periodisch."""
    n = col.shape[0]
    ca, sa = np.cos(ang), np.sin(ang)
    rad = int(np.ceil(max(length, width))) + 2
    x0, y0 = int(np.floor(cx)), int(np.floor(cy))
    for j in range(y0 - rad, y0 + rad + 1):
        for i in range(x0 - rad, x0 + rad + 1):
            dx = i + 0.5 - cx
            dy = j + 0.5 - cy
            t = (dx * ca + dy * sa) / length  # −1 … 1 entlang
            if t < -1 or t > 1:
                continue
            s = (-dx * sa + dy * ca) / width
            # Umriss: vorn spitz (tip), hinten rund
            w = (1 - t * t) ** 0.5 * (1 - tip * 0.5 * (t + 1))
            if w <= 0:
                continue
            d = abs(s) / w
            if d >= 1:
                continue
            a = min(1.0, (1 - d) * soft)
            jj, ii = j % n, i % n
            shade = 1.0 + mid * (0.5 - d) + 0.12 * s / w
            if alp[jj, ii] > 0 or True:
                col[jj, ii, 0] += (r * shade - col[jj, ii, 0]) * a
                col[jj, ii, 1] += (g * shade - col[jj, ii, 1]) * a
                col[jj, ii, 2] += (b * shade - col[jj, ii, 2]) * a
                hei[jj, ii] += (h + 0.35 * (1 - d * d) - hei[jj, ii]) * a
                alp[jj, ii] = max(alp[jj, ii], a)


def hexrgb(c):
    return np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255]) / 255.0


def fill(c, n=N):
    return np.ones((n, n, 3)) * (hexrgb(c) if isinstance(c, int) else np.asarray(c))
