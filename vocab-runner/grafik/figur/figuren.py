"""Die acht Spielfiguren."""
from kleidung import *
from formen import SIDE as SIDE_COL


def juna():
    f = Figure('juna')
    J = joints()
    H = Head(f, J, 0xe9b995, brow=0x35241a, iris=0x6b4226, lip=0xcf7566, eye=1.04)
    S = Skull(H)
    h = f.part('haare', 0x3b281d, 0.42, 0.5, skin='head', importance=1.5)
    hair_short(h, S)
    trousers(f, J, 0x2e4263, 0x24344f, stripe=0xff7a45)
    hoodie(f, J, 0xf26a35, 0xd4531f)
    hand(f, J, 0xe9b995)
    shoes(f, J, 0xf4f4f1, 0xfafaf7, 0xf26a35, dark=0xdfe3e8)
    backpack(f, J, 0x1f7f7b, 0x17615f, 0xffb52e)
    return f, J


def hair_short(h, S):
    """kurz, voll, zur Seite gestrichen, mit Wirbel"""
    H = S.H
    h.ell(S.o, S.r + 0.010 * H.s, 0.01)
    h.ell(H.q(0, -0.052, -0.158), (0.134 * H.s, 0.166 * H.s, 0.112 * H.s), 0.012 * H.s, op=CUT)
    h.box(H.q(0, -0.215, 0.02), (0.3, 0.11 * H.s, 0.3), 0.02, 0.03 * H.s, euler(-16, 0, 0), op=CUT)
    for x in (1, -1):
        h.ell(H.q(0.162 * x, -0.040, 0.000), (0.034 * H.s, 0.050 * H.s, 0.036 * H.s), 0.012 * H.s, op=CUT)
    # Pony: vom Scheitel links nach rechts gelegt
    L = lambda a, m, b, r, **k: lock(h, S, a, m, b, r, **k)
    L((-38, 62, 0.004), (-14, 52, 0.034), (20, 33, 0.020), (0.026, 0.034, 0.006))
    L((-30, 66, 0.006), (4, 56, 0.038), (42, 34, 0.018), (0.028, 0.036, 0.006))
    L((-24, 72, 0.008), (30, 60, 0.036), (64, 30, 0.014), (0.028, 0.036, 0.006))
    L((-46, 58, 0.002), (-34, 46, 0.026), (-8, 32, 0.016), (0.022, 0.028, 0.005))
    L((-52, 54, 0.002), (-58, 40, 0.018), (-50, 22, 0.010), (0.022, 0.026, 0.005))
    # Haartolle, die nach oben ausbricht
    L((-20, 74, 0.008), (0, 64, 0.052), (24, 56, 0.066), (0.024, 0.028, 0.004), flat=1.5)
    L((-60, 76, 0.006), (-20, 72, 0.044), (6, 66, 0.070), (0.022, 0.026, 0.004), flat=1.5)
    # Oberkopf nach hinten
    for a, e in ((70, 70), (110, 74), (-110, 70), (170, 80), (-70, 72), (-150, 76)):
        L((a - 20, e + 10, 0.004), (a, e - 14, 0.022), (a + 14, e - 40, 0.012), (0.026, 0.032, 0.006))
    # Seiten und Hinterkopf in Lagen
    for i in range(9):
        a = 72 + i * 27
        L((a - 6, 36, 0.004), (a + 4, 14, 0.020), (a + 11, -10, 0.010), (0.022, 0.026, 0.005))
    for i in range(7):
        a = 112 + i * 22.6
        L((a, 4, 0.004), (a + (180 - a) * 0.06, -16, 0.013), (a + (180 - a) * 0.16, -37, 0.004), (0.020, 0.021, 0.004))
    # Wirbel
    L((186, 70, 0.010), (200, 74, 0.044), (228, 62, 0.058), (0.016, 0.014, 0.003), flat=1.4)
    # Koteletten
    for x in (1, -1):
        h.bez(H.q(0.148 * x, 0.040, -0.050), H.q(0.156 * x, 0.0, -0.052), H.q(0.147 * x, -0.030, -0.050), 0.014 * H.s, 0.012 * H.s, 0.004 * H.s, 0.012, 1.8, (x, 0, -0.3))
    h.disp(STRANDS, S.o, (0.26, 0.28, 0.27), 0.0005, 0.0115, extra=(0.16, 1.0), bump=True)



def under_hat(h, S, back=-0.10, color=None):
    """kurzes Haar, das unter einer Mütze hervorschaut"""
    H = S.H
    h.ell(S.o, S.r + 0.007 * H.s, 0.01)
    h.ell(H.q(0, -0.060, -0.158), (0.136 * H.s, 0.166 * H.s, 0.112 * H.s), 0.012 * H.s, op=CUT)
    h.box(H.q(0, -0.225, 0.02), (0.3, 0.11 * H.s, 0.3), 0.02, 0.03 * H.s, euler(-16, 0, 0), op=CUT)
    for x in (1, -1):
        h.ell(H.q(0.162 * x, -0.040, 0.000), (0.034 * H.s, 0.050 * H.s, 0.036 * H.s), 0.012 * H.s, op=CUT)
        h.bez(H.q(0.148 * x, 0.040, -0.050), H.q(0.156 * x, 0.0, -0.052), H.q(0.147 * x, -0.030, -0.050), 0.013 * H.s, 0.011 * H.s, 0.004 * H.s, 0.012, 1.8, (x, 0, -0.3))
    for i in range(9):
        a = 100 + i * 20
        e = a + (180 - a) * 0.10
        lock(h, S, (a, 12, 0.003), (a + 2, -10, 0.011), (e, -34, 0.004), (0.018, 0.021, 0.004))


def ben():
    f = Figure('ben')
    J = joints(torso=1.0, shoulder=1.03)
    skin = 0xc68a62
    H = Head(f, J, skin, jaw=1.12, brow=0x1b1512, iris=0x3d2415, lip=0xa85a4a, nose=1.12, brow_w=1.25, eye=0.98, smile=1.25, blush=0xb8553c)
    S = Skull(H)
    h = f.part('haare', 0x1d1916, 0.40, 0.5, skin='head', importance=1.2)
    under_hat(h, S)
    for a, m, b in (((-14, 40, 0.004), (0, 33, 0.015), (15, 23, 0.013)), ((-2, 42, 0.004), (12, 35, 0.015), (27, 25, 0.011)), ((-26, 40, 0.003), (-15, 33, 0.014), (-3, 23, 0.013))):
        lock(h, S, a, m, b, (0.018, 0.022, 0.004))
    cap(f, S, 0x2f6fd0, 0x24579f, 0xf4f2ee)
    trousers(f, J, 0x46658f, 0x375173, cuff=False, wide=1.05, hem=0.088, gloss=0.16)
    denim(f, J)
    jacket(f, J, 0x3e8e6e, 0x2a6a50, 0xf4f2ee)
    back_print(f, J, 0xf4f2ee, 0xffb52e)
    hand(f, J, skin)
    shoes(f, J, 0x26282c, 0xf6f6f4, 0x2f6fd0, dark=0x34373d, high=True, lace=0xf6f6f4)
    return f, J


def denim(f, J):
    """Jeans: helle Nähte, Taschen, umgeschlagener Saum"""
    p = f['hose']
    T, K, F = leg_axis(J)
    hy = J['hips'][1]
    p.disp(NOISE, (0, 0.5, 0), (0.3, 0.6, 0.3), 0.0006, 0.012)
    p.ell(T + (K - T) * 0.55 + np.array([0, 0, -0.07]), (0.045, 0.16, 0.05)).paint(0x7f9cc2, 0.14, soft=0.04, alpha=0.55)
    p.ell(K + np.array([0, 0.0, -0.06]), (0.04, 0.05, 0.04)).paint(0x8fabcf, 0.14, soft=0.03, alpha=0.6)
    p.box((0.066, hy - 0.052, 0.10), (0.040, 0.046, 0.06), 0.008).paint(0x3f5c84, soft=0.0008)
    p.disp(STITCH, (0.066, hy - 0.012, 0.10), (0.05, 0.03, 0.05), 0.0012, 0.0013, extra=(0.007, 0, 0), bump=True)
    p.disp(GROOVE, (0.066, hy - 0.099, 0.10), (0.05, 0.02, 0.05), -0.0024, 0.0022)
    c = f.part('umschlag', 0x86a3c8, 0.14, skin='legs', mirror=True)
    A = F + np.array([0, 0.098 - F[1], 0]) + (K - F) * 0.02
    c.cyl(A + np.array([0, 0.004, 0.002]), 0.0575, 0.017, 0.007, rot=frame_y(K - A))
    c.disp(NOISE, A, (0.1, 0.05, 0.1), 0.0010, 0.014)
    c.disp(STITCH, A + np.array([0, 0.012, 0]), (0.09, 0.01, 0.09), 0.0009, 0.0012, extra=(0.007, 0, 0), bump=True)


