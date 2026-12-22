"""Gemeinsamer Körperbau aller Figuren: Gelenke, Kopf mit Gesicht, Hände, Schuhe. Blick nach −z, rechts = +x."""
import math

import numpy as np

from formen import STR, BUMP, CLIP, CUT, FOLDS, GROOVE, NOISE, PAINT, RIBS, RING, STITCH, STRANDS, UNION, WEAVE, Figure, col, euler, frame_y, norm

# ------------------------------------------------------------------ Gelenke der Grundhaltung (Arme schräg nach unten)
ARM_DIR = norm([0.62, -0.785, 0.0])
FORE_DIR = norm([0.60, -0.785, -0.14])


def joints(leg=1.0, arm=1.0, torso=1.0, shoulder=1.0, hip=1.0):
    """Gelenkpunkte (rechte Seite) in Metern; Angaben als Vielfache der Grundmaße."""
    shoulder, hip = 0.150 * shoulder, 0.085 * hip
    ankle = 0.085
    knee = ankle + 0.345 * leg
    hipy = knee + 0.350 * leg
    y = lambda v: hipy + (v - 0.79) * torso
    sh = np.array([shoulder, y(1.182), 0.012])
    el = sh + ARM_DIR * 0.228 * arm
    wr = el + FORE_DIR * 0.205 * arm
    return {
        'hips': np.array([0, y(0.81), 0.0]),
        'spine': np.array([0, y(0.90), 0.008]),
        'chest': np.array([0, y(1.04), 0.012]),
        'neck': np.array([0, y(1.225), 0.016]),
        'head': np.array([0, y(1.277), 0.004]),
        'clav': np.array([0.035, y(1.19), 0.008]),
        'arm': sh,
        'fore': el,
        'hand': wr,
        'grip': wr + FORE_DIR * 0.10,
        'thigh': np.array([hip, hipy, 0.0]),
        'shin': np.array([hip + 0.012, knee, -0.006]),
        'foot': np.array([hip + 0.02, ankle, 0.018]),
        'toe': np.array([hip + 0.026, 0.028, -0.105]),
    }


HEAD_UP = 0.166  # Schädelmitte über dem Kopfgelenk


