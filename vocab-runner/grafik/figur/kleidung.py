"""Oberteile, Rucksäcke und Zubehör."""
from koerper import *


def torso_shape(p, J, g=0.0, k0=0.0):
    """Rumpf (g = Zugabe nach außen) – auch für Taschen, Bänder und Westen, die dem Körper folgen"""
    y = lambda v: J['hips'][1] + (v - 0.81) * (J['neck'][1] - J['hips'][1]) / 0.415
    p.ell((0, y(1.080), 0.010), (0.151 + g, 0.135 + g, 0.106 + g), k0)
    p.ell((0, y(0.955), 0.004), (0.139 + g, 0.125 + g, 0.103 + g), 0.05)
    p.cone((0.0, y(1.172), 0.016), J['arm'] + np.array([-0.004, -0.004, 0]), 0.060 + g, 0.058 + g, 0.05)
    return y


def sleeves(p, J, r=(0.060, 0.050, 0.044), puff=0.046, folds=1.0, length=1.0, k0=0.035):
    A, E, W = J['arm'], J['fore'], J['hand']
    end = E + (W - E) * (0.72 * length)
    p.cone(A, E, r[0], r[1], k0)
    p.cone(E, end, r[1], r[2], 0.020)
    if puff:
        p.ell(E + (W - E) * 0.70 * length, puff, 0.02)
    a = 0.0055 * folds
    R = frame_y(E - A)
    p.disp(FOLDS, E + np.array([-0.012, 0.006, 0.0]), (0.075, 0.075, 0.075), a, 0.034, R, extra=(0.018, 1.7))
    p.disp(FOLDS, E + (W - E) * 0.72, (0.075, 0.075, 0.075), a * 0.9, 0.030, frame_y(W - E), extra=(0.016, 3.3))
    p.disp(FOLDS, A + np.array([-0.02, -0.055, 0]), (0.07, 0.06, 0.09), a * 0.8, 0.036, euler(0, 0, 40), extra=(0.02, 0.6))
    return end


def cuffs(fig, J, color, r=0.0355, h=0.023, name='buendchen', ring=24, gloss=0.16):
    W, E = J['hand'], J['fore']
    c = fig.part(name, color, gloss, skin='arms', mirror=True)
    m = W + (E - W) * 0.09
    R = frame_y(E - W)
    c.cyl(m, r, h, 0.008, rot=R)
    if ring:
        c.disp(RING, m, (0.06, 0.05, 0.06), 0.0016, ring, R)
    return c


def hem(fig, J, color, y=0.792, h=0.025, r=(0.1580, 0.1275), ring=58, name='saum', gloss=0.16):
    c = fig.part(name, color, gloss, skin='body')
    c.cyl((0, y, 0.011), r[0], h, 0.010, sz=r[1] / r[0])
    if ring:
        c.disp(RING, (0, y, 0.011), (0.2, 0.06, 0.2), 0.0017, ring)
    return c