def cap(f, S, color, dark, accent):
    """Kappe, Schirm nach hinten: vorn frei über der Stirn, hinten tief im Nacken"""
    H = S.H
    s = H.s
    tilt = 11.5
    R = euler(tilt, 0, 0)
    up = np.array([0, math.cos(math.radians(tilt)), math.sin(math.radians(tilt))])
    rim = lambda z, d=0.0: H.q(0, 0.058 - z * math.tan(math.radians(tilt)) + d, z)
    p = f.part('kappe', color, 0.24, 0.5, skin='head', mirror=True, importance=1.2)
    o = S.o + np.array([0, 0.012, 0.002]) * s
    p.ell(o, S.r + np.array([0.021, 0.028, 0.021]) * s)
    p.plane(rim(0), -up, 0.006 * s, op=CLIP)
    # Öffnung über der Stirn mit Riemen
    p.ell(rim(-0.170, 0.022), (0.048 * s, 0.040 * s, 0.052 * s), 0.008 * s, op=CUT)
    for a in (0, 60, -60):
        p.disp(GROOVE, o, (0.25, 0.25, 0.25), -0.0022, 0.0024, euler(0, a, 90))
    p.disp(STITCH, rim(0, 0.013), (0.25, 0.014, 0.25), 0.0010, 0.0014, R, extra=(0.009, 0, 0), bump=True)
    p.box(rim(0, 0.004), (0.3, 0.0065, 0.3), 0, rot=R).paint(dark, 0.24, soft=0.0008)
    p.star(H.q(0, 0.112, 0.186), 5, 0.038 * s, 0.0175 * s, 0.05).paint(accent, 0.3, soft=0.0008)
    k = f.part('kappenschirm', dark, 0.26, 0.5, skin='head', mirror=True)
    B = euler(24, 0, 0)
    c = rim(0.205, -0.006)
    k.ell(c, (0.112 * s, 0.0110 * s, 0.100 * s), 0, B)
    k.plane(H.q(0, 0.05, 0.130), (0, 0.2, -1), 0.004, op=CLIP)
    k.ell(c, (0.101 * s, 0.03 * s, 0.089 * s), 0, B).paint(color, 0.24, soft=0.0008)
    k.disp(STITCH, c, (0.10, 0.03, 0.09), 0.0, 0.002, B, extra=(0.009, 0, 0), bump=True)
    b = f.part('kappenknopf', accent, 0.3, 0.5, skin='head', importance=0.5)
    b.ell(o + np.array([0, S.r[1] + 0.028 * s, 0]), (0.011 * s, 0.007 * s, 0.011 * s))
    r = f.part('riemen', dark, 0.3, 0.5, skin='head', mirror=True, importance=0.6)
    m = [p.hit(rim(-0.30, 0.012) + np.array([x, 0, 0]) * s, (0, 0, 1), 0.001) if x > 0.05 else None for x in (0.060,)][0]
    r.bez(m, m * np.array([0.55, 1, 1]) + np.array([0, 0, -0.019]) * s, m * np.array([0, 1, 1]) + np.array([0, 0, -0.0175]) * s, 0.0085 * s, 0.0085 * s, 0.0085 * s, 0.002, 3.0, (0.2, 0, -1))


def back_print(f, J, light, accent):
    """großes Motiv auf dem Jackenrücken: Berggipfel im Kreis"""
    p = f['oberteil']
    y = J['neck'][1] - 0.215
    p.cyl((0, y, 0.12), 0.066, 0.10, 0, rot=euler(90, 0, 0)).paint(light, 0.35, soft=0.0008)
    p.cyl((0, y, 0.12), 0.058, 0.10, 0, rot=euler(90, 0, 0)).paint(0x2a6a50, 0.35, soft=0.0008)
    p.cyl((0.024, y + 0.026, 0.12), 0.0115, 0.10, 0, rot=euler(90, 0, 0), ).paint(accent, 0.35, soft=0.0008)
    p.rows[-1][SIDE_COL] = 1
    m = np.array([0, y - 0.052, 0.12])
    p.box(m + np.array([0.0, 0.028, 0]), (0.034, 0.034, 0.10), 0, rot=euler(0, 0, 45)).paint(light, 0.35, soft=0.0008)
    p.box(m + np.array([0, -0.030, 0]), (0.2, 0.040, 0.10), 0).paint(0x3e8e6e, 0.44, soft=0.0008)
    p.box(m + np.array([0, 0.0085, 0]), (0.052, 0.0035, 0.10), 0).paint(light, 0.35, soft=0.0008)


def lia():
    f = Figure('lia')
    J = joints(shoulder=0.93, hip=0.98, leg=1.02, torso=0.97)
    skin = 0xf1c7a5
    H = Head(f, J, skin, jaw=0.90, nose=0.86, brow=0x7a3f22, iris=0x2f7a5c, lip=0xd8606e, lash=0x2c1712, female=0.8, eye=1.10, brow_w=0.8, blush=0xee7a70)
    S = Skull(H)
    h = f.part('haare', 0xa4532c, 0.48, 0.5, skin='head', importance=1.5)
    hair_back(h, S)
    ponytail(f, H, S, 0xa4532c, 0xff375f)
    headphones(f, H, S, 0x24252a, 0xff375f)
    trousers(f, J, 0x23283a, 0x23283a, cuff=False, wide=0.80, hem=0.115, folds=0.45, gloss=0.34, stripe=(0xff375f,), taper=0.88, pockets=False)
    jacket(f, J, 0x8a5ab0, 0x6a4190, 0xffffff, crop=0.035, cuff_col=0xff375f, band=False)
    p = f['oberteil']
    N = J['neck'][1]
    # Winkelstreifen über Rücken und Brust, Streifen am Ärmel
    for i, c in enumerate((0xffffff, 0xff375f)):
        for z in (0.12, -0.12):
            p.box((0.062, N - 0.150 - 0.024 * i, z), (0.12, 0.0070, 0.075), 0, rot=euler(0, 0, 24)).paint(c, 0.45, soft=0.0007)
    A, E, W = J['arm'], J['fore'], J['hand']
    for i, c in enumerate((0xffffff, 0xff375f)):
        p.box(A + (E - A) * (0.62 + 0.11 * i), (0.08, 0.0068, 0.08), 0, rot=frame_y(E - A)).paint(c, 0.45, soft=0.0007)
    hand(f, J, skin, s=1.06)
    shoes(f, J, 0xff4a6e, 0xffffff, 0xffffff, dark=0xe02d55, lace=0xffffff, star=False, sock=0xffffff)
    return f, J


def hair_back(h, S):
    """streng nach hinten gebunden, seitlicher Pony und lose Strähnen"""
    H = S.H
    h.ell(S.o, S.r + 0.009 * H.s, 0.01)
    h.ell(H.q(0, -0.052, -0.160), (0.126 * H.s, 0.158 * H.s, 0.112 * H.s), 0.014 * H.s, op=CUT)
    h.box(H.q(0, -0.205, 0.03), (0.3, 0.11 * H.s, 0.3), 0.02, 0.03 * H.s, euler(-24, 0, 0), op=CUT)
    for x in (1, -1):
        h.ell(H.q(0.162 * x, -0.040, 0.000), (0.034 * H.s, 0.050 * H.s, 0.036 * H.s), 0.012 * H.s, op=CUT)
    L = lambda a, m, b, r, **k: lock(h, S, a, m, b, r, **k)
    t = (180, 34)
    for a, e in ((58, 22), (78, 4), (98, -14), (120, -28), (145, -36), (66, 44), (100, 36), (128, 12), (150, -8)):
        for x in (1, -1):
            m = (180 - (180 - a) * 0.52, e + (t[1] - e) * 0.55)
            L((x * a, e, 0.002), (x * m[0], m[1], 0.016), (x * 172, 30, 0.016), (0.014, 0.026, 0.012), k=0.006)
    for x, a, e in ((1, 20, 62), (-1, 24, 66), (1, 48, 66), (-1, 52, 64)):
        L((x * a, e - 12, 0.003), (x * (a + 40), e + 16, 0.018), (x * 176, 44, 0.014), (0.018, 0.030, 0.014), k=0.006)
    # Pony, von links nach rechts
    L((-36, 60, 0.006), (-6, 50, 0.030), (30, 30, 0.018), (0.024, 0.032, 0.006))
    L((-30, 66, 0.008), (14, 56, 0.032), (52, 26, 0.014), (0.024, 0.032, 0.006))
    L((-42, 54, 0.004), (-22, 42, 0.024), (6, 28, 0.016), (0.022, 0.026, 0.005))
    L((-46, 54, 0.004), (-54, 36, 0.018), (-56, 12, 0.012), (0.020, 0.023, 0.005))
    # lose Strähnen vor den Ohren
    h.bez(H.q(0.140, 0.075, -0.075), H.q(0.176, 0.000, -0.078), H.q(0.146, -0.082, -0.080), 0.011 * H.s, 0.013 * H.s, 0.0025 * H.s, 0.008, 1.7, (1, 0, -0.4))
    h.bez(H.q(-0.140, 0.075, -0.072), H.q(-0.178, -0.005, -0.070), H.q(-0.142, -0.095, -0.066), 0.011 * H.s, 0.013 * H.s, 0.0025 * H.s, 0.008, 1.7, (-1, 0, -0.4))
    h.disp(STRANDS, S.o, (0.26, 0.28, 0.27), 0.0005, 0.0115, extra=(0.16, 1.0), bump=True)


def tail_points(J, H=None):
    y = J['head'][1] + HEAD_UP
    return [np.array([0, y + 0.105, 0.158]), np.array([0, y + 0.040, 0.268]), np.array([0, y - 0.085, 0.312]), np.array([0, y - 0.215, 0.292])]


