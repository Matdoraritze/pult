"""Die acht Spielfiguren."""
from kleidung import *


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


ALL = {'juna': juna}


def hood_dangle(J):
    """Kapuze (t1) und Kordeln (t2) schwingen nach"""
    N = J['neck'][1]
    return {'points': [np.array([0, N - 0.02, 0.07]), np.array([0, N - 0.03, -0.088]), np.array([0, N - 0.14, -0.105])], 'tip': np.array([0, N - 0.09, 0.16]), 'parent': ['chest', 'chest', 't2'], 'stiff': [260, 90, 90], 'damp': [16, 7, 7], 'gain': [0.35, 0.9, 0.0]}


DANGLE = {'*': hood_dangle}