class Head:
    """Kopf mit Gesicht. c = Mitte des Schädels; alle Maße relativ dazu, s = Gesamtgröße."""

    def __init__(self, fig, J, skin, s=1.0, jaw=1.0, cheeks=1.0, nose=1.0, lip=0xc4695a, brow=0x3a2a20, iris=0x5b3a22, blush=0xe0705a, eye=1.0, lash=0x2a1c16, wide=1.0, brow_w=1.0, brow_tilt=0.0, smile=1.0, ears=True, female=0.0, skin_dark=None):
        self.f, self.s = fig, s
        self.c = np.array([0, J['head'][1] + HEAD_UP * s, -0.004])
        self.skin = skin
        q = self.q
        p = self.p = fig.part('kopf', skin, 0.36, 0.0, skin='head', mirror=0.007, importance=2.2)
        # Schädel, Gesichtsfläche, Kiefer, Kinn, Wangen
        p.ell(q(0, 0.018, 0.006), (0.152 * s * wide, 0.158 * s, 0.156 * s))
        p.ell(q(0, -0.045, -0.040), (0.128 * s * wide, 0.108 * s, 0.112 * s), 0.06 * s)
        p.ell(q(0, -0.112, -0.062), (0.074 * jaw * s, 0.056 * s, 0.070 * s), 0.075 * s)
        p.ell(q(0, -0.142, -0.104), (0.028 * jaw * s, 0.020 * s, 0.022 * s), 0.045 * s)
        p.ell(q(0.066, -0.052, -0.092), (0.044 * cheeks * s, 0.036 * s, 0.040 * s), 0.045 * s)
        # Hals
        p.cone((0, J['neck'][1] - 0.05, 0.024), q(0, -0.09, 0.022), 0.052, 0.049, 0.035)
        # Stirn oberhalb der Augen, Augenhöhlen
        p.ell(q(0.056, 0.052, -0.116), (0.046 * s, 0.016 * s, 0.030 * s), 0.035 * s)
        ex, ey, ez, er = 0.0585 * s * wide, 0.002 * s, -0.1065 * s, 0.0445 * s * eye
        self.eye = (ex, ey, ez, er)
        p.ell(q(0.060 * wide, 0.002, -0.158), (0.044 * s, 0.036 * s, 0.030 * s), 0.030 * s, op=CUT)
        # Lider: Schale um den Augapfel mit mandelförmiger Öffnung
        E = self.c + np.array([ex, ey, ez])
        p.ell(E, er + 0.0042 * s, 0.010 * s)
        look = norm([0.13, 0.0, -1.0])
        rot = frame_y(look, (0, 1, 0))  # y = Blickrichtung, x = hoch
        o = E + look * er
        self.eye_axis = look
        # Öffnung: oben runder, unten flacher
        hy, wx = 0.0235 * s * eye, 0.0318 * s * eye
        p.cyl(o + np.array([0, 0.001, 0]) * s, hy, 0.030 * s, 0.004 * s, 0.003 * s, rot, sx=1.0, sz=wx / hy, op=CUT)
        p.ell(E, er - 0.001 * s, 0.0, op=CUT)
        # Nase
        p.cone(q(0, 0.006, -0.143), q(0, -0.030, -0.158 - 0.004 * nose), 0.010 * s, 0.0145 * nose * s, 0.026 * s)
        p.ell(q(0, -0.034, -0.164 - 0.005 * nose), (0.0175 * nose * s, 0.0140 * s, 0.0145 * s), 0.012 * s)
        p.ell(q(0.0135 * nose, -0.038, -0.154), (0.0095 * nose * s, 0.0085 * s, 0.010 * s), 0.009 * s)
        p.ell(q(0.0080 * nose, -0.0465, -0.160), (0.0040 * s, 0.0036 * s, 0.006 * s), 0.004 * s, op=CUT)
        # Mund: Lippen als weiche Wülste, dazwischen die Kerbe des Lächelns
        my = -0.090
        r = 0.058 * s
        p.arc(q(0, my + 0.058, -0.150), r * 1.02, 0.0070 * s, 32 + 5 * smile, 0.012 * s, euler(8, 0, 180), 0.0085 * s)
        p.arc(q(0, my + 0.0485, -0.148), r * 1.02, 0.0085 * s, 26 + 4 * smile, 0.013 * s, euler(8, 0, 180), 0.0095 * s)
        p.arc(q(0, my + 0.0535, -0.163), r, 0.0024 * s, 38 + 7 * smile, 0.0035 * s, euler(8, 0, 180), 0.016 * s, op=CUT)
        p.ell(q(0.0425, -0.0765, -0.142), 0.0045 * s, 0.008 * s, op=CUT)  # Mundwinkel
        # Farben im Gesicht
        d = skin_dark or shade(skin, 0.72, 0.9)
        p.ell(q(0.074, -0.050, -0.118), (0.034 * s, 0.024 * s, 0.034 * s)).paint(blush, soft=0.018 * s, alpha=0.30)
        p.ell(q(0, -0.036, -0.170), (0.020 * s, 0.015 * s, 0.018 * s)).paint(blush, soft=0.010 * s, alpha=0.22)
        p.arc(q(0, my + 0.0535, -0.156), r * 1.03, (0.0062 + 0.0022 * female) * s, 31 + 5 * smile, rot=euler(8, 0, 180), ry=0.03 * s).paint(lip, 0.5, soft=0.0022 * s, alpha=0.60 + 0.3 * female)
        p.arc(q(0, my + 0.0535, -0.158), r, 0.0021 * s, 37 + 7 * smile, rot=euler(8, 0, 180), ry=0.03 * s).paint(shade(lip, 0.28, 1.1), 0.3, soft=0.0008 * s, alpha=0.95)
        # Lidrand und Wimpern
        p.cyl(o + np.array([0, 0.0042, 0]) * s, hy + 0.0020 * s, 0.030 * s, 0.004 * s, 0, rot, sx=1.0, sz=(wx + 0.0020 * s) / hy).paint(lash, 0.3, soft=0.0008 * s, alpha=0.95)
        p.cyl(o + np.array([0, -0.0022, 0]) * s, hy + 0.0012 * s, 0.030 * s, 0.004 * s, 0, rot, sx=1.0, sz=(wx + 0.0010 * s) / hy).paint(shade(skin, 0.66, 1.1), soft=0.0010 * s)
        if female:
            for a, l in ((38, 0.011), (62, 0.013), (86, 0.012)):
                a = math.radians(a)
                w = np.array([math.sin(a) * wx * 1.04, math.cos(a) * hy * 1.10, 0])
                p.cone(o + w + np.array([0, 0.002 * s, 0.004 * s]), o + w * (1 + l * 18 * female * 1.6) + np.array([0, 0.004, 0.007]) * s, 0.0016 * s, 0.0006 * s, 0.0).paint(lash, 0.3, soft=0.0005 * s)
        if ears:
            e = q(0.151 * wide, -0.014, 0.012)
            R = euler(0, -22, -8)
            p.ell(e, (0.014 * s, 0.038 * s, 0.026 * s), 0.012 * s, R)
            p.ell(e + np.array([0.012, 0.004, -0.006]) * s, (0.012 * s, 0.025 * s, 0.015 * s), 0.008 * s, R, op=CUT)
            p.ell(e + np.array([0.004, 0.0, -0.005]) * s, (0.006 * s, 0.013 * s, 0.007 * s), 0.006 * s, R)
            p.ell(e + np.array([0.010, 0.002, -0.005]) * s, (0.014 * s, 0.024 * s, 0.015 * s)).paint(blush, soft=0.008 * s, alpha=0.35)
        # Augenbrauen
        if brow is not None:
            b = fig.part('brauen', brow, 0.3, 0.5, skin='head', mirror=True, importance=2.0)
            t = brow_tilt
            b.bez(q(0.025, 0.066 - 0.010 * t, -0.1510), q(0.058, 0.082, -0.157), q(0.100, 0.054 + 0.008 * t, -0.119), 0.0062 * s * brow_w, 0.0070 * s * brow_w, 0.0030 * s, flat=1.5, n=(0.3, 0, -1))
        # Augäpfel (als eigenes Netz mit gerechneter Iris)
        for sx in (1, -1):
            m = np.array([sx, 1, 1])
            fig.eyes.append([*(E * m), er, *(norm([0.06, -0.01, -1.0]) * m), 0.0212 * s * eye, 0.0104 * s * eye, *col(iris)])

    def q(self, x, y, z):
        return self.c + np.array([x, y, z]) * self.s