def ponytail(f, H, S, color, band):
    P = tail_points(f_J(H))
    t = f.part('zopf', color, 0.48, 0.5, skin='hair', importance=1.4)
    import random
    rnd = random.Random(4)
    for i in range(13):
        a = 2 * math.pi * i / 13
        o = np.array([math.cos(a), math.sin(a) * 0.72, 0]) * (0.028 if i % 2 else 0.040)
        e = np.array([math.cos(a) * 0.030, -0.02 + rnd.uniform(-0.055, 0.02), math.sin(a) * 0.022 + rnd.uniform(-0.012, 0.014)])
        a0, a1, a2, a3 = P[0] + o * 0.35, P[1] + o * 1.25 + np.array([0, 0.012, 0.012]), P[2] + o * 1.15, P[3] + e
        m = (a1 + a2) / 2
        t.bez(a0, a1, m, 0.013, 0.021, 0.022, 0.008, 1.35, o + 1e-3)
        t.rows[-1][STR:STR + 2] = 0.0013, 0.0075
        t.bez(m, a2, a3, 0.022, 0.019, 0.0030, 0.008, 1.35, o + 1e-3)
        t.rows[-1][STR:STR + 2] = 0.0013, 0.0075
    b = f.part('haargummi', band, 0.4, 0.5, skin='head', importance=0.7)
    d = norm(P[1] - P[0])
    b.torus(P[0] + d * 0.012, 0.026, 0.026, 0.0125, 0.0135, rot=frame_y(d))
    b.disp(FOLDS, P[0] + d * 0.012, (0.05, 0.05, 0.05), 0.003, 0.012, extra=(0.01, 1.0))


def f_J(H):
    return {'head': H.c - np.array([0, HEAD_UP * H.s, 0])}


def headphones(f, H, S, color, accent):
    s = H.s
    b = f.part('buegel', color, 0.55, 0.5, skin='head', mirror=True)
    b.bez(H.q(0.176, 0.010, 0.006), H.q(0.196, 0.205, 0.006), H.q(0, 0.212, 0.006), 0.0100 * s, 0.0110 * s, 0.0125 * s, 0.0, 1.0)
    b.bez(H.q(0.10, 0.182, 0.006), H.q(0.052, 0.209, 0.006), H.q(0, 0.2085, 0.006), 0.012 * s, 0.017 * s, 0.019 * s, 0.004, 1.5, (0, 1, 0)).paint(accent, 0.35)
    b.rows[-1][1] = UNION
    b.box(H.q(0, 0.21, 0.006), (0.066 * s, 0.05 * s, 0.05 * s), 0).paint(accent, 0.35, soft=0.0007)
    c = f.part('hoermuschel', color, 0.62, 0.5, skin='head', mirror=True)
    R = euler(0, 0, 90)
    e = H.q(0.176, -0.018, 0.006)
    c.cyl(e, 0.046 * s, 0.014 * s, 0.009 * s, rot=R)
    c.cyl(e + np.array([0.017, 0, 0]) * s, 0.034 * s, 0.006 * s, 0.004 * s, rot=R)
    c.cyl(e + np.array([0.022, 0, 0]) * s, 0.0300 * s, 0.012 * s, 0, rot=R).paint(accent, 0.6, soft=0.0007)
    c.cyl(e + np.array([0.022, 0, 0]) * s, 0.0130 * s, 0.014 * s, 0, rot=R).paint(0xffffff, 0.6, soft=0.0007)
    k = f.part('ohrpolster', 0x3a3b42, 0.2, 0.5, skin='head', mirror=True, importance=0.6)
    k.torus(e - np.array([0.016, 0, 0]) * s, 0.034 * s, 0.034 * s, 0.014 * s, rot=R)


def kenji():
    f = Figure('kenji')
    J = joints(leg=0.97, torso=1.0)
    skin = 0xe2b088
    H = Head(f, J, skin, jaw=1.0, brow=0x161311, iris=0x2a1a10, lip=0xbf6b5a, nose=0.9, eye=0.98, brow_w=0.95, blush=0xd96a52)
    S = Skull(H)
    h = f.part('haare', 0x1b1a1c, 0.46, 0.5, skin='head', importance=1.2)
    under_hat(h, S)
    for a, m, b in (((-32, 32, 0.002), (-22, 26, 0.011), (-15, 16, 0.010)), ((-11, 33, 0.002), (-3, 26, 0.012), (4, 15, 0.010)), ((10, 33, 0.002), (18, 26, 0.011), (26, 17, 0.009)), ((34, 30, 0.002), (42, 24, 0.010), (50, 13, 0.007))):
        lock(h, S, a, m, b, (0.020, 0.024, 0.004))
    beanie(f, H, S, 0x1f7a78, 0xf4f2ee)
    glasses(f, H, 0x24323f)
    trousers(f, J, 0x33476a, 0x283a58, cuff=True, wide=0.98, hem=0.150)
    raincoat(f, J, 0xf2b81e, 0xd89a10, 0x24323f)
    hand(f, J, skin)
    shoes(f, J, 0x7a5636, 0x3a2c22, 0xf2b81e, dark=0x64452a, boot=True, star=False, lace=0xe9d9b8, gloss=0.30, sock=0xd9dde2)
    backpack(f, J, 0x2f4254, 0x22303e, 0xf2b81e, bottle=0xf26a35, charm=0xe0483a)
    return f, J


def beanie(f, H, S, color, light):
    s = H.s
    p = f.part('muetze', color, 0.14, 0.5, skin='head', mirror=True, importance=1.2)
    o = S.o + np.array([0, 0.020, 0.006]) * s
    p.ell(o, S.r + np.array([0.020, 0.036, 0.022]) * s)
    p.plane(H.q(0, 0.080, 0), (0, -1, -0.14), 0.006 * s, op=CLIP)
    p.disp(RING, o, (0.26, 0.26, 0.26), 0.0024, 44)
    for i, (y, h, c) in enumerate(((0.136, 0.0075, light), (0.154, 0.004, light))):
        p.box(H.q(0, y, 0), (0.3, h * s, 0.3), 0, rot=euler(8, 0, 0)).paint(c, 0.14, soft=0.0012)
    b = f.part('muetzenbund', shade(color, 0.80), 0.14, 0.5, skin='head', mirror=True)
    b.cyl(H.q(0, 0.078, 0.006), (0.156 + 0.023) * s, 0.026 * s, 0.013 * s, rot=euler(8, 0, 0), sz=1.045)
    b.disp(RING, H.q(0, 0.078, 0.006), (0.26, 0.06, 0.26), 0.0034, 44, euler(8, 0, 0))
    q = f.part('bommel', light, 0.08, 0.5, skin='head', importance=0.8)
    c = o + np.array([0, S.r[1] + 0.066 * s, 0.004])
    q.ell(c, 0.043 * s)
    q.disp(NOISE, c, 0.07 * s, 0.0052, 0.0155)
    q.disp(NOISE, c, 0.07 * s, 0.0016, 0.0062, bump=True)


def glasses(f, H, color):
    s = H.s
    g = f.part('brille', color, 0.6, 0.5, skin='head', mirror=True, importance=1.3)
    c = H.q(0.0605, -0.002, -0.166)
    R = frame_y(norm([0.16, 0.02, -1]), (0, 1, 0))
    g.torus(c, 0.0405 * s, 0.0455 * s, 0.0052 * s, rot=R)
    g.bez(H.q(0.020, 0.008, -0.168), H.q(0.010, 0.017, -0.176), H.q(0, 0.017, -0.177), 0.0045 * s, 0.0042 * s, 0.0042 * s, 0.003)
    g.bez(H.q(0.104, 0.006, -0.156), H.q(0.156, 0.012, -0.120), H.q(0.158, 0.004, 0.020), 0.0045 * s, 0.0045 * s, 0.0042 * s, 0.003, 1.0)


def raincoat(f, J, color, dark, trim):
    """Regenjacke: glänzend, etwas länger und weiter, Druckknöpfe, Kapuze"""
    p = hoodie(f, J, color, dark, pocket=False, gloss=0.60, long=0.0)
    f.parts = [q for q in f.parts if q.name not in ('kordeln', 'saum', 'buendchen')]
    N = J['neck'][1]
    for i, r in enumerate(p.rows):  # der Saum entfällt, die Jacke fällt gerade
        if r[1] == CLIP:
            p.rows.pop(i)
            break
    p.cone((0, 0.92, 0.004), (0, 0.755, 0.006), 0.140, 0.158, 0.03, sz=0.80)
    p.plane((0, 0.765, 0), (0, -1, 0), 0.006, op=CLIP)
    p.cone((0, 0.81, 0.006), (0, 0.70, 0.006), 0.130, 0.150, 0.006, sz=0.80, op=CUT)
    p.disp(FOLDS, (0.07, 0.82, 0.0), (0.16, 0.09, 0.17), 0.0055, 0.060, euler(0, 0, 70), extra=(0.026, 3.3))
    p.box((0, 0.778, 0), (0.3, 0.0050, 0.3), 0).paint(dark, 0.55, soft=0.0008)
    p.box((0, 0.95, -0.14), (0.020, 0.4, 0.07), 0).paint(dark, 0.55, soft=0.0008)
    p.disp(GROOVE, (0.020, 0.95, -0.13), (0.03, 0.4, 0.07), -0.0024, 0.0024, euler(0, 0, 90))
    p.box((0, N - 0.180, 0.12), (0.2, 0.0090, 0.08), 0).paint(0xe9edf0, 0.75, soft=0.0008)
    A, E, W = J['arm'], J['fore'], J['hand']
    p.box(A + (E - A) * 0.66, (0.08, 0.0085, 0.08), 0, rot=frame_y(E - A)).paint(0xe9edf0, 0.75, soft=0.0008)
    p.box((0.094, 0.862, -0.10), (0.040, 0.030, 0.06), 0.004, rot=euler(0, 0, -4)).paint(dark, 0.55, soft=0.0008)
    p.disp(GROOVE, (0.094, 0.892, -0.10), (0.05, 0.02, 0.05), -0.0035, 0.0028, euler(0, 0, -4))
    k = f.part('knoepfe', trim, 0.6, 0.5, skin='body', importance=0.5)
    for i in range(4):
        q = p.hit((0.0, N - 0.10 - i * 0.082, -0.4), (0, 0, 1), 0.001)
        k.cyl(q, 0.0092, 0.0030, 0.0015, rot=euler(90, 0, 0))
    c = f.part('aermelbund', dark, 0.55, 0.5, skin='arms', mirror=True)
    c.cyl(W + (E - W) * 0.10, 0.041, 0.024, 0.006, rot=frame_y(E - W), taper=0.05)
    return p


