"""Modellierkern für die Figuren: Körper als Abstandsfelder (SDF).

Eine Figur besteht aus Teilen (Haut, Haare, Pulli, Schuhe …), jedes Teil aus Grundformen, die weich ineinander
übergehen, sich abschneiden, falten oder rippen. Farben und Glanz werden als Flächen aufgemalt. Aus dem Abstandsfeld
entstehen Netz, Normalen, Verschattung und Farbe – alles aus derselben Quelle, ohne fremde Vorlagen.
"""
import math

import numpy as np
from numba import njit, prange

# Spalten einer Grundform
TYPE, OP, K, TX = 0, 1, 2, 3  # TX..TX+2 Lage, 6..14 Drehung (Welt → Form)
R0 = 6
P0 = 15  # 16 Kennwerte
SIDE, BR, BX = 31, 32, 33  # nur auf dieser Körperseite, Hüllkugel (Radius, Mitte 33..35)
CR = 36  # Farbe rgb, Glanz, Metall (0 Haut · 0,5 Stoff · 1 Metall), Leuchten, Deckung, weicher Rand
STR = 45  # Strähnen auf gebogenen Strängen: Höhe, Abstand
W = 48

ELL, CONE, BOX, CYL, TORUS, BEZ, STAR, PLANE, ARC = range(9)
RIBS, RING, FOLDS, NOISE, STRANDS, WEAVE, GROOVE, STITCH = 20, 21, 22, 23, 24, 25, 26, 27
UNION, CUT, CLIP, DISP, PAINT, SHELL, BUMP = range(7)


def norm(v):
    v = np.asarray(v, float)
    return v / max(1e-12, np.linalg.norm(v))


def frame_y(d, x=(1, 0, 0)):
    """Drehmatrix (Zeilen = Achsen der Form in Weltkoordinaten), y zeigt nach d, x möglichst nach x."""
    y = norm(d)
    x = np.asarray(x, float)
    if abs(np.dot(norm(x), y)) > 0.98:
        x = np.array([0.0, 0.0, 1.0])
    x = norm(x - y * np.dot(x, y))
    return np.array([x, y, np.cross(x, y)])


def euler(rx=0.0, ry=0.0, rz=0.0):
    """Drehung der Form (Grad): erst z, dann x, dann y. Rückgabe Welt → Form."""
    a, b, c = (math.radians(v) for v in (rx, ry, rz))
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return (Y @ X @ Z).T