def frame_z(d):
    """Form, deren z-Achse nach d zeigt (y bleibt oben)"""
    z = norm(d)
    x = norm(np.cross([0, 1, 0], z))
    return np.array([x, np.cross(z, x), z])


def shade(h, k, sat=1.0):
    """Farbton dunkler (k < 1) und satter"""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
    g = c @ np.array([0.3, 0.59, 0.11])
    c = np.clip((g + (c - g) * sat) * k, 0, 1)
    r = (c * 255 + 0.5).astype(int)
    return int(r[0]) << 16 | int(r[1]) << 8 | int(r[2])


# ------------------------------------------------------------------ Haare


class Skull:
    """Punkte auf dem Schädel: az 0 = Stirn, 90 = rechts, 180 = Hinterkopf; el −90…90; off = Abstand nach außen"""

    def __init__(self, H, r=(0.156, 0.162, 0.162), c=(0, 0.018, 0.006)):
        self.H, self.r, self.o = H, np.array(r) * H.s, H.q(*c)

    def __call__(self, az, el, off=0.0):
        n = self.normal(az, el)
        return self.o + n * self.r + n * off * self.H.s

    def normal(self, az, el):
        a, e = math.radians(az), math.radians(el)
        return np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])


def lock(p, S, a, m, b, r, k=0.007, flat=1.7, side=None, fine=0.0012):
    """Haarsträhne von a über m nach b, je (az, el, Abstand); r = Dicke an Wurzel, Mitte, Spitze"""
    A, M, B = S(*a), S(*m), S(*b)
    n = S.normal(m[0], m[1])
    C = 2 * M - (A + B) / 2  # Kurve läuft durch den Mittelpunkt
    p.bez(A, C, B, *(np.array(r) * S.H.s), k * S.H.s, flat, n, side=side)
    p.rows[-1][STR:STR + 2] = fine, 0.0072