def zoe():
    f = Figure('zoe')
    J = joints(shoulder=0.96, leg=1.04, torso=0.97)
    skin = 0x8d5a3c
    H = Head(f, J, skin, jaw=0.92, nose=1.0, brow=0x1c110b, iris=0x4a2a14, lip=0xa4484a, lash=0x140c08, female=0.7, eye=1.08, brow_w=0.95, blush=0xa04a34, smile=1.3)
    S = Skull(H)
    curls(f, H, S, 0x2a1b12)
    headband(f, H, S, 0xffffff, 0x34c759)
    bare_legs(f, J, skin, 0xffffff, 0.285, (0x34c759, 0x1fa39a))
    shorts(f, J, 0xf4f4f2, 0x1b8a83, 0x34c759)
    bare_arms(f, J, skin)
    p = jersey(f, J, 0x1fa39a, 0x14807a, 0xffffff)
    # Rückennummer 7
    y = J['neck'][1] - 0.175
    p.box((0.0, y + 0.040, 0.12), (0.043, 0.0115, 0.08), 0).paint(0xffffff, 0.3, soft=0.0008)
    p.box((0.010, y - 0.012, 0.12), (0.0125, 0.0565, 0.08), 0, rot=euler(0, 0, -22)).paint(0xffffff, 0.3, soft=0.0008)
    p.rows[-1][SIDE_COL] = 0
    w = f.part('schweissband', 0xffffff, 0.14, skin='arms', mirror=True)
    E, W = J['fore'], J['hand']
    w.cyl(W + (E - W) * 0.20, 0.0335, 0.024, 0.009, rot=frame_y(E - W))
    w.box(W + (E - W) * 0.20, (0.05, 0.006, 0.05), 0, rot=frame_y(E - W)).paint(0x34c759, soft=0.0008)
    w.disp(NOISE, W + (E - W) * 0.20, (0.05, 0.05, 0.05), 0.0010, 0.008)
    hand(f, J, skin, s=1.08)
    shoes(f, J, 0xf6f6f4, 0xffffff, 0x34c759, dark=0xd6eadb, lace=0x34c759, sock=0xffffff)
    unmirror_number(f)
    return f, J


def unmirror_number(f):
    """Die Ziffer darf nicht gespiegelt werden: Formen mit SIDE = ±1 sehen echte Koordinaten"""
    p = f['oberteil']
    rows = [r for r in p.rows if r[1] == PAINT and abs(r[5] - 0.12) < 1e-6 and r[9 + 6 + 2] == 0.08]
    p.rows = [r for r in p.rows if not any(r is q for q in rows)]
    for r in rows:
        for s in (1, -1):
            q = r.copy()
            q[SIDE_COL] = s
            p.rows.append(q)


def curl_points(J):
    y = J['head'][1] + HEAD_UP
    return [np.array([0, y + 0.10, 0.10]), np.array([0, y + 0.17, 0.19]), np.array([0, y + 0.22, 0.27])]


def curls(f, H, S, color):
    """volle Locken, vom Stirnband nach hinten gehalten"""
    import random
    r = random.Random(11)
    s = H.s
    h = f.part('haare', color, 0.34, 0.5, skin='head', importance=1.1)
    h.ell(S.o, S.r + 0.010 * s, 0.01)
    h.ell(H.q(0, -0.050, -0.162), (0.128 * s, 0.160 * s, 0.112 * s), 0.014 * s, op=CUT)
    h.box(H.q(0, -0.205, 0.03), (0.3, 0.11 * s, 0.3), 0.02, 0.03 * s, euler(-22, 0, 0), op=CUT)
    for x in (1, -1):
        h.ell(H.q(0.162 * x, -0.040, 0.000), (0.034 * s, 0.050 * s, 0.036 * s), 0.012 * s, op=CUT)
    h.disp(NOISE, S.o, (0.3, 0.3, 0.3), 0.0013, 0.015)
    h.disp(NOISE, S.o, (0.3, 0.3, 0.3), 0.0012, 0.008, bump=True)
    for x in (1, -1):
        for i in range(3):
            a = H.q((0.142 + 0.006 * i) * x, 0.052 - 0.030 * i, -0.070 + 0.006 * i)
            curl(h, a, 0.0125 * s, r)
    t = f.part('locken', color, 0.34, 0.5, skin='hair', importance=0.9)
    c = H.q(0, 0.088, 0.105)
    R = np.array([0.168, 0.150, 0.135]) * s
    t.ell(c, R * 0.84, 0.0)
    n = 120
    for i in range(n):
        k = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996 + 0.3
        d = np.array([math.cos(a) * math.sqrt(1 - k * k), k, math.sin(a) * math.sqrt(1 - k * k)])
        q = c + d * R * r.uniform(0.86, 0.99)
        if q[2] < H.c[2] - 0.045 * s:
            continue
        curl(t, q, r.uniform(0.017, 0.024) * s, r, d)


def curl(p, c, size, r, d=None):
    """eine Locke: kleiner, schräg liegender Ring"""
    u = norm(np.array([r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)]))
    if d is not None:
        u = norm(np.cross(d, u))
    p.torus(c, size * 0.80, size * 0.80, size * 0.62, rot=frame_y(u), k=0.003)


def headband(f, H, S, color, stripe):
    s = H.s
    b = f.part('stirnband', color, 0.16, 0.5, skin='head', mirror=True, importance=1.2)
    R = euler(15, 0, 0)
    o = S.o + np.array([0, 0.052, 0.0]) * s
    b.ell(S.o, S.r + 0.0185 * s)
    b.box(o, (0.3, 0.0215 * s, 0.3), 0.004, 0.008 * s, R, op=CLIP)
    b.disp(NOISE, o, (0.3, 0.3, 0.3), 0.0010, 0.008)
    b.box(o, (0.3, 0.0070 * s, 0.3), 0, rot=R).paint(stripe, 0.16, soft=0.0010)


def flinn():
    f = Figure('flinn')
    J = joints(shoulder=0.94, torso=0.98)
    H = fox_head(f, J)
    fur, white, dark = 0xe8742c, 0xfaf0e2, 0x33241c
    p = f.part('fell', fur, 0.20, 0.5, skin='body', mirror=True)
    y = torso_shape(p, J, -0.004)
    p.ell((0, 0.845, 0.004), (0.138, 0.075, 0.108), 0.05)
    A, E, W = J['arm'], J['fore'], J['hand']
    p.cone(A, E, 0.052, 0.043, 0.035)
    p.cone(E, W, 0.043, 0.036, 0.025)
    p.cone((0, J['neck'][1] - 0.05, 0.02), (0, J['head'][1] + 0.05, 0.018), 0.066, 0.058, 0.04)
    N = J['neck'][1]
    p.ell((0, N - 0.09, -0.110), (0.080, 0.150, 0.075)).paint(white, 0.18, soft=0.006)
    p.ell(W, (0.075, 0.105, 0.075)).paint(dark, 0.2, soft=0.006)
    fur_relief(p, (0, 1.0, 0), (0.6, 0.5, 0.3))
    # drei große Büschel im Ausschnitt der Weste
    b = f.part('brustfell', white, 0.18, 0.5, skin='chest', mirror=True)
    tuft(b, [((0.030, N - 0.035, -0.070), (0.036, N - 0.110, -0.124)), ((0.0, N - 0.045, -0.078), (0.0, N - 0.150, -0.132)), ((0.0, N - 0.020, -0.070), (0.012, N - 0.095, -0.128))], 0.030)
    l = f.part('beinfell', fur, 0.20, 0.5, skin='legs', mirror=True)
    T, K, F = leg_axis(J)
    hy = J['hips'][1]
    l.ell((0, hy + 0.005, 0.004), (0.134, 0.090, 0.104))
    l.ell((0.058, hy - 0.045, 0.026), (0.072, 0.072, 0.080), 0.04)
    l.cone(T, K + np.array([0, 0.02, 0]), 0.082, 0.053, 0.03)
    l.cone(K + np.array([0, 0.02, 0]), F + np.array([0, 0.02, 0]), 0.053, 0.040, 0.03)
    l.ell(K + (F - K) * 0.35 + np.array([0, 0, 0.016]), (0.046, 0.085, 0.043), 0.035)
    l.box((0, 0.10, 0), (0.4, 0.165, 0.4), 0).paint(dark, 0.2, soft=0.008)
    fur_relief(l, (0, 0.5, 0), (0.3, 0.6, 0.3))
    hand(f, J, dark, glove=True, gloss=0.2, s=1.10)
    paws(f, J, dark)
    fox_tail(f, J, fur, white)
    vest(f, J, 0x1f6f78, 0x174f57, 0xd9dde2)
    scarf(f, J, 0xf2b630, 0xfaf0e2)
    return f, J


def fur_relief(p, c, r):
    p.disp(NOISE, c, r, 0.0012, 0.045)
    p.disp(NOISE, c, r, 0.0007, 0.0105, bump=True)


def tuft(p, items, r, color=None):
    for a, b in items:
        a, b = np.asarray(a), np.asarray(b)
        m = (a + b) / 2 + np.array([0, 0, -0.012])
        p.bez(a, m, b, r, r * 0.8, r * 0.12, 0.010, 1.5, (0, 0, 1))
        p.rows[-1][STR:STR + 2] = 0.0012, 0.0075