def col(h):
    """0xrrggbb → linear"""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Part:
    """Ein Teil der Figur. mirror: linke und rechte Seite gleich (Formen nur für x ≥ 0 angeben);
    ein Wert < 1 rundet zusätzlich die Naht in der Mitte über diese Breite (Gesichter)."""

    def __init__(self, name, color, gloss=0.25, metal=0.5, emit=0.0, skin='body', mirror=False, importance=1.0):
        self.name, self.skin, self.mirror, self.importance = name, skin, mirror, importance
        self.color = [*col(color), gloss, metal, emit]
        self.rows = []
        self.side = 0

    def row(self, typ, op, k, pos, rot, params, bound, center=None, side=None):
        r = np.zeros(W)
        r[TYPE], r[OP], r[K] = typ, op, k
        r[TX:TX + 3] = pos
        r[R0:R0 + 9] = (np.eye(3) if rot is None else np.asarray(rot, float)).ravel()
        r[P0:P0 + len(params)] = params
        r[SIDE] = self.side if side is None else side
        r[BR] = bound
        r[BX:BX + 3] = pos if center is None else center
        self.rows.append(r)
        return self

    # ---- Formen
    def ell(self, c, r, k=0.02, rot=None, op=UNION, side=None):
        r = (r, r, r) if np.isscalar(r) else r
        return self.row(ELL, op, k, c, rot, r, max(r), side=side)

    def cone(self, a, b, r1, r2, k=0.02, sx=1.0, sz=1.0, x=(1, 0, 0), op=UNION, side=None):
        a, b = np.asarray(a, float), np.asarray(b, float)
        h = float(np.linalg.norm(b - a))
        m = max(r1, r2) * max(1, sx, sz)
        return self.row(CONE, op, k, a, frame_y(b - a, x), (h, r1, r2, sx, sz), h / 2 + m, (a + b) / 2, side)

    def chain(self, pts, radii, k=0.02, **kw):
        for i in range(len(pts) - 1):
            self.cone(pts[i], pts[i + 1], radii[i], radii[i + 1], k if i else kw.pop('k0', k), **kw)
        return self

    def box(self, c, h, r=0.01, k=0.0, rot=None, taper=(0, 0), op=UNION, side=None):
        b = float(np.linalg.norm(h)) * (1 + max(abs(taper[0]), abs(taper[1])))
        return self.row(BOX, op, k, c, rot, (*h, r, *taper), b, side=side)

    def cyl(self, c, r, h, e=0.004, k=0.0, rot=None, sx=1.0, sz=1.0, taper=0.0, op=UNION, side=None):
        """Zylinder um die y-Achse, h = halbe Höhe, e = Rundung der Kanten."""
        b = math.hypot(r * (1 + abs(taper)) * max(sx, sz), h)
        return self.row(CYL, op, k, c, rot, (r, h, e, sx, sz, taper), b, side=side)

    def rod(self, a, b, r, e=0.002, k=0.0, op=UNION, side=None):
        a, b = np.asarray(a, float), np.asarray(b, float)
        return self.cyl((a + b) / 2, r, float(np.linalg.norm(b - a)) / 2, e, k, frame_y(b - a), op=op, side=side)

    def torus(self, c, Rx, Rz, r, ry=None, k=0.0, rot=None, op=UNION, side=None):
        ry = r if ry is None else ry
        return self.row(TORUS, op, k, c, rot, (Rx, Rz, r, ry), max(Rx, Rz) + max(r, ry), side=side)

    def bez(self, a, b, c, r0, r1, r2, k=0.01, flat=1.0, n=(0, 0, 1), op=UNION, side=None):
        """Gebogener Strang von a über b nach c; flat > 1 drückt ihn entlang n flach."""
        a, b, c = (np.asarray(v, float) for v in (a, b, c))
        lo, hi = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
        m = (lo + hi) / 2
        return self.row(BEZ, op, k, m, None, (*(a - m), *(b - m), *(c - m), r0, r1, r2, flat, *norm(n)), float(np.linalg.norm(hi - lo)) / 2 + max(r0, r1, r2), side=side)

    def star(self, c, n, R, r, h, e=0.0, k=0.0, rot=None, op=UNION, side=None):
        return self.row(STAR, op, k, c, rot, (n, R, r, h, e), math.hypot(R, h) + e, side=side)

    def plane(self, c, up, k=0.0, op=CLIP, side=None):
        """Halbraum unterhalb der Ebene bleibt (CLIP) bzw. fällt weg (CUT)."""
        return self.row(PLANE, op, k, c, frame_y(up), (), 1e3, side=side)

    def arc(self, c, R, r, deg, k=0.0, rot=None, ry=None, op=UNION, side=None):
        """Bogenstück im Ring um z, symmetrisch zu +y, halber Öffnungswinkel deg; ry = Dicke entlang z."""
        a = math.radians(deg)
        ry = r if ry is None else ry
        return self.row(ARC, op, k, c, rot, (R, r, math.sin(a), math.cos(a), ry), R + max(r, ry), side=side)

    # ---- Oberfläche verformen (region = Halbachsen des Wirkbereichs in Formkoordinaten)
    def disp(self, typ, c, region, amp, period, rot=None, extra=(0, 0, 0), bump=False, side=None):
        region = (region,) * 3 if np.isscalar(region) else region
        return self.row(typ, BUMP if bump else DISP, 0, c, rot, (*region, amp, period, *extra), max(region), side=side)

    def hit(self, o, d, lift=0.0):
        """Auf die Oberfläche legen: von o in Richtung d, bis das Teil getroffen ist; lift = Abstand davor"""
        P = np.array(self.rows)
        P[:, W - 1] = self.mirror
        o, d = np.asarray(o, float), norm(d)
        t = 0.0
        for _ in range(300):
            v = part_d(P, 0, len(P), *(o + d * t), False)
            if v < 0.0002:
                break
            t += v * 0.7
            if t > 1.0:
                raise ValueError(f'{self.name}: nichts getroffen von {o}')
        return o + d * (t - lift)

    def shell(self, t):
        """macht aus dem bisherigen Körper eine Schale der Dicke t (nach innen)"""
        return self.row(PLANE, SHELL, t, (0, 0, 0), None, (), 1e3)

    # ---- bemalen
    def paint(self, color, gloss=None, metal=None, emit=None, soft=0.0008, alpha=1.0, grow=0.0):
        """Färbt die zuletzt zugefügte(n) Form(en) um: p.paint(...) direkt nach p.ell(..., op=PAINT)."""
        r = self.rows[-1]
        r[OP] = PAINT
        r[CR:CR + 3] = col(color)
        r[CR + 3] = self.color[3] if gloss is None else gloss
        r[CR + 4] = self.color[4] if metal is None else metal
        r[CR + 5] = self.color[5] if emit is None else emit
        r[CR + 6] = alpha
        r[CR + 7] = soft
        r[CR + 8] = grow
        return self