def hair_cap(p, S, thick=0.012, front=0.080, side_=0.0):
    """Haaransatz: Kappe um den Schädel, Gesicht und Nacken frei"""
    H = S.H
    p.ell(S.o, S.r + thick * H.s, 0.01)
    p.ell(H.q(0, -0.075 + (front - 0.08), -0.150), (0.128 * H.s, 0.150 * H.s, 0.105 * H.s), 0.012 * H.s, op=CUT)
    p.box(H.q(0, -0.225, 0.02), (0.3, 0.11 * H.s, 0.3), 0.02, 0.03 * H.s, euler(-14, 0, 0), op=CUT)
    # Ohren frei
    p.ell(H.q(0.160, -0.040, -0.002), (0.040 * H.s, 0.052 * H.s, 0.032 * H.s), 0.012 * H.s, op=CUT)


# ------------------------------------------------------------------ Hände


def hand(fig, J, color, glove=False, gloss=0.36, name='haende', metal=None, s=1.18, curl=1.0):
    """lockere Faust; Daumen nach vorn, Handfläche zum Körper"""
    p = fig.part(name, color, gloss, (0.5 if glove else 0.0) if metal is None else metal, skin='hand', mirror=True, importance=1.0)
    w = J['hand']
    d = FORE_DIR
    f = norm(np.array([0, 0, -1.0]) - d * np.dot([0, 0, -1.0], d))  # nach vorn (Daumenseite)
    n = norm(np.cross(f, d))  # Handfläche nach innen
    if n[0] > 0:
        n = -n
    P = lambda a, b, c: w + (d * a + f * b + n * c) * s
    g = 1.18 if glove else 1.0
    p.cone(P(-0.055, 0, 0), P(0.012, 0, 0), 0.0245 * s, 0.0235 * s, sx=1.0, sz=1.0)
    p.box(P(0.042, 0.0, 0.002), (0.0165 * s * g, 0.036 * s, 0.033 * s * g), 0.015 * s, 0.018 * s, np.array([n, d, f]))
    for i, (b, l, r) in enumerate(((0.0245, 0.98, 0.0108), (0.0080, 1.06, 0.0112), (-0.0085, 1.0, 0.0108), (-0.0240, 0.84, 0.0096))):
        r *= s * g
        A = P(0.070, b, 0.000)
        B = P(0.070 + 0.027 * l, b * 1.02, 0.012 * curl)
        C = P(0.070 + 0.022 * l, b * 1.0, 0.038 * curl)
        D = P(0.052 + 0.006 * l, b * 0.96, 0.043 * curl)
        p.chain([A, B, C, D], [r, r * 0.98, r * 0.92, r * 0.86], 0.004 * s, k0=0.010 * s)
    A, B, C = P(0.018, 0.024, 0.006), P(0.046, 0.044, 0.018), P(0.074, 0.036, 0.034)
    p.chain([A, B, C], [0.0145 * s * g, 0.0122 * s * g, 0.0102 * s * g], 0.006 * s, k0=0.014 * s)
    if not glove:
        # Fingernägel, wärmere Knöchel
        p.ell(P(0.080, 0.0335, 0.041), 0.0075 * s).paint(shade(color, 1.10, 0.8), 0.55, soft=0.001)
        p.ell(P(0.088, 0, -0.004), (0.02 * s, 0.02 * s, 0.05 * s)).paint(0xd06a55, soft=0.02, alpha=0.18)
    return p


# ------------------------------------------------------------------ Hosen


def leg_axis(J):
    return J['thigh'], J['shin'], J['foot']