def hoodie(fig, J, color, dark, cord=0xffffff, pocket=True, hood=True, gloss=0.16, name='oberteil', long=0.0):
    p = fig.part(name, color, gloss, skin='body', mirror=True)
    y = torso_shape(p, J)
    # Bauch bauscht sich über dem Bund
    p.ell((0, 0.852 - long, 0.004), (0.157, 0.052 + long * 0.6, 0.122), 0.045)
    sleeves(p, J)
    p.plane((0, 0.806 - long, 0), (0, -1, 0), 0.016, op=CLIP)
    p.disp(FOLDS, (0.05, 0.850 - long, 0.0), (0.15, 0.065, 0.15), 0.0050, 0.040, euler(0, 0, 10), extra=(0.022, 2.2))
    p.disp(FOLDS, (0.10, 0.99, -0.03), (0.09, 0.10, 0.12), 0.0040, 0.052, euler(0, 0, -34), extra=(0.024, 0.9))
    p.disp(NOISE, (0, 1.0, 0), (0.6, 0.5, 0.3), 0.0012, 0.08)
    # Ärmelnaht
    d = J['arm'] - np.array([0.0, 0.1, 0])
    p.disp(GROOVE, J['arm'] + np.array([-0.012, 0, 0]), (0.09, 0.05, 0.10), -0.0018, 0.0022, frame_y([0.86, 0.5, 0]))
    cuffs(fig, J, dark)
    hem(fig, J, dark, 0.788 - long)
    if pocket:
        t = fig.part('tasche', color, gloss, skin='body', mirror=True)
        torso_shape(t, J, 0.0075)
        t.ell((0, 0.852, 0.004), (0.1645, 0.0595, 0.1295), 0.045)
        t.box((0, 0.893, -0.12), (0.094, 0.058, 0.07), 0.012, 0.004, taper=(-0.16, 0), op=CLIP)
        t.disp(GROOVE, (0.080, 0.905, -0.10), (0.04, 0.05, 0.05), -0.004, 0.003, euler(0, 0, 80))
        t.disp(STITCH, (0, 0.946, -0.10), (0.10, 0.02, 0.05), 0.0010, 0.0014, extra=(0.009, 0, 0), bump=True)
    if hood:
        h = fig.part('kapuze', color, gloss, skin='hood', mirror=True)
        N = J['neck']
        h.torus((0, N[1] + 0.003, 0.024), 0.076, 0.074, 0.031, 0.030, rot=euler(-16, 0, 0))
        h.ell((0, N[1] - 0.020, 0.108), (0.112, 0.066, 0.052), 0.030, euler(24, 0, 0))
        h.ell((0, N[1] - 0.062, 0.128), (0.074, 0.050, 0.034), 0.035, euler(12, 0, 0))
        # Kapuzenöffnung liegt als Mulde oben
        h.ell((0, N[1] + 0.046, 0.070), (0.072, 0.050, 0.052), 0.016, euler(-8, 0, 0), op=CUT)
        h.cone((0, N[1] - 0.06, 0.02), (0, N[1] + 0.1, 0.0), 0.052, 0.056, 0.010, op=CUT)
        h.disp(FOLDS, (0.05, N[1] - 0.03, 0.12), (0.11, 0.08, 0.07), 0.005, 0.040, euler(20, 0, 28), extra=(0.02, 1.1))
        h.disp(GROOVE, (0, N[1] - 0.03, 0.14), (0.03, 0.12, 0.08), -0.0022, 0.0024, euler(0, 0, 90))
        h.ell((0, N[1] + 0.040, 0.060), (0.068, 0.046, 0.056)).paint(dark, soft=0.002)
        c = fig.part('kordeln', cord, 0.25, skin='hood', mirror=True, importance=0.5)
        c.bez((0.030, N[1] - 0.030, -0.086), (0.040, N[1] - 0.075, -0.122), (0.034, N[1] - 0.142, -0.106), 0.0042, 0.0042, 0.0042, 0.0)
        c.rod((0.034, N[1] - 0.140, -0.107), (0.0335, N[1] - 0.160, -0.107), 0.0055, 0.002).paint(0xc9ced4, 0.7, 1.0)
        c.rows[-1][1] = UNION
        c.box((0.034, N[1] - 0.152, -0.107), (0.01, 0.013, 0.01), 0).paint(0xd9dde2, 0.7, 1.0, soft=0.0005)
    return p