def fox_head(f, J):
    fur, white, dark = 0xe8742c, 0xfaf0e2, 0x33241c
    s = 1.0
    H = Head.__new__(Head)
    H.f, H.s, H.c, H.skin = f, s, np.array([0, J['head'][1] + 0.180, -0.004]), fur
    q = H.q
    p = H.p = f.part('kopf', fur, 0.20, 0.5, skin='head', mirror=True, importance=2.0)
    p.ell(q(0, 0.020, 0.010), (0.160, 0.146, 0.150))
    p.ell(q(0, -0.045, -0.030), (0.140, 0.098, 0.115), 0.06)
    p.cone(q(0, -0.030, -0.110), q(0, -0.062, -0.215), 0.070, 0.030, 0.050, sx=1.0)
    p.ell(q(0, -0.052, -0.232), (0.026, 0.021, 0.024), 0.020)
    p.ell(q(0.082, -0.072, -0.060), (0.062, 0.052, 0.066), 0.045)
    # Wangenfell
    for (a, m, b, r) in (((0.10, -0.035, -0.035), (0.168, -0.060, -0.020), (0.206, -0.090, 0.004), 0.034), ((0.09, -0.070, -0.040), (0.145, -0.105, -0.024), (0.172, -0.142, -0.002), 0.032), ((0.06, -0.100, -0.040), (0.095, -0.140, -0.030), (0.115, -0.176, -0.012), 0.028)):
        p.bez(q(*a), q(*m), q(*b), r, r * 0.8, r * 0.10, 0.018, 1.5, (0.3, 0, -1))
        p.rows[-1][STR:STR + 2] = 0.0012, 0.0080
    # Stirnbüschel
    for x, h in ((0.0, 0.052), (0.024, 0.040), (-0.024, 0.038)):
        p.bez(q(x * 0.6, 0.140, -0.085), q(x, 0.150 + h, -0.095), q(x * 2.6 + 0.012, 0.150 + h * 1.1, -0.045), 0.022, 0.017, 0.002, 0.012, 1.4, (0, 0, 1), side=0)
    ex, ey, ez, er = 0.066, 0.012, -0.092, 0.0465
    p.ell(q(0.066, 0.010, -0.150), (0.046, 0.038, 0.030), 0.030, op=CUT)
    E = q(ex, ey, ez)
    p.ell(E, er + 0.0045, 0.010)
    look = norm([0.17, 0.0, -1.0])
    rot = frame_y(look, (0, 1, 0))
    o = E + look * er
    hy, wx = 0.0245, 0.0325
    p.cyl(o, hy, 0.030, 0.004, 0.003, rot, sx=1.0, sz=wx / hy, op=CUT)
    p.ell(E, er - 0.001, 0.0, op=CUT)
    # Zeichnung: weiße Wangen und Schnauze, dunkle Lidstriche
    p.ell(q(0.088, -0.098, -0.080), (0.110, 0.068, 0.120)).paint(white, 0.18, soft=0.006)
    p.ell(q(0, -0.090, -0.200), (0.055, 0.052, 0.10)).paint(white, 0.18, soft=0.006)
    # Maul: Kerbe unter der Nase, Lächeln läuft die Schnauze entlang bis in die Wange
    m = [p.hit(q(x, y, -0.40), norm([dx, 0.0, 1.0]), -0.0010) for x, y, dx in ((0.0, -0.068, 0.0), (0.030, -0.083, 0.0), (0.066, -0.066, 0.0))]
    p.bez(m[0] + np.array([0, 0.012, 0]), m[0], m[0] + np.array([0, -0.008, 0.001]), 0.0016, 0.0018, 0.0018, 0.002, op=CUT)
    p.bez(m[0] + np.array([0, -0.006, 0]), 2 * m[1] - (m[0] + m[2]) / 2, m[2], 0.0022, 0.0028, 0.0014, 0.003, op=CUT)
    p.bez(m[0] + np.array([0, -0.006, 0]), 2 * m[1] - (m[0] + m[2]) / 2, m[2], 0.0030, 0.0036, 0.0018, 0).paint(dark, 0.3, soft=0.0008)
    p.bez(m[0] + np.array([0, 0.012, 0]), m[0], m[0] + np.array([0, -0.008, 0.001]), 0.0022, 0.0024, 0.0024, 0).paint(dark, 0.3, soft=0.0008)
    p.ell(q(0.062, 0.0665, -0.130), (0.029, 0.0095, 0.05), rot=euler(0, 0, 10)).paint(white, 0.18, soft=0.003)
    p.cyl(o + np.array([0, 0.0044, 0]), hy + 0.0036, 0.030, 0.004, 0, rot, sx=1.0, sz=(wx + 0.0050) / hy).paint(dark, 0.3, soft=0.0010)
    p.disp(NOISE, q(0, 0, 0.02), (0.22, 0.2, 0.2), 0.0007, 0.011, bump=True)
    p.disp(STRANDS, q(0, 0.02, 0.0), (0.2, 0.2, 0.2), 0.0004, 0.0085, extra=(0.16, 1.0), bump=True)
    n = f.part('nase', 0x241a17, 0.78, 0.5, skin='head', mirror=True)
    n.ell(q(0, -0.038, -0.249), (0.0215, 0.0155, 0.0150))
    n.ell(q(0.0095, -0.042, -0.262), (0.0042, 0.0038, 0.006), 0.003, op=CUT)
    e = f.part('ohren', fur, 0.20, 0.5, skin='head', mirror=True, importance=1.4)
    a, b = q(0.082, 0.112, 0.010), q(0.138, 0.290, 0.020)
    e.cone(a, b, 0.060, 0.010, sz=0.55, rot=None) if False else e.bez(a, (a + b) / 2 + np.array([0.010, 0.0, 0]), b, 0.060, 0.042, 0.006, 0.0, 2.2, (0.25, 0, -1))
    e.bez(a + np.array([0.004, 0.006, -0.032]), (a + b) / 2 + np.array([0.012, 0.0, -0.026]), b + np.array([-0.002, -0.030, -0.012]), 0.042, 0.029, 0.003, 0.006, 1.5, (0.25, 0, -1), op=CUT)
    e.bez(a + np.array([0.004, 0.006, -0.026]), (a + b) / 2 + np.array([0.012, 0.0, -0.022]), b + np.array([-0.002, -0.030, -0.010]), 0.045, 0.031, 0.004, 0, 1.4, (0.25, 0, -1)).paint(0xf3d9c4, 0.18, soft=0.002)
    e.ell(b, (0.06, 0.078, 0.06)).paint(dark, 0.2, soft=0.006)
    e.disp(NOISE, (a + b) / 2, (0.1, 0.14, 0.08), 0.0008, 0.0105, bump=True)
    for sx in (1, -1):
        m = np.array([sx, 1, 1])
        f.eyes.append([*(E * m), er, *(norm([0.08, -0.01, -1.0]) * m), 0.0272, 0.0150, *col(0xa85a10)])
    # Halsansatz
    p.cone((0, J['neck'][1] - 0.03, 0.02), q(0, -0.08, 0.02), 0.060, 0.062, 0.04)
    return H


def paws(f, J, dark):
    F_, X = J['foot'], J['toe']
    cx, tx = F_[0], X[0] + 0.004
    s = f.part('pfoten', dark, 0.22, 0.5, skin='foot', mirror=True)
    s.ell((tx, 0.036, -0.082), (0.050, 0.036, 0.070))
    s.ell((cx, 0.046, 0.010), (0.041, 0.046, 0.070), 0.03)
    s.cone((cx, 0.06, 0.018), (cx, 0.13, 0.015), 0.040, 0.040, 0.03)
    for i, x in enumerate((-0.030, 0.0, 0.030)):
        s.ell((tx + x, 0.028, -0.140 + abs(x) * 0.5), (0.0185, 0.024, 0.026), 0.008)
    s.plane((0, 0.0, 0), (0, -1, 0), 0.010, op=CLIP)
    s.disp(NOISE, (cx, 0.05, -0.04), (0.1, 0.1, 0.16), 0.0014, 0.02)
    b = f.part('ballen', 0xe7a08a, 0.3, 0.0, skin='foot', mirror=True, importance=0.6)
    b.ell((tx, 0.004, -0.075), (0.026, 0.008, 0.022))
    for x in (-0.028, 0.0, 0.028):
        b.ell((tx + x, 0.005, -0.128 + abs(x) * 0.4), (0.010, 0.007, 0.012))
    b.ell((cx, 0.005, 0.040), (0.022, 0.007, 0.022))


def fox_tail_points(J):
    y = J['hips'][1]
    return [np.array([0, y + 0.030, 0.105]), np.array([0, y - 0.010, 0.255]), np.array([0, y + 0.120, 0.400]), np.array([0, y + 0.345, 0.430])]