def trousers(fig, J, color, dark=None, cuff=True, wide=1.0, stripe=None, gloss=0.18, hem=0.10, folds=1.0, seam=None, name='hose', taper=1.0, pockets=True):
    p = fig.part(name, color, gloss, skin='legs', mirror=True)
    T, K, F = leg_axis(J)
    dark = dark or shade(color, 0.72)
    hy = J['hips'][1]
    p.ell((0, hy + 0.005, 0.004), (0.132, 0.086, 0.102))
    p.ell((0.058, hy - 0.045, 0.030), (0.072, 0.070, 0.078), 0.04)
    A = F + np.array([0, hem - F[1], 0]) + (K - F) * 0.02
    p.cone(T + np.array([-0.008, 0.0, 0.004]), K + np.array([0, 0.02, -0.004]), 0.079 * wide, 0.060 * wide, 0.030)
    up = 0.062 if cuff else 0.046
    p.cone(K + np.array([0, 0.02, -0.004]), A + np.array([0, up, 0.002]), 0.060 * wide, 0.049 * wide * taper, 0.030)
    # Stoff staucht sich über dem Knöchel und wirft Falten
    p.ell(A + np.array([0, up + 0.004, 0.003]), (0.0575 * wide * taper, 0.042, 0.0575 * wide * taper), 0.02)
    if not cuff:
        p.plane(A, (0, -1, 0), 0.006, op=CLIP)
    a = 0.0055 * folds
    p.disp(FOLDS, A + np.array([0, 0.055, 0.0]), (0.09, 0.085, 0.09), a, 0.034, extra=(0.016, 1.3))
    p.disp(FOLDS, K + np.array([0, 0.005, 0.03]), (0.085, 0.075, 0.075), a * 0.9, 0.040, euler(18, 0, 6), extra=(0.02, 2.6))
    p.disp(FOLDS, T + np.array([0.01, -0.02, -0.05]), (0.11, 0.075, 0.08), a * 0.8, 0.046, euler(0, 0, -32), extra=(0.02, 4.1))
    p.disp(FOLDS, np.array([0.05, hy - 0.10, 0.09]), (0.10, 0.06, 0.06), a * 0.8, 0.044, euler(0, 0, 24), extra=(0.02, 5.2))
    p.disp(NOISE, (0, 0.5, 0), (0.3, 0.6, 0.3), 0.0014, 0.09)
    # Seitennaht
    ax = norm(T - A)
    m = (T + A) / 2 + np.array([0.06, 0, 0.0])
    R = np.array([ax, [0, 0, 1], norm(np.cross(ax, [0, 0, 1]))])
    p.disp(GROOVE, m, (0.42, 0.05, 0.09), -0.0016, 0.0022, R)
    if stripe:
        for i, c in enumerate(stripe if isinstance(stripe, (list, tuple)) else [stripe]):
            p.box(m + np.array([0, 0, 0.012 * i]), (0.40, 0.0062 if isinstance(stripe, (list, tuple)) else 0.011, 0.075), 0.0, rot=R).paint(c, 0.3, soft=0.0008)
    if pockets:
        p.box((0.098, hy - 0.002, -0.070), (0.034, 0.0016, 0.05), 0.0, rot=euler(0, -30, -58)).paint(dark, soft=0.0006)
        p.disp(GROOVE, (0.098, hy - 0.002, -0.070), (0.05, 0.03, 0.06), -0.0030, 0.0032, euler(0, -30, -58))
    if cuff:
        c = fig.part(name + '-bund', dark, 0.16, skin='legs', mirror=True)
        c.cyl(A + np.array([0, 0.010, 0.0]), 0.0445 * wide * taper, 0.022, 0.008, rot=frame_y(K - A))
        c.disp(RING, A + np.array([0, 0.010, 0]), (0.08, 0.05, 0.08), 0.0016, 26, frame_y(K - A))
    else:
        p.disp(GROOVE, A + np.array([0, 0.016, 0]), (0.09, 0.03, 0.09), -0.0018, 0.0022)
    return p


# ------------------------------------------------------------------ Schuhe