class Figure:
    def __init__(self, name):
        self.name = name
        self.parts = []
        self.eyes = []

    def part(self, *a, **kw):
        p = Part(*a, **kw)
        self.parts.append(p)
        return p

    def __getitem__(self, name):
        return next(p for p in self.parts if p.name == name)

    def compile(self):
        rows, idx, bounds, cols, mir = [], [0], [], [], []
        for p in self.parts:
            R = np.array(p.rows)
            solid = R[(R[:, OP] == UNION)]
            lo = (solid[:, BX:BX + 3] - solid[:, BR:BR + 1]).min(0)
            hi = (solid[:, BX:BX + 3] + solid[:, BR:BR + 1]).max(0)
            if p.mirror:
                m = max(abs(lo[0]), abs(hi[0]))
                lo[0], hi[0] = -m, m
            c = (lo + hi) / 2
            # Hüllkugel: engste Kugel um die Mitte, die alle Formen (und ihre Spiegelbilder) umfasst
            cs = solid[:, BX:BX + 3].copy()
            r = 0.0
            for s in ((1, -1) if p.mirror else (1,)):
                q = cs * np.array([s, 1, 1])
                r = max(r, float((np.linalg.norm(q - c, axis=1) + solid[:, BR]).max()))
            bounds.append([*c, r + 0.012, *lo, *hi])
            rows.append(R)
            idx.append(idx[-1] + len(R))
            cols.append(p.color)
            mir.append(p.mirror)
        B = np.array(bounds)
        return Scene(np.concatenate(rows), np.array(idx, np.int64), B, np.array(cols), np.array(mir, float), [p.name for p in self.parts], self)


class Scene:
    def __init__(self, P, idx, B, C, M, names, fig):
        self.P, self.idx, self.B, self.C, self.M, self.names, self.fig = P, idx, B, C, M, names, fig
        self.lo, self.hi = B[:, 4:7].min(0), B[:, 7:10].max(0)

    @property
    def a(self):
        return self.P, self.idx, self.B, self.M


# ------------------------------------------------------------------ Rechenkern


@njit(fastmath=True, inline='always', cache=True)
def smin(a, b, k):
    if k <= 0.0:
        return a if a < b else b
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


@njit(fastmath=True, inline='always', cache=True)
def smax(a, b, k):
    return -smin(-a, -b, k)


@njit(fastmath=True, inline='always', cache=True)
def ell2(u, v, ru, rv):
    a, b = u / ru, v / rv
    k0 = math.sqrt(a * a + b * b)
    k1 = math.sqrt((a / ru) ** 2 + (b / rv) ** 2)
    return k0 * (k0 - 1.0) / k1 if k1 > 1e-9 else -min(ru, rv)


@njit(fastmath=True, cache=True)
def bezier_t(px, py, pz, r):
    """nächster Parameter auf der quadratischen Kurve (r = Kennwerte)"""
    ax, ay, az = r[3] - r[0], r[4] - r[1], r[5] - r[2]
    bx, by, bz = r[0] - 2 * r[3] + r[6], r[1] - 2 * r[4] + r[7], r[2] - 2 * r[5] + r[8]
    cx, cy, cz = 2 * ax, 2 * ay, 2 * az
    dx, dy, dz = r[0] - px, r[1] - py, r[2] - pz
    bb = bx * bx + by * by + bz * bz
    if bb < 1e-9:
        cc = cx * cx + cy * cy + cz * cz
        return min(1.0, max(0.0, -(dx * cx + dy * cy + dz * cz) / max(cc, 1e-12)))
    kk = 1.0 / bb
    kx = kk * (ax * bx + ay * by + az * bz)
    ky = kk * (2.0 * (ax * ax + ay * ay + az * az) + dx * bx + dy * by + dz * bz) / 3.0
    kz = kk * (dx * ax + dy * ay + dz * az)
    p = ky - kx * kx
    q = kx * (2.0 * kx * kx - 3.0 * ky) + kz
    h = q * q + 4.0 * p * p * p
    if h >= 0.0:
        h = math.sqrt(h)
        u, v = (h - q) / 2.0, (-h - q) / 2.0
        t = math.copysign(abs(u) ** (1 / 3), u) + math.copysign(abs(v) ** (1 / 3), v) - kx
        return min(1.0, max(0.0, t))
    z = math.sqrt(-p)
    v = math.acos(max(-1.0, min(1.0, q / (p * z * 2.0)))) / 3.0
    m, n = math.cos(v), math.sin(v) * 1.732050808
    best, bt = 1e18, 0.0
    for s in ((m + m) * z - kx, (-n - m) * z - kx):
        t = min(1.0, max(0.0, s))
        ex, ey, ez = dx + (cx + bx * t) * t, dy + (cy + by * t) * t, dz + (cz + bz * t) * t
        e = ex * ex + ey * ey + ez * ez
        if e < best:
            best, bt = e, t
    return bt


