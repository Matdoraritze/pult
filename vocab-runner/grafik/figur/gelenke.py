"""Skelett und Gelenkgewichte. Reihenfolge der Knochen = Reihenfolge im Spiel (src/game/view/figur/skelett.ts)."""
import numpy as np

from koerper import ARM_DIR, FORE_DIR, norm

SIDE = ['clav', 'armH', 'arm', 'foreH', 'fore', 'hand', 'legH', 'leg', 'shinH', 'shin', 'foot', 'toe']
BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', *[b + 'L' for b in SIDE], *[b + 'R' for b in SIDE], 'pack', 't1', 't2', 't3']
B = {n: i for i, n in enumerate(BONES)}


def positions(J, dangle):
    """Gelenkpunkte je Knochen in der Grundhaltung"""
    src = {'clav': 'clav', 'armH': 'arm', 'arm': 'arm', 'foreH': 'fore', 'fore': 'fore', 'hand': 'hand', 'legH': 'thigh', 'leg': 'thigh', 'shinH': 'shin', 'shin': 'shin', 'foot': 'foot', 'toe': 'toe'}
    P = np.zeros((len(BONES), 3))
    for n in ('hips', 'spine', 'chest', 'neck', 'head'):
        P[B[n]] = J[n]
    for b, j in src.items():
        P[B[b + 'R']] = J[j]
        P[B[b + 'L']] = J[j] * [-1, 1, 1]
    P[B['pack']] = [0, J['neck'][1] - 0.10, 0.11]
    for i in range(3):
        P[B[f't{i + 1}']] = dangle['points'][i]
    return P


ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def seg(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1)


def bend(W, u, w, a, h, b, m):
    """Übergang a → halbes Gelenk → b entlang u, Breite ±w; m = bisheriges Gewicht"""
    lo, hi = ss(-w, 0, u), ss(0, w, u)
    W[:, a] += m * (1 - lo)
    W[:, h] += m * (lo - hi)
    W[:, b] += m * hi


def torso(W, p, J, m, x):
    y = p[:, 1]
    k = (J['neck'][1] - J['hips'][1]) / 0.415
    Y = lambda v: J['hips'][1] + (v - 0.81) * k
    a = ss(Y(0.83), Y(0.93), y)
    b = ss(Y(0.95), Y(1.08), y)
    n = ss(Y(1.235), Y(1.29), y) * ss(0.085, 0.05, np.abs(x))
    c = ss(0.035, 0.13, np.abs(x)) * ss(Y(1.07), Y(1.17), y) * 0.75
    W[:, B['hips']] += m * (1 - a)
    W[:, B['spine']] += m * a * (1 - b)
    ch = m * a * b * (1 - n)
    s = np.where(x > 0, B['clavR'], B['clavL'])
    np.add.at(W, (np.arange(len(p)), s), ch * c)
    W[:, B['chest']] += ch * (1 - c)
    W[:, B['neck']] += m * a * b * n


def arms(W, p, J, full=False):
    """Rumpf und Arme zusammen (Pullover, Jacke, Haut)"""
    x = p[:, 0]
    q = p * [1, 1, 1]
    q[:, 0] = np.abs(x)
    A, E, H, G = J['arm'], J['fore'], J['hand'], J['grip']
    da = np.minimum(np.minimum(seg(q, A, E), seg(q, E, H)), seg(q, H, G)) - 0.052
    N = J['neck'][1]
    body = np.minimum.reduce([
        seg(q, np.array([0, N - 0.053, 0.016]), A - np.array([0.045, 0.004, 0])) - 0.054,
        np.linalg.norm((q - [0, N - 0.145, 0.010]) / [0.151, 0.135, 0.106], axis=1) * 0.12 - 0.12,
        np.linalg.norm((q - [0, N - 0.270, 0.004]) / [0.142, 0.150, 0.110], axis=1) * 0.12 - 0.12,
    ])
    a = np.ones(len(p)) if full else ss(-0.032, 0.040, body - da)
    torso(W, p, J, np.clip(1 - 2 * a, 0, 1), x)
    for s, sel in (('R', x > 0), ('L', x <= 0)):
        m = sel.astype(float)
        W[:, B['armH' + s]] += m * (1 - np.abs(2 * a - 1))
        out = m * np.clip(2 * a - 1, 0, 1)
        ue = (q - E) @ norm(ARM_DIR + FORE_DIR)
        uh = (q - H) @ FORE_DIR
        h = ss(-0.022, 0.018, uh)
        w = 0.046
        lo, hi = ss(-w, 0, ue), ss(0, w, ue)
        W[:, B['arm' + s]] += out * (1 - lo)
        W[:, B['foreH' + s]] += out * (lo - hi)
        W[:, B['fore' + s]] += out * hi * (1 - h)
        W[:, B['hand' + s]] += out * hi * h