def fox_tail(f, J, fur, white):
    P = fox_tail_points(J)
    t = f.part('schweif', fur, 0.20, 0.5, skin='tail', importance=1.2)
    m = (P[1] + P[2]) / 2
    t.bez(P[0], P[1] + np.array([0, -0.02, 0.0]), m, 0.030, 0.062, 0.092, 0.01)
    t.bez(m, P[2] + np.array([0, -0.02, 0.03]), P[3], 0.092, 0.108, 0.010, 0.03)
    import random
    r = random.Random(5)
    for i in range(34):
        u = 0.25 + 0.72 * (i / 34)
        a = i * 2.4
        if u < 0.5:
            k = u * 2
            c = (1 - k) ** 2 * P[0] + 2 * k * (1 - k) * P[1] + k * k * m
            d = norm(P[1] - P[0] + (m - P[0]) * k)
            rad = 0.03 + 0.062 * k
        else:
            k = u * 2 - 1
            c = (1 - k) ** 2 * m + 2 * k * (1 - k) * P[2] + k * k * P[3]
            d = norm((P[2] - m) * (1 - k) + (P[3] - P[2]) * k)
            rad = 0.100 * (1 - k ** 2.2) + 0.012
        n = norm(np.cross(d, [1, 0, 0]))
        o = np.array([1.0, 0, 0]) * math.cos(a) + n * math.sin(a)
        b0 = c + o * rad * 0.62
        t.bez(b0, b0 + d * 0.055 + o * rad * 0.42, b0 + d * r.uniform(0.10, 0.13) + o * rad * 0.40, 0.030, 0.024, 0.002, 0.014, 1.5, o)
        t.rows[-1][STR:STR + 2] = 0.0014, 0.0085
    t.ell(P[3] + np.array([0, 0.010, 0.010]), (0.15, 0.155, 0.16)).paint(white, 0.18, soft=0.010)


def scarf(f, J, color, stripe):
    N = J['neck'][1]
    p = f.part('schal', color, 0.14, 0.5, skin='body', mirror=True, importance=1.2)
    p.torus((0, N + 0.008, 0.012), 0.078, 0.076, 0.029, 0.031, rot=euler(-10, 0, 0))
    p.torus((0, N - 0.022, 0.010), 0.088, 0.086, 0.026, 0.026, rot=euler(-6, 0, 0), k=0.008)
    p.disp(FOLDS, (0, N, 0.0), (0.14, 0.08, 0.14), 0.0055, 0.026, euler(0, 0, 14), extra=(0.02, 1.2))
    p.disp(RING, (0, N, 0.0), (0.14, 0.08, 0.14), 0.0008, 60)
    e = f.part('schalende', color, 0.14, 0.5, skin='body', importance=1.0)
    a, b, c = np.array([0.045, N - 0.03, 0.080]), np.array([0.075, N - 0.12, 0.150]), np.array([0.085, N - 0.255, 0.142])
    e.bez(a, b, c, 0.030, 0.034, 0.038, 0.004, 3.0, (0.3, 0.1, 1))
    e.ell((0.045, N - 0.030, 0.090), (0.034, 0.030, 0.030), 0.015)
    e.disp(FOLDS, (0.075, N - 0.13, 0.14), (0.06, 0.13, 0.05), 0.003, 0.030, euler(0, 0, 80), extra=(0.014, 0.5))
    for i in range(3):
        e.box(c + np.array([0, 0.024 + i * 0.030, 0]), (0.08, 0.0065, 0.06), 0).paint(stripe, 0.14, soft=0.0008)
    for i in range(6):
        q = c + np.array([-0.030 + i * 0.012, -0.030, 0.0])
        e.cone(q, q + np.array([0, -0.026, 0.002]), 0.0055, 0.0042, 0.002)


def robo():
    f = Figure('robo')
    J = joints(shoulder=1.08, hip=1.05, torso=0.98)
    shell, dark, mid, glow = 0xe6eaef, 0x3b424b, 0xaab3be, 0x4fd8ff
    N = J['neck'][1]
    A, E, W, G = J['arm'], J['fore'], J['hand'], J['grip']
    T, K, F_ = leg_axis(J)
    hy = J['hips'][1]
    G_ = 0.62
    # Kopf: Kapsel mit Bildschirmgesicht
    c = np.array([0, J['head'][1] + 0.165, 0.0])
    h = f.part('kopf', shell, G_, 0.5, skin='head', mirror=True, importance=1.4)
    h.box(c, (0.158, 0.128, 0.138), 0.086)
    h.box(c + np.array([0, -0.004, -0.100]), (0.128, 0.094, 0.052), 0.060, 0.010, op=CUT)
    h.disp(GROOVE, c + np.array([0, 0.070, 0]), (0.3, 0.05, 0.3), -0.0028, 0.0026)
    h.disp(GROOVE, c, (0.05, 0.3, 0.3), -0.0024, 0.0024, euler(0, 0, 90))
    h.box(c + np.array([0, 0.115, 0]), (0.030, 0.05, 0.3), 0).paint(0xff8a3d, 0.6, soft=0.0008)
    v = f.part('bildschirm', 0x10161d, 0.92, 0.5, skin='head', mirror=True, importance=1.4)
    v.box(c + np.array([0, -0.004, -0.086]), (0.119, 0.085, 0.046), 0.052)
    # leuchtende Augen und Lächeln
    v.cyl(c + np.array([0.050, 0.014, -0.13]), 0.0225, 0.06, 0, rot=euler(90, 0, 0), sz=1.28).paint(glow, 0.9, 0.5, 0.9, soft=0.0012)
    v.arc(c + np.array([0, -0.002, -0.13]), 0.046, 0.0048, 40, rot=euler(0, 0, 180), ry=0.06).paint(glow, 0.9, 0.5, 0.9, soft=0.0012)
    o = f.part('ohrscheiben', dark, 0.5, 0.9, skin='head', mirror=True)
    R = euler(0, 0, 90)
    o.cyl(c + np.array([0.160, -0.002, 0.004]), 0.046, 0.013, 0.006, rot=R)
    o.cyl(c + np.array([0.174, -0.002, 0.004]), 0.030, 0.007, 0.004, rot=R)
    o.cyl(c + np.array([0.180, -0.002, 0.004]), 0.0205, 0.02, 0, rot=R).paint(glow, 0.8, 0.5, 0.7, soft=0.001)
    # Antenne
    P = antenna_points(J)
    a = f.part('antenne', dark, 0.6, 1.0, skin='hair', importance=0.8)
    a.cyl(P[0] + np.array([0, -0.004, 0]), 0.020, 0.010, 0.005)
    a.chain([P[0], P[1], P[2]], [0.0060, 0.0050, 0.0045])
    b = f.part('antennenlicht', 0xff8a3d, 0.7, 0.5, 0.8, skin='hair')
    b.ell(P[2] + np.array([0, 0.016, 0]), 0.0195)
    # Hals
    n = f.part('hals', dark, 0.35, 0.5, skin='head', mirror=True)
    n.cyl((0, (N + c[1] - 0.128) / 2, 0.010), 0.046, 0.055, 0.004)
    n.disp(RIBS, (0, N, 0), (0.08, 0.12, 0.08), 0.0042, 0.018)
    # Rumpf
    t = f.part('rumpf', shell, G_, 0.5, skin='chest', mirror=True)
    t.box((0, N - 0.125, 0.008), (0.158, 0.120, 0.118), 0.075, taper=(0.10, 0.02))
    t.ell((0.0, N - 0.03, 0.012), (0.125, 0.045, 0.085), 0.03)
    t.disp(GROOVE, (0, N - 0.055, 0), (0.3, 0.05, 0.3), -0.0028, 0.0026)
    t.disp(GROOVE, (0.098, N - 0.12, 0), (0.05, 0.2, 0.3), -0.0024, 0.0024, euler(0, 0, 90))
    t.cyl((0, N - 0.125, -0.118), 0.046, 0.022, 0.004, 0.004, rot=euler(90, 0, 0), op=CUT)
    t.box((0, N - 0.205, 0), (0.3, 0.012, 0.3), 0).paint(0xff8a3d, 0.6, soft=0.0008)
    w = f.part('kern', dark, 0.5, 0.9, skin='chest')
    w.torus((0, N - 0.125, -0.104), 0.040, 0.040, 0.0085, rot=euler(90, 0, 0))
    k = f.part('kernlicht', glow, 0.8, 0.5, 1.0, skin='chest')
    k.ell((0, N - 0.125, -0.098), (0.034, 0.034, 0.014))
    # Rücken: Antriebsmodul mit Lüftungsschlitzen und zwei Düsen
    r = f.part('modul', mid, 0.5, 0.7, skin='pack', mirror=True)
    r.box((0, N - 0.135, 0.150), (0.098, 0.105, 0.045), 0.026)
    r.box((0, N - 0.098, 0.192), (0.066, 0.040, 0.02), 0.006, 0.003, op=CUT)
    for i in range(4):
        r.box((0, N - 0.072 - i * 0.018, 0.186), (0.064, 0.0045, 0.008), 0.003, 0.0, euler(28, 0, 0))
    r.box((0, N - 0.098, 0.20), (0.068, 0.042, 0.022), 0).paint(0x2a3037, 0.4, 0.8, soft=0.0008)
    r.box((0, N - 0.180, 0.20), (0.050, 0.0075, 0.03), 0.004).paint(glow, 0.8, 0.5, 0.8, soft=0.0008)
    d = f.part('duesen', dark, 0.55, 1.0, skin='pack', mirror=True)
    d.cone((0.055, N - 0.215, 0.158), (0.055, N - 0.268, 0.170), 0.022, 0.032, 0.0)
    d.cone((0.055, N - 0.245, 0.165), (0.055, N - 0.30, 0.177), 0.018, 0.030, 0.002, op=CUT)
    d.plane((0.055, N - 0.278, 0.170), (0, -1, 0.2), 0.002, op=CLIP)
    d.ell((0.055, N - 0.255, 0.168), (0.020, 0.02, 0.020)).paint(glow, 0.8, 0.5, 0.9, soft=0.004)
    # Balgen an der Taille, Becken
    m = f.part('taille', dark, 0.35, 0.5, skin='body', mirror=True)
    m.cyl((0, (N - 0.24 + hy + 0.04) / 2, 0.006), 0.098, 0.075, 0.006, sz=0.82)
    m.disp(RIBS, (0, N - 0.27, 0), (0.2, 0.12, 0.2), 0.0055, 0.026)
    q = f.part('becken', shell, G_, 0.5, skin='rigid:hips', mirror=True)
    q.box((0, hy + 0.006, 0.006), (0.140, 0.058, 0.104), 0.045)
    q.cone((0.085, hy - 0.06, 0.0), (0.125, hy - 0.10, 0.0), 0.075, 0.075, 0.012, op=CUT)
    q.disp(GROOVE, (0, hy + 0.012, 0), (0.3, 0.03, 0.3), -0.0024, 0.0024)
    # Arme und Beine: dunkle Gelenke, helle Schalen
    g = f.part('armgelenke', dark, 0.40, 0.5, skin='body', mirror=True)
    g.ell(A + np.array([-0.006, 0, 0]), 0.046)
    g.cone(A, E, 0.030, 0.028, 0.01)
    g.ell(E, 0.037, 0.01)
    g.cone(E, W, 0.028, 0.026, 0.01)
    g.disp(RIBS, (A + E) / 2, (0.05, 0.3, 0.05), 0.002, 0.016, frame_y(E - A))
    s = f.part('armschalen', shell, G_, 0.5, skin='arms', mirror=True)
    s.ell(A + np.array([0.016, 0.014, 0]), (0.066, 0.062, 0.070))
    s.ell(A + np.array([-0.012, -0.030, 0]), (0.056, 0.056, 0.056), 0.004, op=CUT)
    u = E - A
    s.cyl(A + u * 0.60, 0.043, 0.042, 0.014, rot=frame_y(u), taper=0.08)
    u2 = W - E
    s.cyl(E + u2 * 0.60, 0.046, 0.062, 0.018, rot=frame_y(-u2), taper=-0.10)
    s.box(E + u2 * 0.60, (0.09, 0.007, 0.09), 0, rot=frame_y(u2)).paint(0xff8a3d, 0.6, soft=0.0008)
    s.box(E + u2 * 0.86, (0.09, 0.0045, 0.09), 0, rot=frame_y(u2)).paint(glow, 0.8, 0.5, 0.6, soft=0.0008)
    hand(f, J, dark, glove=True, gloss=0.45, metal=0.6, s=1.22)
    g = f.part('beingelenke', dark, 0.40, 0.5, skin='legs', mirror=True)
    g.ell(T + np.array([0.004, -0.012, 0]), (0.062, 0.062, 0.062))
    g.cone(T, K, 0.040, 0.036, 0.01)
    g.ell(K, 0.046, 0.01)
    g.cone(K, F_ + np.array([0, 0.02, 0]), 0.036, 0.034, 0.01)
    g.disp(RIBS, (T + K) / 2, (0.07, 0.4, 0.07), 0.002, 0.018, frame_y(K - T))
    l = f.part('beinschalen', shell, G_, 0.5, skin='legs', mirror=True)
    u = K - T
    l.cyl(T + u * 0.50, 0.066, 0.088, 0.026, rot=frame_y(-u), taper=-0.10)
    u2 = F_ - K
    l.cyl(K + u2 * 0.56 + np.array([0, 0, 0.004]), 0.058, 0.108, 0.026, rot=frame_y(u2), taper=0.08)
    l.disp(GROOVE, T + u * 0.62, (0.1, 0.03, 0.1), -0.0022, 0.0022, frame_y(u))
    l.box(K + u2 * 0.80, (0.1, 0.0070, 0.1), 0, rot=frame_y(u2)).paint(0xff8a3d, 0.6, soft=0.0008)
    l.box(K + u2 * 0.30 + np.array([0, 0, 0.06]), (0.012, 0.030, 0.03), 0.006).paint(glow, 0.8, 0.5, 0.7, soft=0.0008)
    z = f.part('knieschutz', mid, 0.55, 0.8, skin='pair:shin', mirror=True)
    z.ell(K + np.array([0, -0.004, -0.030]), (0.036, 0.044, 0.026))
    boots(f, J, shell, dark, 0xff8a3d, glow)
    return f, J