def shoes(fig, J, color, sole, accent, sock=0xf4f4f2, dark=None, gloss=0.34, high=False, boot=False, star=True, lace=0xffffff, chunk=1.0):
    F, X = J['foot'], J['toe']
    cx, tx = F[0], X[0] + 0.004
    s = fig.part('sohlen', sole, 0.30, skin='foot', mirror=True, importance=0.8)
    t = 0.0165 * chunk
    s.cyl((tx, t, -0.082), 0.049, t, 0.008, sz=1.38)
    s.cyl((cx - 0.002, t, 0.036), 0.0405, t, 0.008, 0.055, sz=1.28)
    s.plane((0, 0.0, 0), (0, -1, 0), 0.008, op=CLIP)
    s.plane((0, t * 2, 0), (0, 1, 0), 0.006, op=CLIP)
    s.ell((tx, 0.030, -0.138), (0.037, 0.017, 0.018), 0.012)  # Zehenkappe zieht hoch
    s.disp(GROOVE, (cx, t * 1.15, -0.03), (0.14, 0.03, 0.22), -0.0022, 0.0022)
    s.disp(RIBS, (cx, 0.002, -0.03), (0.12, 0.012, 0.2), 0.0020, 0.017, euler(90, 0, 0))
    s.box((cx, t * 1.15, -0.03), (0.2, 0.0024, 0.3), 0).paint(accent, 0.3, soft=0.0006)
    u = fig.part('schuhe', color, gloss, skin='foot', mirror=True)
    dark = dark or shade(color, 0.8)
    y0 = t * 1.55
    u.ell((tx, y0 + 0.022, -0.088), (0.0455, 0.032, 0.064))
    u.ell((cx + 0.003, y0 + 0.036, -0.030), (0.0400, 0.045, 0.066), 0.03)
    u.ell((cx - 0.001, y0 + 0.040, 0.036), (0.0385, 0.050, 0.046), 0.03)
    top = 0.150 if boot else (0.128 if high else 0.104)
    u.cone((cx, y0 + 0.045, 0.026), (cx, top, 0.018), 0.043, 0.0445, 0.03)
    u.plane((cx, 0.012, 0), (0, -1, 0), op=CLIP)
    u.plane((cx, top + 0.006, 0.02), (0, 1, 0.16), 0.004, op=CLIP)
    u.cone((cx, top + 0.05, 0.015), (cx, y0 + 0.055, 0.020), 0.0375, 0.030, 0.006, op=CUT)
    # Zunge, Fersenlasche
    u.bez((cx + 0.002, y0 + 0.062, -0.052), (cx + 0.001, top - 0.004, -0.034), (cx, top + 0.026, -0.035), 0.021, 0.024, 0.020, 0.006, 2.6, (0, 0.45, -1))
    u.bez((cx, top - 0.040, 0.066), (cx, top - 0.010, 0.070), (cx, top + 0.020, 0.064), 0.013, 0.013, 0.010, 0.006, 2.4, (0, 0, 1))
    # Nähte und Farbflächen
    u.disp(GROOVE, (tx, 0.05, -0.098), (0.08, 0.05, 0.04), -0.0016, 0.0020, euler(74, 0, 0))
    u.ell((tx, 0.030, -0.128), (0.056, 0.036, 0.044)).paint(dark, soft=0.0008)
    u.ell((cx, 0.045, 0.082), (0.060, 0.060, 0.040)).paint(accent, soft=0.0008)
    u.box((cx, top + 0.012, -0.042), (0.018, 0.013, 0.03), 0.006).paint(accent, soft=0.0008)
    if star:
        u.star((cx + 0.044, 0.062, -0.006), 5, 0.019, 0.0085, 0.02, rot=euler(0, 90, 0)).paint(accent, soft=0.0008)
    l = fig.part('schnuersenkel', lace, 0.2, skin='foot', mirror=True, importance=0.5)
    ax = np.array([cx + 0.002, y0 + 0.02, -0.01])
    for i in range(4 if not boot else 5):
        a = math.radians(24 + i * 11.5)
        d = np.array([0, -math.sin(a), math.cos(a)])
        q = [u.hit(ax - d * 0.16 + np.array([x, -0.006 * abs(x) / 0.022, 0]), d, 0.0012) for x in (-0.022, 0.0, 0.022)]
        l.bez(q[0], 2 * q[1] - (q[0] + q[2]) / 2, q[2], 0.0034, 0.0040, 0.0034, 0.0, 1.25, -d)
        if i == 3:
            for x in (-1, 1):  # Schleife
                l.bez(q[1], q[1] + np.array([0.020 * x, 0.016, -0.012]), q[1] + np.array([0.030 * x, -0.006, -0.010]), 0.0036, 0.0040, 0.0036, 0.002)
                l.bez(q[1], q[1] + np.array([0.012 * x, 0.004, -0.012]), q[1] + np.array([0.014 * x, -0.020, -0.012]), 0.0032, 0.0032, 0.0030, 0.002)
    c = fig.part('socken', sock, 0.15, skin='legs', mirror=True)
    c.cone((cx, 0.07, 0.018), (cx, 0.165 if not boot else 0.18, 0.012), 0.034, 0.0365)
    c.disp(RING, (cx, 0.13, 0.016), (0.06, 0.05, 0.06), 0.0010, 30)
    return u