def backpack(fig, J, color, dark, trim, strap=None, light=0xf2f2f2, bottle=0x5fb7c9, charm=0xffc21a):
    N = J['neck'][1]
    y = N - 0.245
    b = fig.part('rucksack', color, 0.26, skin='pack', mirror=True)
    b.box((0, y, 0.176), (0.122, 0.158, 0.060), 0.052, taper=(-0.10, -0.12))
    b.ell((0, y - 0.035, 0.205), (0.110, 0.115, 0.052), 0.03)
    b.disp(GROOVE, (0, y + 0.075, 0.180), (0.17, 0.12, 0.07), -0.0030, 0.0034, euler(84, 0, 0))
    b.box((0, y + 0.10, 0.1795), (0.2, 0.0028, 0.11), 0, rot=euler(84, 0, 0)).paint(trim, 0.45, soft=0.0006)
    b.disp(FOLDS, (0.07, y - 0.09, 0.18), (0.09, 0.08, 0.08), 0.004, 0.040, euler(0, 0, 24), extra=(0.02, 2.1))
    b.disp(NOISE, (0, y, 0.18), (0.2, 0.2, 0.12), 0.0010, 0.06)
    # verstärkter Boden, Reflexstreifen
    b.box((0, y - 0.150, 0.18), (0.2, 0.034, 0.12), 0.0).paint(dark, 0.3, soft=0.0008)
    b.box((0, y + 0.020, 0.25), (0.082, 0.0062, 0.03), 0.004).paint(light, 0.55, soft=0.0006)
    # Vortasche mit Klappe
    f = fig.part('vortasche', dark, 0.28, skin='pack', mirror=True)
    f.box((0, y - 0.066, 0.243), (0.084, 0.060, 0.024), 0.020, taper=(-0.05, -0.1))
    f.disp(GROOVE, (0, y - 0.026, 0.262), (0.10, 0.03, 0.04), -0.0030, 0.0030)
    f.box((0, y - 0.026, 0.262), (0.072, 0.0024, 0.03), 0).paint(trim, 0.45, soft=0.0006)
    f.star((0, y - 0.078, 0.266), 5, 0.023, 0.0105, 0.012).paint(light, 0.5, soft=0.0007)
    # Reißverschluss-Anhänger, Griff, Schnallen
    z = fig.part('beschlag', trim, 0.4, skin='pack', importance=0.5)
    z.box((0.050, y - 0.040, 0.268), (0.0050, 0.013, 0.003), 0.0025, rot=euler(0, 0, 12))
    z.box((-0.088, y + 0.092, 0.200), (0.0050, 0.014, 0.003), 0.0025, rot=euler(0, -50, -10))
    g = fig.part('griff', dark, 0.25, skin='pack', mirror=True, importance=0.5)
    g.bez((0.030, y + 0.146, 0.150), (0.022, y + 0.190, 0.152), (0, y + 0.186, 0.152), 0.0075, 0.0080, 0.0090, 0.004, 2.0, (0, 0.2, 1))
    # Seitennetz mit Trinkflasche
    if bottle is not None:
        w = fig.part('flasche', bottle, 0.62, skin='pack', importance=0.8)
        w.cyl((0.138, y - 0.055, 0.172), 0.0260, 0.066, 0.010)
        w.cyl((0.138, y + 0.020, 0.172), 0.0165, 0.016, 0.004, 0.012)
        w.cyl((0.138, y + 0.036, 0.172), 0.0195, 0.0105, 0.004).paint(0xf2f2f2, 0.5)
        w.rows[-1][1] = UNION
        w.cyl((0.138, y + 0.036, 0.172), 0.024, 0.0125, 0.0).paint(0x2b3540, 0.5, soft=0.0005)
        w.cyl((0.138, y - 0.015, 0.172), 0.030, 0.007, 0.0).paint(light, 0.6, soft=0.0005)
        m = fig.part('netz', dark, 0.2, skin='pack', mirror=True)
        m.cyl((0.136, y - 0.088, 0.172), 0.0305, 0.036, 0.008, taper=-0.03)
        m.disp(WEAVE, (0.136, y - 0.088, 0.172), (0.06, 0.05, 0.06), 0.0010, 0.011)
        m.torus((0.136, y - 0.054, 0.172), 0.0300, 0.0300, 0.0038, 0.005).paint(trim, 0.3)
        m.rows[-1][1] = UNION
        m.cyl((0.136, y - 0.054, 0.172), 0.04, 0.0056, 0).paint(trim, 0.3, soft=0.0005)
    # Gurte über die Schultern
    s = fig.part('gurte', strap or dark, 0.22, skin='strap', mirror=True)
    A = J['arm'][1]
    top = fig['oberteil']
    # Punkte auf Schulter und Brust, dem Körper folgend
    q0 = np.array([0.064, A - 0.030, 0.108])
    q1 = top.hit((0.080, A + 0.3, 0.020), (0, -1, 0), 0.004)
    q2 = top.hit((0.090, A - 0.010, -0.4), (0, 0, 1), 0.004)
    q3 = top.hit((0.098, A - 0.100, -0.4), (0, 0, 1), 0.004)
    q4 = top.hit((0.114, A - 0.190, -0.4), (0, 0, 1), 0.004)
    mid = lambda a, m, b: 2 * m - (a + b) / 2
    s.bez(q0, mid(q0, q1, q2) + np.array([0, 0.012, 0]), q2, 0.0195, 0.0205, 0.0195, 0.006, 2.7, (0.15, 0.95, -0.2))
    s.bez(q2, mid(q2, q3, q4), q4, 0.0195, 0.0190, 0.0150, 0.010, 2.7, (0.25, 0.10, -1))
    s.bez(q4, (0.156, A - 0.262, -0.062), (0.150, A - 0.290, 0.085), 0.0105, 0.0100, 0.0100, 0.006, 2.4, (1, 0, -0.3))
    b0 = q3 + np.array([0.0, 0, -0.002])
    s.box(b0, (0.0225, 0.0055, 0.0085), 0.003, 0.0, euler(8, -14, 0)).paint(trim, 0.5)
    s.rows[-1][1] = UNION
    s.box(b0, (0.0240, 0.0066, 0.0110), 0, rot=euler(8, -14, 0)).paint(trim, 0.5, soft=0.0005)
    s.disp(STITCH, (q2 + q3) / 2, (0.03, 0.09, 0.06), 0.0009, 0.0012, euler(0, 0, 84), extra=(0.008, 0, 0), bump=True)
    if charm is not None:
        c = fig.part('anhaenger', charm, 0.6, 1.0, skin='pack', importance=0.5)
        c.bez((-0.060, y - 0.030, 0.264), (-0.070, y - 0.045, 0.274), (-0.068, y - 0.066, 0.272), 0.0022, 0.0022, 0.0022, 0.0)
        c.star((-0.068, y - 0.086, 0.274), 5, 0.0185, 0.0088, 0.003, 0.0022)
    return b