def antenna_points(J):
    y = J['head'][1] + 0.165 + 0.128
    return [np.array([0.0, y - 0.002, 0.030]), np.array([0.0, y + 0.060, 0.034]), np.array([0.0, y + 0.115, 0.044])]


def boots(f, J, shell, dark, accent, glow=None, gloss=0.6):
    F_, X = J['foot'], J['toe']
    cx, tx = F_[0], X[0] + 0.004
    s = f.part('sohlen', dark, 0.35, skin='foot', mirror=True, importance=0.8)
    s.cyl((tx, 0.017, -0.080), 0.054, 0.017, 0.007, sz=1.36)
    s.cyl((cx, 0.017, 0.036), 0.048, 0.017, 0.007, 0.05, sz=1.24)
    s.disp(RIBS, (cx, 0.004, -0.03), (0.12, 0.014, 0.2), 0.0030, 0.022, euler(90, 0, 0))
    if glow:
        s.box((cx, 0.024, -0.03), (0.2, 0.0035, 0.3), 0).paint(glow, 0.8, 0.5, 0.7, soft=0.0008)
    u = f.part('stiefel', shell, gloss, 0.5, skin='foot', mirror=True)
    u.ell((tx, 0.052, -0.084), (0.049, 0.040, 0.066))
    u.ell((cx, 0.066, -0.020), (0.046, 0.050, 0.070), 0.03)
    u.cone((cx, 0.075, 0.022), (cx, 0.150, 0.018), 0.048, 0.050, 0.03)
    u.plane((cx, 0.026, 0), (0, -1, 0), 0.004, op=CLIP)
    u.plane((cx, 0.158, 0), (0, 1, 0), 0.010, op=CLIP)
    u.cone((cx, 0.12, 0.016), (cx, 0.20, 0.016), 0.040, 0.044, 0.004, op=CUT)
    u.disp(GROOVE, (cx, 0.110, 0), (0.1, 0.03, 0.12), -0.0024, 0.0024)
    u.ell((tx, 0.045, -0.136), (0.06, 0.05, 0.040)).paint(accent, gloss, soft=0.0008)
    u.box((cx, 0.144, 0), (0.1, 0.0065, 0.1), 0).paint(accent, gloss, soft=0.0008)