def legs(W, p, J):
    x, y = p[:, 0], p[:, 1]
    q = p * [1, 1, 1]
    q[:, 0] = np.abs(x)
    T, K, F = J['thigh'], J['shin'], J['foot']
    yb = T[1] - 0.105 + q[:, 0] * 0.62 + 0.10 * np.clip(q[:, 2], -0.1, 0.1)
    u = yb - y
    r = ss(-0.014, 0.014, x)
    w = 0.075
    lo, hi = ss(-w, 0, u), ss(0, w, u)
    k = (q - K) @ norm((K - T) / np.linalg.norm(K - T) + (F - K) / np.linalg.norm(F - K))
    kw = 0.062
    kl, kh = ss(-kw, 0, k), ss(0, kw, k)
    f = ss(F[1] + 0.030, F[1] - 0.010, y)
    W[:, B['hips']] += 1 - lo
    for s, m in (('R', r), ('L', 1 - r)):
        W[:, B['legH' + s]] += m * (lo - hi)
        W[:, B['leg' + s]] += m * hi * (1 - kl)
        W[:, B['shinH' + s]] += m * hi * (kl - kh)
        W[:, B['shin' + s]] += m * hi * kh * (1 - f)
        W[:, B['foot' + s]] += m * hi * kh * f


def rigid(W, p, bone):
    W[:, B[bone]] += 1


def chain(W, p, D, base):
    """Strähne, Schweif, Kapuze: Gewicht wandert von base über t1, t2 nach t3"""
    P = np.array(D['points'])
    axis = [P[1] - P[0], P[2] - P[1], P[2] - P[1]]
    w = D.get('width', 0.05)
    u0 = (p - P[0]) @ norm(axis[0])
    u1 = (p - P[1]) @ norm(axis[1])
    u2 = (p - P[2]) @ norm(axis[2])
    a, b, c = ss(-w * 0.3, w, u0) * D.get('hold', 1.0), ss(-w * 0.5, w * 0.7, u1), ss(-w * 0.5, w * 0.7, u2)
    W[:, base] += 1 - a
    W[:, B['t1']] += a * (1 - b)
    W[:, B['t2']] += a * b * (1 - c)
    W[:, B['t3']] += a * b * c


def weights(kind, p, J, D):
    W = np.zeros((len(p), len(BONES)))
    x = p[:, 0]
    R = x > 0
    if kind == 'body':
        arms(W, p, J)
    elif kind == 'arms':
        arms(W, p, J, True)
    elif kind == 'hand':
        q = p * [1, 1, 1]
        q[:, 0] = np.abs(x)
        h = ss(-0.030, 0.006, (q - J['hand']) @ FORE_DIR)
        for s, m in (('R', R), ('L', ~R)):
            W[:, B['hand' + s]] += m * h
            W[:, B['fore' + s]] += m * (1 - h)
    elif kind == 'legs':
        legs(W, p, J)
    elif kind == 'foot':
        t = ss(J['toe'][2] + 0.022, J['toe'][2] - 0.022, p[:, 2])
        for s, m in (('R', R), ('L', ~R)):
            W[:, B['toe' + s]] += m * t
            W[:, B['foot' + s]] += m * (1 - t)
    elif kind == 'head':
        h = ss(J['head'][1] - 0.022, J['head'][1] + 0.022, p[:, 1])
        n = ss(J['neck'][1] - 0.030, J['neck'][1] + 0.020, p[:, 1])
        W[:, B['head']] += h
        W[:, B['neck']] += (1 - h) * n
        W[:, B['chest']] += (1 - h) * (1 - n)
    elif kind == 'hood':
        torso(W, p, J, np.ones(len(p)), x * 0.4)
        k = ss(0.065, 0.150, p[:, 2]) * 0.8 + ss(-0.080, -0.105, p[:, 2]) * ss(J['neck'][1] - 0.035, J['neck'][1] - 0.13, p[:, 1])
        k = np.clip(k, 0, 1)
        W *= (1 - k)[:, None]
        W[:, B['t1']] += k * (p[:, 2] > 0)
        W[:, B['t2']] += k * (p[:, 2] <= 0)
    elif kind == 'strap':
        arms(W, p * [0.82, 1, 1], J)
        k = ss(0.045, 0.095, p[:, 2])
        W *= (1 - k)[:, None]
        W[:, B['pack']] += k
    elif kind == 'pack':
        rigid(W, p, 'pack')
    elif kind == 'chest':
        rigid(W, p, 'chest')
    elif kind == 'hair':
        chain(W, p, D, B[D.get('base', 'head')])
    elif kind == 'tail':
        chain(W, p, D, B['hips'])
    elif kind.startswith('rigid:'):
        rigid(W, p, kind[6:])
    elif kind.startswith('pair:'):
        for s, m in (('R', R), ('L', ~R)):
            W[:, B[kind[5:] + s]] += m
    else:
        raise ValueError(kind)
    W /= W.sum(1, keepdims=True)
    return W


def quantize(W):
    """vier stärkste Knochen, Summe 255"""
    j = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, j, 1)
    w = w / w.sum(1, keepdims=True)
    q = np.floor(w * 255 + 0.5).astype(int)
    q[:, 0] += 255 - q.sum(1)
    j[q == 0] = 0
    return j.astype(np.uint8), q.astype(np.uint8)
