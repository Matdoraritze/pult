import json, math, random, sys
from fontpreview import load, strokes as parse
PRINT = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZäöüÄÖÜß0123456789.,;:!?-()"\'/+=%&*<>[]{}@#_|~'
CURS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZäöüÄÖÜß'

def resample(pts, step):
    out=[pts[0]]; acc=0
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
        d=math.hypot(x1-x0,y1-y0)
        if d==0: continue
        t=step-acc
        while t<=d:
            out.append((x0+(x1-x0)*t/d, y0+(y1-y0)*t/d)); t+=step
        acc=d-(t-step)
    if out[-1]!=pts[-1]: out.append(pts[-1])
    return out

class Metric:
    def __init__(s, base, xh, cap, txh, kx, ds):
        s.base, s.xh, s.cap, s.txh, s.kx, s.ds = base, xh, cap, txh, kx, ds
    def map(s, x, y):
        Y = y - s.base
        x = x - s.ds * Y
        if Y <= s.xh: yy = Y * s.txh / s.xh
        else: yy = s.txh + (Y - s.xh) * (1 - s.txh) / (s.cap - s.xh)
        return x * s.kx, -yy

def variant(glyph_strokes, rng, M):
    pts_all=[[M.map(x,y) for x,y in s] for s in glyph_strokes]
    xs=[p[0] for s in pts_all for p in s]; cxm=(min(xs)+max(xs))/2
    sx = 1 + rng.gauss(0, 0.035); sy = 1 + rng.gauss(0, 0.035)
    rot = math.radians(rng.gauss(0, 1.6)); sh = rng.gauss(0.02, 0.025)
    ox = rng.gauss(0, 0.01); oy = rng.gauss(0, 0.008)
    ph = [rng.uniform(0, 6.28) for _ in range(4)]
    amp = 0.008
    out=[]
    for pts in pts_all:
        if len(pts)==1: pts=pts*2
        pts=resample(pts, 0.022)
        L=len(pts); st=[]
        for i,(x,y) in enumerate(pts):
            cx=(x-cxm)*sx; cy=(y+0.25)*sy
            rx=cx*math.cos(rot)-cy*math.sin(rot); ry=cx*math.sin(rot)+cy*math.cos(rot)
            rx-= sh*ry
            x2=rx+cxm+ox + amp*math.sin(7*y+ph[0])+amp*0.6*math.sin(13*x+ph[1])
            y2=ry-0.25+oy + amp*math.sin(6*x+ph[2])+amp*0.6*math.sin(11*y+ph[3])
            t=i/max(1,L-1)
            p=0.5+0.18*math.sin(math.pi*t)-0.12*(1-math.sin(math.pi*t))**4+rng.gauss(0,0.02)
            st += [round(x2,4), round(y2,4), round(max(0.15,min(1,p)),3)]
        out.append(st)
    return {'s': out}

def build(fontfile, chars, seed, M, override=None):
    g = load(fontfile); rng = random.Random(seed); res = {}
    og = load(override[0]) if override else {}
    for ch in chars:
        src = og if override and ch in override[1] else g
        if ch not in src: print('missing', repr(ch), fontfile); continue
        d, adv = src[ch]
        ss = [s for s in parse(d) if len(s)>=1]
        if not ss: print('empty', repr(ch)); continue
        MM = Metric(M.base, M.xh, M.cap, M.txh, M.kx, 0.0) if (override and ch in override[1]) else M
        res[ch] = [variant(ss, rng, MM) for _ in range(3)]
    return res

if __name__ == '__main__':
    out = sys.argv[1]
    txh = 0.6
    Mp = Metric(20, 445, 632, txh, txh/445*1.1, 0.15)
    Mc = Metric(5, 340, 700, 0.49, 0.49/340*1.0, 0.33)
    font = {'version': 1,
            'glyphs': build('fonts/EMSReadabilityItalic.svg', PRINT, 7, Mp, ('fonts/EMSReadability.svg', 'f')),
            'cursive': {'glyphs': build('fonts/EMSAllure.svg', CURS, 11, Mc)}}
    rng=random.Random(3)
    font['glyphs']['¨'] = [{'s': [[0.17+rng.gauss(0,.01),-0.74,0.5,0.18,-0.72,0.5],[0.36+rng.gauss(0,.01),-0.74,0.5,0.37,-0.72,0.5]]} for _ in range(3)]
    json.dump(font, open(out,'w'))
    print('print glyphs', len(font['glyphs']), 'cursive', len(font['cursive']['glyphs']))