def nova():
    f = Figure('nova')
    J = joints(shoulder=1.05, hip=1.04, torso=1.0)
    white, grey, orange, dark = 0xf2f3f4, 0xc3c9d0, 0xff6a3d, 0x3a4149
    N = J['neck'][1]
    A, E, W = J['arm'], J['fore'], J['hand']
    T, K, F_ = leg_axis(J)
    hy = J['hips'][1]
    c = np.array([0, J['head'][1] + 0.170, 0.0])
    h = f.part('helm', white, 0.66, 0.5, skin='head', mirror=True, importance=1.4)
    h.ell(c, (0.184, 0.182, 0.184))
    h.ell(c + np.array([0, -0.004, -0.112]), (0.150, 0.118, 0.110), 0.012, op=CUT)
    h.box(c + np.array([0, 0.17, 0]), (0.026, 0.06, 0.3), 0).paint(orange, 0.6, soft=0.0008)
    h.disp(GROOVE, c + np.array([0.026, 0.1, 0]), (0.02, 0.2, 0.3), -0.0018, 0.0020, euler(0, 0, 90))
    h.torus(c + np.array([0, -0.150, 0.004]), 0.112, 0.112, 0.018, 0.018, k=0.01)
    for x in (0.040, 0.050):
        h.box(c + np.array([x, 0.17, 0.05]), (0.0016, 0.10, 0.25), 0).paint(grey, 0.6, soft=0.0006)
    h.box(c + np.array([0, -0.045, 0.17]), (0.062, 0.030, 0.05), 0.012).paint(grey, 0.6, 0.8, soft=0.0008)
    h.box(c + np.array([0, -0.045, 0.17]), (0.050, 0.0065, 0.05), 0.004).paint(orange, 0.6, 0.5, 0.35, soft=0.0008)
    h.disp(GROOVE, c + np.array([0, -0.012, 0.16]), (0.066, 0.012, 0.05), -0.0030, 0.0024)
    h.disp(GROOVE, c + np.array([0, -0.078, 0.16]), (0.066, 0.012, 0.05), -0.0030, 0.0024)
    v = f.part('visier', 0xf0a828, 0.95, 1.0, skin='head', mirror=True, importance=1.4)
    v.ell(c + np.array([0, -0.004, -0.030]), (0.146, 0.122, 0.146))
    v.plane(c + np.array([0, 0, -0.02]), (0, 0, 1), 0.004, op=CLIP)
    # Lichtreflex-Rahmen
    r = f.part('visierrahmen', grey, 0.6, 0.9, skin='head', mirror=True)
    r.torus(c + np.array([0, -0.004, -0.110]), 0.1335, 0.1075, 0.0085, rot=euler(90, 0, 0))
    l = f.part('helmlampen', dark, 0.5, 0.8, skin='head', mirror=True)
    R = euler(0, 0, 90)
    l.cyl(c + np.array([0.186, 0.030, -0.010]), 0.030, 0.012, 0.006, rot=R)
    l.box(c + np.array([0.186, 0.052, -0.040]), (0.016, 0.014, 0.030), 0.007)
    l.cyl(c + np.array([0.186, 0.052, -0.072]), 0.0125, 0.008, 0, rot=euler(90, 0, 0)).paint(0xfff2cc, 0.8, 0.5, 1.0, soft=0.0008)
    n = f.part('halsring', grey, 0.65, 1.0, skin='chest')
    n.cyl((0, N + 0.012, 0.010), 0.108, 0.018, 0.006, sz=0.96)
    n.disp(GROOVE, (0, N + 0.012, 0), (0.2, 0.02, 0.2), -0.003, 0.003)
    # Anzug
    p = f.part('oberteil', white, 0.30, 0.5, skin='body', mirror=True)
    torso_shape(p, J, 0.014)
    p.ell((0, 0.852, 0.004), (0.156, 0.075, 0.126), 0.05)
    end = sleeves(p, J, (0.070, 0.060, 0.054), 0.057, 1.5)
    for q, d, w in ((A + (E - A) * 0.36, E - A, 0.09), (E, E - A, 0.085), (E + (W - E) * 0.45, W - E, 0.08)):
        p.disp(RIBS, q, (w, 0.045, w), 0.0040, 0.020, frame_y(d))
    p.disp(FOLDS, (0.05, 0.90, 0.0), (0.17, 0.10, 0.16), 0.006, 0.040, euler(0, 0, 10), extra=(0.022, 2.2))
    p.disp(NOISE, (0, 1.0, 0), (0.6, 0.5, 0.3), 0.0014, 0.07)
    p.box(A + (E - A) * 0.72, (0.078, 0.0105, 0.1), 0, rot=frame_y(E - A)).paint(orange, 0.32, soft=0.0008)
    p.box((0, 0.838, 0), (0.3, 0.017, 0.3), 0).paint(grey, 0.4, soft=0.0008)
    # Bedienfeld vorn
    b = f.part('bedienfeld', grey, 0.5, 0.5, skin='chest')
    q = p.hit((0, N - 0.135, -0.4), (0, 0, 1))
    b.box(q + np.array([0, 0, -0.012]), (0.062, 0.043, 0.020), 0.010)
    b.box(q + np.array([-0.018, 0.012, -0.034]), (0.034, 0.018, 0.01), 0.003).paint(0x1c2a33, 0.85, soft=0.0008)
    b.box(q + np.array([-0.022, 0.014, -0.034]), (0.024, 0.0022, 0.01), 0).paint(0x55e0b0, 0.85, 0.5, 0.7, soft=0.0008)
    b.box(q + np.array([-0.026, 0.006, -0.034]), (0.018, 0.0022, 0.01), 0).paint(0x55e0b0, 0.85, 0.5, 0.7, soft=0.0008)
    for i, k in enumerate((orange, 0x34c759, 0x3aa0ff)):
        b.cyl(q + np.array([-0.040 + i * 0.026, -0.022, -0.033]), 0.0085, 0.005, 0.002, rot=euler(90, 0, 0))
        b.cyl(q + np.array([-0.040 + i * 0.026, -0.022, -0.033]), 0.0098, 0.009, 0, rot=euler(90, 0, 0)).paint(k, 0.7, soft=0.0006)
    b.cyl(q + np.array([0.042, 0.010, -0.034]), 0.0125, 0.006, 0.003, rot=euler(90, 0, 0))
    # Abzeichen am Ärmel und auf der Brust
    trousers(f, J, white, grey, cuff=False, wide=1.16, hem=0.128, folds=1.5, gloss=0.30, pockets=False)
    t = f['hose']
    t.disp(RIBS, K, (0.1, 0.055, 0.1), 0.0042, 0.022, frame_y(K - T))
    t.box(T + (K - T) * 0.42, (0.12, 0.0105, 0.12), 0, rot=frame_y(K - T)).paint(orange, 0.32, soft=0.0008)
    g = f.part('handschuhringe', grey, 0.65, 1.0, skin='arms', mirror=True)
    g.cyl(W + (E - W) * 0.13, 0.0425, 0.014, 0.005, rot=frame_y(E - W))
    hand(f, J, 0xd9dee4, glove=True, gloss=0.35, s=1.26)
    boots(f, J, 0xe6e9ec, 0x4a525b, orange, gloss=0.45)
    # Lebenserhaltung auf dem Rücken: zwei Flaschen, Gehäuse, Schläuche
    y = N - 0.165
    m = f.part('tornister', white, 0.42, 0.5, skin='pack', mirror=True)
    m.box((0, y, 0.182), (0.118, 0.150, 0.056), 0.030)
    m.disp(GROOVE, (0, y + 0.060, 0.18), (0.2, 0.05, 0.1), -0.003, 0.003)
    m.box((0, y + 0.105, 0.24), (0.070, 0.0125, 0.03), 0.004).paint(orange, 0.5, soft=0.0008)
    m.star((0, y + 0.022, 0.24), 5, 0.034, 0.0155, 0.03).paint(orange, 0.5, soft=0.0008)
    m.box((0, y - 0.085, 0.24), (0.062, 0.030, 0.03), 0.006).paint(grey, 0.5, 0.8, soft=0.0008)
    for i in range(3):
        m.disp(GROOVE, (0, y - 0.070 - i * 0.015, 0.24), (0.065, 0.012, 0.03), -0.004, 0.003)
    o = f.part('flaschen', orange, 0.6, 0.5, skin='pack', mirror=True)
    o.cyl((0.128, y - 0.010, 0.176), 0.034, 0.098, 0.030)
    o.cyl((0.128, y + 0.010, 0.176), 0.04, 0.010, 0).paint(white, 0.6, soft=0.0008)
    k = f.part('ventile', grey, 0.65, 1.0, skin='pack', mirror=True, importance=0.7)
    k.cyl((0.128, y + 0.102, 0.176), 0.014, 0.016, 0.004)
    k.cyl((0.128, y + 0.120, 0.176), 0.020, 0.006, 0.003)
    s = f.part('schlaeuche', dark, 0.4, 0.5, skin='strap', mirror=True, importance=0.7)
    s.bez((0.112, y + 0.120, 0.170), (0.150, y + 0.250, 0.110), (0.112, N - 0.020, -0.020), 0.0110, 0.0110, 0.0110, 0.0)
    s.bez((0.112, N - 0.020, -0.020), (0.090, N - 0.070, -0.130), (0.056, N - 0.125, -0.128), 0.0110, 0.0105, 0.0100, 0.0)
    s.disp(RIBS, (0.11, N, 0.05), (0.08, 0.2, 0.2), 0.0016, 0.012, euler(50, 0, 0))
    a = f.part('funkmast', grey, 0.6, 1.0, skin='hair', importance=0.7)
    P = mast_points(J)
    a.chain([P[0], P[1], P[2]], [0.0055, 0.0045, 0.0040])
    b = f.part('mastlicht', orange, 0.7, 0.5, 0.9, skin='hair')
    b.ell(P[2] + np.array([0, 0.012, 0]), 0.0145)
    return f, J


def mast_points(J):
    y = J['neck'][1] - 0.165
    return [np.array([-0.078, y + 0.140, 0.190]), np.array([-0.082, y + 0.235, 0.198]), np.array([-0.088, y + 0.330, 0.212])]


ALL = {'juna': juna, 'ben': ben, 'lia': lia, 'kenji': kenji, 'zoe': zoe, 'flinn': flinn, 'robo': robo, 'nova': nova}


def hood_dangle(J):
    """Kapuze (t1) und Kordeln (t2) schwingen nach"""
    N = J['neck'][1]
    return {'points': [np.array([0, N - 0.02, 0.07]), np.array([0, N - 0.03, -0.088]), np.array([0, N - 0.14, -0.105])], 'tip': np.array([0, N - 0.09, 0.16]), 'parent': ['chest', 'chest', 't2'], 'stiff': [260, 90, 90], 'damp': [16, 7, 7], 'gain': [0.35, 0.9, 0.0]}


def still(J):
    N = J['neck'][1]
    p = [np.array([0, N - 0.1, 0.0])] * 3
    return {'points': p, 'tip': p[0] + np.array([0, -0.1, 0]), 'parent': ['chest', 'chest', 'chest'], 'stiff': [0, 0, 0], 'damp': [0, 0, 0], 'gain': [0, 0, 0]}


def raincoat_dangle(J):
    d = hood_dangle(J)
    d['stiff'] = [260, 0, 0]
    return d


def ponytail_dangle(J):
    P = tail_points(J)
    return {'points': P[:3], 'tip': P[3], 'parent': ['head', 't1', 't2'], 'stiff': [150, 85, 55], 'damp': [9, 6.5, 5], 'gain': [0.9, 1.3, 1.6], 'width': 0.055}


def curl_dangle(J):
    P = curl_points(J)
    return {'points': P, 'tip': P[2] + np.array([0, 0.03, 0.05]), 'parent': ['head', 't1', 't2'], 'stiff': [340, 0, 0], 'damp': [15, 0, 0], 'gain': [0.25, 0, 0], 'width': 0.10, 'hold': 0.85}


def tail_dangle(J):
    P = fox_tail_points(J)
    return {'points': P[:3], 'tip': P[3], 'parent': ['hips', 't1', 't2'], 'stiff': [120, 80, 60], 'damp': [9, 7, 6], 'gain': [0.15, 0.35, 0.5], 'width': 0.10}


def antenna_dangle(J):
    P = antenna_points(J)
    return {'points': P, 'tip': P[2] + np.array([0, 0.06, 0.01]), 'parent': ['head', 't1', 't2'], 'stiff': [620, 420, 0], 'damp': [9, 7, 0], 'gain': [0.2, 0.3, 0], 'width': 0.03}


def mast_dangle(J):
    P = mast_points(J)
    return {'points': P, 'tip': P[2] + np.array([0, 0.06, 0.01]), 'parent': ['pack', 't1', 't2'], 'stiff': [620, 420, 0], 'damp': [9, 7, 0], 'gain': [0.2, 0.3, 0], 'width': 0.03, 'base': 'pack'}


DANGLE = {'*': hood_dangle, 'ben': still, 'lia': ponytail_dangle, 'kenji': raincoat_dangle, 'zoe': curl_dangle, 'flinn': tail_dangle, 'robo': antenna_dangle, 'nova': mast_dangle}