@njit(fastmath=True, inline='always', cache=True)
def hash3(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 1274126177) & 0x7FFFFFFF
    n = ((n ^ (n >> 13)) * 1103515245) & 0x7FFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


@njit(fastmath=True, cache=True)
def vnoise(x, y, z):
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    f, g, h = x - i, y - j, z - k
    f, g, h = f * f * (3 - 2 * f), g * g * (3 - 2 * g), h * h * (3 - 2 * h)
    i, j, k = int(i), int(j), int(k)
    r = 0.0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f if a else 1 - f) * (g if b else 1 - g) * (h if c else 1 - h)
                r += w * hash3(i + a, j + b, k + c)
    return r * 2 - 1


@njit(fastmath=True, cache=True)
def form(P, i, x, y, z, bump=False):
    """Abstand zur Grundform i, Punkt in Weltkoordinaten"""
    r = P[i]
    px, py, pz = x - r[3], y - r[4], z - r[5]
    lx = r[6] * px + r[7] * py + r[8] * pz
    ly = r[9] * px + r[10] * py + r[11] * pz
    lz = r[12] * px + r[13] * py + r[14] * pz
    p = r[P0:P0 + 16]
    t = int(r[TYPE])
    if t == ELL:
        a, b, c = lx / p[0], ly / p[1], lz / p[2]
        k0 = math.sqrt(a * a + b * b + c * c)
        k1 = math.sqrt((a / p[0]) ** 2 + (b / p[1]) ** 2 + (c / p[2]) ** 2)
        return k0 * (k0 - 1.0) / k1 if k1 > 1e-9 else -min(p[0], p[1], p[2])
    if t == CONE:
        h, r1, r2 = p[0], p[1], p[2]
        q0 = math.sqrt((lx / p[3]) ** 2 + (lz / p[4]) ** 2)
        s = min(1.0, p[3], p[4])
        b = (r1 - r2) / h
        if abs(b) >= 1.0:
            return (math.sqrt(q0 * q0 + ly * ly) - r1) * s if r1 > r2 else (math.sqrt(q0 * q0 + (ly - h) ** 2) - r2) * s
        a = math.sqrt(1.0 - b * b)
        k = a * ly - b * q0
        if k < 0.0:
            return (math.sqrt(q0 * q0 + ly * ly) - r1) * s
        if k > a * h:
            return (math.sqrt(q0 * q0 + (ly - h) ** 2) - r2) * s
        return (q0 * a + ly * b - r1) * s
    if t == BOX:
        v = max(-1.0, min(1.0, ly / p[1]))
        qx = abs(lx) - p[0] * (1 + p[4] * v) + p[3]
        qy = abs(ly) - p[1] + p[3]
        qz = abs(lz) - p[2] * (1 + p[5] * v) + p[3]
        o = math.sqrt(max(qx, 0.0) ** 2 + max(qy, 0.0) ** 2 + max(qz, 0.0) ** 2)
        return (o + min(max(qx, qy, qz), 0.0) - p[3]) * (0.9 if p[4] != 0 or p[5] != 0 else 1.0)
    if t == CYL:
        v = max(-1.0, min(1.0, ly / p[1]))
        q = math.sqrt((lx / p[3]) ** 2 + (lz / p[4]) ** 2) - p[0] * (1 + p[5] * v) + p[2]
        qy = abs(ly) - p[1] + p[2]
        o = math.sqrt(max(q, 0.0) ** 2 + max(qy, 0.0) ** 2)
        return (o + min(max(q, qy), 0.0) - p[2]) * min(1.0, p[3], p[4]) * (0.93 if p[5] != 0 else 1.0)
    if t == TORUS:
        a = math.atan2(lz / p[1], lx / p[0])
        cx, cz = p[0] * math.cos(a), p[1] * math.sin(a)
        q = math.sqrt(lx * lx + lz * lz) - math.sqrt(cx * cx + cz * cz)
        return ell2(q, ly, p[2], p[3])
    if t == BEZ:
        u = bezier_t(lx, ly, lz, p)
        v = 1 - u
        bx = v * v * p[0] + 2 * u * v * p[3] + u * u * p[6]
        by = v * v * p[1] + 2 * u * v * p[4] + u * u * p[7]
        bz = v * v * p[2] + 2 * u * v * p[5] + u * u * p[8]
        rad = v * v * p[9] + 2 * u * v * p[10] + u * u * p[11]
        qx, qy, qz = lx - bx, ly - by, lz - bz
        if bump and P[i, STR] > 0:
            # Strähnen laufen mit der Locke
            tx = v * (p[3] - p[0]) + u * (p[6] - p[3])
            ty = v * (p[4] - p[1]) + u * (p[7] - p[4])
            tz = v * (p[5] - p[2]) + u * (p[8] - p[5])
            sx, sy, sz = ty * p[15] - tz * p[14], tz * p[13] - tx * p[15], tx * p[14] - ty * p[13]
            w = (qx * sx + qy * sy + qz * sz) / (math.sqrt(sx * sx + sy * sy + sz * sz) + 1e-9) / P[i, STR + 1] * 6.283185307
            w += 0.9 * math.sin(u * 5.0 + p[9] * 900.0)
            rad += P[i, STR] * (0.6 * math.cos(w) + 0.4 * math.cos(w * 2.37 + 1.3)) * min(1.0, rad / 0.012)
        if p[12] == 1.0:
            return math.sqrt(qx * qx + qy * qy + qz * qz) - rad
        n = qx * p[13] + qy * p[14] + qz * p[15]
        o = math.sqrt(max(0.0, qx * qx + qy * qy + qz * qz - n * n))
        return ell2(n, o, rad / p[12], rad)
    if t == STAR:
        an = math.pi / p[0]
        a = math.atan2(lx, ly)
        a = abs((a + 100 * math.pi) % (2 * an) - an)
        a = an - a
        q = math.sqrt(lx * lx + ly * ly)
        ux, uy = q * math.sin(a), q * math.cos(a)
        # Kante von der Spitze (0,R) zur Kerbe (r sin an, r cos an)
        ex, ey = p[2] * math.sin(an), p[2] * math.cos(an) - p[1]
        wx, wy = ux, uy - p[1]
        tt = max(0.0, min(1.0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
        dx, dy = wx - ex * tt, wy - ey * tt
        d2 = math.sqrt(dx * dx + dy * dy)
        if wx * ey - wy * ex > 0:
            d2 = -d2
        qz = abs(lz) - p[3]
        return min(max(d2, qz), 0.0) + math.sqrt(max(d2, 0.0) ** 2 + max(qz, 0.0) ** 2) - p[4]
    if t == PLANE:
        return ly
    if t == ARC:
        ax = abs(lx)
        if p[3] * ax > p[2] * ly:
            q = math.sqrt((ax - p[0] * p[2]) ** 2 + (ly - p[0] * p[3]) ** 2)
        else:
            q = abs(math.sqrt(lx * lx + ly * ly) - p[0])
        return ell2(q, lz, p[1], p[4])
    return 1e9


@njit(fastmath=True, cache=True)
def relief(P, i, x, y, z):
    r = P[i]
    px, py, pz = x - r[3], y - r[4], z - r[5]
    lx = r[6] * px + r[7] * py + r[8] * pz
    ly = r[9] * px + r[10] * py + r[11] * pz
    lz = r[12] * px + r[13] * py + r[14] * pz
    p = r[P0:P0 + 16]
    m = math.sqrt((lx / p[0]) ** 2 + (ly / p[1]) ** 2 + (lz / p[2]) ** 2)
    if m >= 1.0:
        return 0.0
    m = min(1.0, (1.0 - m) * 2.2)
    m = m * m * (3 - 2 * m)
    t = int(r[TYPE])
    w = 6.283185307 / p[4]
    if t == RIBS:
        return p[3] * m * math.cos(ly * w)
    if t == RING:
        return p[3] * m * math.cos(p[4] * math.atan2(lx, lz))
    if t == FOLDS:
        # Stofffalten: scharfe Täler, runde Rücken, unregelmäßig verzogen; p5 = Verzug, p6 = Startwert
        u = ly + p[5] * vnoise(lx * 9 + p[6], ly * 7, lz * 9) + 0.35 * lx * math.sin(p[6])
        s = abs(math.sin(u * w * 0.5 + p[6]))
        n = 0.55 + 0.45 * vnoise(lx * 14 + 3 * p[6], ly * 11 + 7, lz * 14)
        return -p[3] * m * n * (1 - s) ** 2
    if t == NOISE:
        return p[3] * m * (vnoise(lx * w * 0.32, ly * w * 0.32, lz * w * 0.32) + 0.5 * vnoise(lx * w * 0.71 + 5, ly * w * 0.71, lz * w * 0.71))
    if t == STRANDS:
        # Strähnen: feine Rillen entlang y, leicht gewellt
        a = math.atan2(lx, lz) * p[5] if p[5] != 0 else lx
        u = a + 0.25 * p[4] * math.sin(ly * 23 + p[6]) + 0.6 * p[4] * vnoise(lx * 18, ly * 9 + p[6], lz * 18)
        return p[3] * m * (0.65 * math.cos(u * w) + 0.35 * math.cos(u * w * 2.3 + 1.7))
    if t == WEAVE:
        return p[3] * m * math.cos(ly * w) * math.cos(lx * w)
    if t == GROOVE:
        # Naht oder Wulst entlang der Ebene y = 0 (amp < 0: Kerbe), p4 = halbe Breite
        return p[3] * m * math.exp(-(ly / p[4]) ** 2)
    if t == STITCH:
        # Steppnaht: kurze Stiche entlang x
        return p[3] * m * math.exp(-(ly / p[4]) ** 2) * (1.0 if math.sin(lx * 6.283185307 / p[5]) > -0.3 else 0.0)
    return 0.0


@njit(fastmath=True, cache=True)
def part_d(P, a, b, x, y, z, bump):
    d = 1e9
    ax = abs(x)
    for i in range(a, b):
        r = P[i]
        op = int(r[OP])
        if op == PAINT or (op == BUMP and not bump):
            continue
        s = r[SIDE]
        if s != 0 and s * x < 0:
            continue
        u = x if s != 0 else (ax if P[a, W - 1] != 0 else x)
        if op <= CLIP and s == 0 and 0 < P[a, W - 1] < 1:
            u = math.sqrt(x * x + P[a, W - 1] ** 2)
        k = r[K]
        if op == SHELL:
            d = max(d, -(d + k))
            continue
        lb = math.sqrt((u - r[33]) ** 2 + (y - r[34]) ** 2 + (z - r[35]) ** 2) - r[BR]
        if op == UNION:
            if lb > d + k:
                continue
            d = smin(d, form(P, i, u, y, z, bump), k)
        elif op == CUT:
            if lb > k - d:
                continue
            d = smax(d, -form(P, i, u, y, z), k)
        elif op == CLIP:
            d = smax(d, form(P, i, u, y, z), k)
        elif lb < 0 and abs(d) < 0.05:
            d -= relief(P, i, u, y, z)
    return d


@njit(fastmath=True, cache=True)
def field(P, idx, B, M, x, y, z, bump, far):
    """Abstand und Nummer des nächsten Teils; far: weiter entfernte Teile brauchen nicht genau berechnet zu werden"""
    d, n = far, -1
    for j in range(len(idx) - 1):
        lb = math.sqrt((x - B[j, 0]) ** 2 + (y - B[j, 1]) ** 2 + (z - B[j, 2]) ** 2) - B[j, 3]
        if lb >= d:
            continue
        e = part_d(P, idx[j], idx[j + 1], x, y, z, bump)
        if e < d:
            d, n = e, j
    return d, n


@njit(fastmath=True, cache=True)
def surface(P, a, b, base, x, y, z, out):
    """Farbe und Glanz eines Teils am Punkt (Grundfarbe, dann alle aufgemalten Flächen)"""
    for c in range(6):
        out[c] = base[c]
    ax = abs(x)
    for i in range(a, b):
        r = P[i]
        if int(r[OP]) != PAINT:
            continue
        s = r[SIDE]
        if s != 0 and s * x < 0:
            continue
        u = x if s != 0 else (ax if P[a, W - 1] != 0 else x)
        if math.sqrt((u - r[33]) ** 2 + (y - r[34]) ** 2 + (z - r[35]) ** 2) - r[BR] > r[CR + 8] + r[CR + 7]:
            continue
        d = form(P, i, u, y, z) - r[CR + 8]
        w = max(0.0, min(1.0, 0.5 - d / (2 * max(1e-5, r[CR + 7])))) * r[CR + 6]
        if w <= 0:
            continue
        for c in range(6):
            out[c] += (r[CR + c] - out[c]) * w


@njit(fastmath=True, cache=True)
def gradient(P, idx, B, M, x, y, z, e, bump, out):
    a, _ = field(P, idx, B, M, x + e, y - e, z - e, bump, 1.0)
    b, _ = field(P, idx, B, M, x - e, y - e, z + e, bump, 1.0)
    c, _ = field(P, idx, B, M, x - e, y + e, z - e, bump, 1.0)
    d, _ = field(P, idx, B, M, x + e, y + e, z + e, bump, 1.0)
    nx, ny, nz = a - b - c + d, -a - b + c + d, -a + b - c + d
    l = math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12
    out[0], out[1], out[2] = nx / l, ny / l, nz / l


def _dirs(n):
    # gleichmäßig verteilte Richtungen auf der Kugel
    i = np.arange(n) + 0.5
    ph = np.arccos(1 - 2 * i / n)
    th = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)


DIRS = _dirs(40)


@njit(fastmath=True, cache=True)
def occlusion(P, idx, B, M, x, y, z, n, D):
    """Umgebungsverschattung: Kegel in alle Richtungen der Halbkugel"""
    tot, w = 0.0, 0.0
    for i in range(len(D)):
        c = D[i, 0] * n[0] + D[i, 1] * n[1] + D[i, 2] * n[2]
        if c < 0.08:
            continue
        v, t = 1.0, 0.007
        while t < 0.26:
            d, _ = field(P, idx, B, M, x + n[0] * 0.002 + D[i, 0] * t, y + n[1] * 0.002 + D[i, 1] * t, z + n[2] * 0.002 + D[i, 2] * t, False, t * 0.5)
            v = min(v, max(0.0, d) / (t * 0.42) + t * 1.4)
            if v < 0.02:
                break
            t *= 1.9
        tot += c * min(1.0, v)
        w += c
    return tot / w if w > 0 else 1.0


@njit(fastmath=True, parallel=True, cache=True)
def blocks(P, idx, B, M, lo, h, n, bs):
    """grobe Vorprüfung: welche Blöcke liegen an der Oberfläche? (0 = außen, 1 = innen, 2 = Rand)"""
    nb = (n[0] // bs + 1, n[1] // bs + 1, n[2] // bs + 1)
    F = np.zeros(nb, np.uint8)
    rad = bs * h * 0.5 * 1.7320508 * 1.35
    for i in prange(nb[0]):
        for j in range(nb[1]):
            for k in range(nb[2]):
                x, y, z = lo[0] + (i + 0.5) * bs * h, lo[1] + (j + 0.5) * bs * h, lo[2] + (k + 0.5) * bs * h
                d, _ = field(P, idx, B, M, x, y, z, False, 1.0)
                F[i, j, k] = 2 if abs(d) < rad else (1 if d < 0 else 0)
    return F


@njit(fastmath=True, parallel=True, cache=True)
def volume(P, idx, B, M, lo, h, n, bs, F):
    V = np.empty((n[0], n[1], n[2]), np.float32)
    for i in prange(n[0]):
        for j in range(n[1]):
            for k in range(n[2]):
                f = F[i // bs, j // bs, k // bs]
                if f == 2:
                    d, _ = field(P, idx, B, M, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h, False, 0.05)
                    V[i, j, k] = d
                else:
                    V[i, j, k] = -0.05 if f == 1 else 0.05
    return V


def finalize(s):
    """Kennzeichen „gespiegelt“ in jede Zeile schreiben (letzte Spalte)."""
    for j in range(len(s.idx) - 1):
        s.P[s.idx[j]:s.idx[j + 1], W - 1] = s.M[j]
    return s


@njit(fastmath=True, parallel=True, cache=True)
def trace(P, idx, B, M, C, ro, right, up, fwd, w, h, half, lo, hi, sun, eyes, D):
    """Vorschau: parallele Projektion mit Sonne, Himmel und Verschattung"""
    img = np.zeros((h, w, 4), np.float32)
    for j in prange(h):
        n = np.zeros(3)
        m = np.zeros(6)
        for i in range(w):
            u, v = (i + 0.5 - w / 2) * half * 2 / h, (h / 2 - j - 0.5) * half * 2 / h
            ox, oy, oz = ro[0] + right[0] * u + up[0] * v, ro[1] + right[1] * u + up[1] * v, ro[2] + right[2] * u + up[2] * v
            t, hit, id_ = 0.0, False, -1
            for _ in range(140):
                x, y, z = ox + fwd[0] * t, oy + fwd[1] * t, oz + fwd[2] * t
                d, id_ = field(P, idx, B, M, x, y, z, True, 5.0)
                for e in range(len(eyes)):
                    q = math.sqrt((x - eyes[e, 0]) ** 2 + (y - eyes[e, 1]) ** 2 + (z - eyes[e, 2]) ** 2) - eyes[e, 3]
                    if q < d:
                        d, id_ = q, -2 - e
                if d < 0.0005:
                    hit = True
                    break
                t += d * 0.85
                if t > 4:
                    break
            if not hit:
                continue
            if id_ < -1:
                e = -2 - id_
                n[0], n[1], n[2] = (x - eyes[e, 0]) / eyes[e, 3], (y - eyes[e, 1]) / eyes[e, 3], (z - eyes[e, 2]) / eyes[e, 3]
                g = eyes[e, 4:7]
                c = n[0] * g[0] + n[1] * g[1] + n[2] * g[2]
                a = math.acos(min(1.0, max(-1.0, c))) * eyes[e, 3]
                if a < eyes[e, 8]:
                    m[0] = m[1] = m[2] = 0.004
                elif a < eyes[e, 7]:
                    for q in range(3):
                        m[q] = eyes[e, 9 + q] * (0.55 + 0.75 * a / eyes[e, 7])
                else:
                    m[0], m[1], m[2] = 0.86, 0.86, 0.88
                m[3], m[4], m[5] = 0.95, 0.5, 0.0
            else:
                gradient(P, idx, B, M, x, y, z, 0.0006, True, n)
                surface(P, idx[id_], idx[id_ + 1], C[id_], x, y, z, m)
            ao = occlusion(P, idx, B, M, x, y, z, n, D)
            ndl = max(0.0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2])
            sh = 1.0
            if ndl > 0:
                s = 0.02
                for _ in range(24):
                    d, _i = field(P, idx, B, M, x + n[0] * 0.004 + sun[0] * s, y + n[1] * 0.004 + sun[1] * s, z + n[2] * 0.004 + sun[2] * s, False, 1.0)
                    sh = min(sh, 14 * d / s)
                    s += max(0.006, d)
                    if sh < 0.01 or s > 0.9:
                        break
                sh = max(0.0, sh)
            hx, hy, hz = sun[0] - fwd[0], sun[1] - fwd[1], sun[2] - fwd[2]
            hl = math.sqrt(hx * hx + hy * hy + hz * hz)
            ndh = max(0.0, (n[0] * hx + n[1] * hy + n[2] * hz) / hl)
            ndv = max(0.0, -(n[0] * fwd[0] + n[1] * fwd[1] + n[2] * fwd[2]))
            ex = 4.0 + 260.0 * m[3] ** 2
            spec = ndh ** ex * (0.04 + 0.5 * m[3] * m[3]) * (1 + ex * 0.04)
            sky = 0.55 + 0.45 * n[1]
            rim = (1 - ndv) ** 3
            for q in range(3):
                amb = (0.52, 0.60, 0.74)[q] * sky + (0.24, 0.20, 0.17)[q] * (1 - sky)
                s = (2.5, 2.25, 1.9)[q]
                v = m[q] * (amb * ao + s * ndl * sh * 0.85) + s * spec * sh + 0.10 * rim * ao * sky + m[5] * m[q] * 3
                v = v * 0.78
                v = v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)
                img[j, i, q] = min(1.0, max(0.0, v)) ** 0.4545
            img[j, i, 3] = 1
    return img


def preview(s, path, views=((0, 8), (45, 8), (90, 4), (180, 10)), size=(300, 620), center=(0, 0.86, 0), half=0.92, sun_rel=True):
    """views: (Drehung um die Hochachse, Höhe) in Grad; 0 = von vorn"""
    from PIL import Image
    eyes = np.array(s.fig.eyes, float) if s.fig.eyes else np.zeros((0, 12))
    out = []
    for yaw, pitch in views:
        a, b = math.radians(yaw), math.radians(pitch)
        # vorn ist −z
        f = -np.array([math.sin(a) * math.cos(b), math.sin(b), -math.cos(a) * math.cos(b)])
        r = norm(np.cross(f, [0, 1, 0]))
        u = np.cross(r, f)
        ro = np.asarray(center, float) - f * 2
        L = norm(-f * 0.75 + r * -0.55 + u * 0.75) if sun_rel else norm([0.4, 0.75, -0.6])
        im = trace(*s.a, s.C, ro, r, u, f, size[0], size[1], half, s.lo, s.hi, L, eyes, DIRS[::2])
        bg = np.linspace(0.93, 0.78, size[1])[:, None, None] * np.array([0.97, 0.98, 1.0])
        out.append(np.where(im[..., 3:] > 0, im[..., :3], np.broadcast_to(bg, (size[1], size[0], 3))))
    Image.fromarray((np.concatenate(out, 1) * 255).astype(np.uint8)).save(path)
