"""DSP helpers + instruments + SFX generators, taken from the earlier deinehandschrift spot (audio.py)."""
import numpy as np
from scipy import signal
SR = 48000
N = 0
rs = np.random.default_rng(7)
def set_len(n):
    global N; N = n
# ---------------- dsp helpers ----------------
def tt(n): return np.arange(n) / SR
def env_ad(n, a, d, curve=4.0):
    t = tt(n); e = np.where(t < a, t / max(a, 1e-6), np.exp(-(t - a) / max(d, 1e-6) * curve / 4 * 4 / 1.0))
    return e
def exp_dec(n, tau): return np.exp(-tt(n) / tau)
def lp(x, fc, order=2): return signal.sosfilt(signal.butter(order, min(fc, SR * .45), 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, fc, order=2): return signal.sosfilt(signal.butter(order, fc, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, lo, hi, order=2): return signal.sosfilt(signal.butter(order, [lo, min(hi, SR * .45)], 'band', fs=SR, output='sos'), x, axis=0)
def sweep_bp(x, f0, f1, q=2.0, block=256, curve='exp'):
    """time-varying bandpass (block-wise biquad with state carry)."""
    y = np.zeros_like(x); n = len(x); zi = np.zeros((1, 2))
    for i in range(0, n, block):
        fr = i / max(n - 1, 1)
        f = f0 * (f1 / f0) ** fr if curve == 'exp' else f0 + (f1 - f0) * fr
        f = min(max(f, 30), SR * .45)
        b, a = signal.iirpeak(f, q, fs=SR)
        sos = np.hstack([b, a])[None, :]
        y[i:i + block], zi = signal.sosfilt(sos, x[i:i + block], zi=zi)
    return y
def sweep_lp(x, f0, f1, block=256):
    y = np.zeros_like(x); n = len(x); zi = np.zeros((1, 2))
    for i in range(0, n, block):
        fr = i / max(n - 1, 1); f = min(max(f0 * (f1 / f0) ** fr, 30), SR * .45)
        sos = signal.butter(2, f, 'low', fs=SR, output='sos')
        y[i:i + block], zi = signal.sosfilt(sos, x[i:i + block], zi=zi)
    return y
def polyblep(ph, dt):
    out = np.zeros_like(ph)
    m = ph < dt; x = ph[m] / dt[m] if np.ndim(dt) else ph[m] / dt; out[m] = 2 * x - x * x - 1
    m2 = ph > 1 - dt; x = (ph[m2] - 1) / (dt[m2] if np.ndim(dt) else dt); out[m2] = x * x + 2 * x + 1
    return out
def saw(f, n, phase0=0.0):
    f = np.broadcast_to(np.asarray(f, float), (n,))
    dt = f / SR; ph = (phase0 + np.cumsum(dt)) % 1.0
    return 2 * ph - 1 - polyblep(ph, dt)
def sine(f, n, phase0=0.0):
    f = np.broadcast_to(np.asarray(f, float), (n,)); ph = phase0 + np.cumsum(f / SR)
    return np.sin(2 * np.pi * ph)
def noise(n): return rs.standard_normal(n)
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def place(buf, x, t0, gain=1.0, pan=0.0):
    """add mono or stereo x into stereo buf at time t0 (s)."""
    N = len(buf); i = int(round(t0 * SR))
    if x.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        x = np.stack([x * l * 1.414, x * r * 1.414], 1)
    if i < 0: x = x[-i:]; i = 0
    j = min(N, i + len(x))
    if j > i: buf[i:j] += x[:j - i] * gain
def make_ir(rt60=2.2, pre=.02, lo=6000, hi=180, seed=3):
    r = np.random.default_rng(seed); n = int(SR * rt60 * 1.2)
    e = np.exp(-6.9 * tt(n) / rt60)
    irl = r.standard_normal(n) * e; irr = r.standard_normal(n) * e
    ir = np.stack([irl, irr], 1); ir = lp(hp(ir, hi), lo)
    ir = np.vstack([np.zeros((int(pre * SR), 2)), ir]); ir /= np.sqrt((ir ** 2).sum() / 2)
    return ir
IR_L = make_ir(2.6, .025, 7000, 200); IR_S = make_ir(1.1, .012, 9000, 250, seed=5)
def reverb(x, ir, wet=.3):
    if x.ndim == 1: x = np.stack([x, x], 1)
    y = np.stack([signal.fftconvolve(x[:, 0], ir[:, 0])[:len(x)], signal.fftconvolve(x[:, 1], ir[:, 1])[:len(x)]], 1)
    return x * (1 - wet) + y * wet
def delay_pp(x, dt_s, fb=.35, mix=.3, n_rep=5):
    if x.ndim == 1: x = np.stack([x, x], 1)
    y = x.copy(); d = int(dt_s * SR)
    for k in range(1, n_rep + 1):
        sh = np.zeros_like(x); sh[d * k:] = x[:len(x) - d * k] * (fb ** k)
        if k % 2: sh = sh[:, ::-1]
        y += sh * mix / fb
    return y
def norm(x, peak=1.0): m = np.max(np.abs(x)) + 1e-9; return x / m * peak

# ---------------- instruments ----------------
def kick(n=int(.5 * SR), f0=150, f1=44, tau=.28, click=.5):
    t = tt(n); f = f1 + (f0 - f1) * np.exp(-t / .035)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / tau)
    cl = hp(noise(n) * np.exp(-t / .004), 2500) * click
    return np.tanh((body + cl) * 1.4)
def hat(n=int(.12 * SR), tau=.025, open_=False):
    t = tt(n); x = hp(noise(n), 7500, 4) * np.exp(-t / (.12 if open_ else tau))
    return x
def clap(n=int(.4 * SR)):
    t = tt(n); e = np.zeros(n)
    for k, o in enumerate([0, .008, .017, .026]): e += (t >= o) * np.exp(-np.clip(t - o, 0, None) / (.008 if k < 3 else .09))
    return bp(noise(n), 900, 4200) * e
def pluck(f, n=int(.45 * SR), bright=3500):
    t = tt(n); x = saw(f, n) * .6 + saw(f * 1.005, n, .3) * .4
    fc = 400 + bright * np.exp(-t / .07)
    y = np.zeros(n); zi = np.zeros((1, 2)); blk = 128
    for i in range(0, n, blk):
        sos = signal.butter(2, fc[i], 'low', fs=SR, output='sos'); y[i:i + blk], zi = signal.sosfilt(sos, x[i:i + blk], zi=zi)
    return y * np.exp(-t / .16) * np.minimum(1, t / .002)
def pad(freqs, n, cutoff=1600, detune=.12, voices=5, att=.6, rel=.8):
    out = np.zeros((n, 2))
    for fi, f in enumerate(freqs):
        for v in range(voices):
            d = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune
            ff = f * 2 ** (d / 12)
            x = saw(ff, n, phase0=rs.random())
            pan = (v / (voices - 1)) * 2 - 1
            out[:, 0] += x * np.cos((pan * .8 + 1) * np.pi / 4); out[:, 1] += x * np.sin((pan * .8 + 1) * np.pi / 4)
    out = lp(out, cutoff, 2) / (len(freqs) * voices) * 2.5
    t = tt(n); e = np.minimum(1, t / att) * np.minimum(1, (n / SR - t) / rel)
    return out * e[:, None]
def sub(f, n, tau=.22):
    t = tt(n); x = sine(f, n) + .25 * sine(2 * f, n) * np.exp(-t / .05)
    return np.tanh(x * 1.3) * np.exp(-t / tau) * np.minimum(1, t / .004)


def whoosh(dur=.45, f0=300, f1=4000, pan0=-.6, pan1=.6, q=1.4):
    n = int(dur * SR); x = sweep_bp(noise(n), f0, f1, q=q)
    t = np.linspace(0, 1, n); e = np.sin(np.pi * t) ** 2.2
    x = x * e; pans = np.linspace(pan0, pan1, n)
    return np.stack([x * np.cos((pans + 1) * np.pi / 4), x * np.sin((pans + 1) * np.pi / 4)], 1) * 1.4
def impact(dur=2.0, f=48, bright=.4):
    n = int(dur * SR); t = tt(n)
    boom = np.sin(2 * np.pi * np.cumsum(f + 60 * np.exp(-t / .05)) / SR) * np.exp(-t / .55)
    crack = lp(noise(n), 5000) * np.exp(-t / .06) * bright
    return np.tanh((boom + crack) * 1.5)
def glitch(dur=.28, seed=1):
    r = np.random.default_rng(seed); n = int(dur * SR); t = tt(n)
    x = np.zeros(n); seg = int(.018 * SR)
    for i in range(0, n, seg):
        f = r.choice([90, 180, 440, 1250, 2400]); x[i:i + seg] = np.sign(np.sin(2 * np.pi * f * t[:len(x[i:i + seg])])) * r.uniform(.3, 1)
    x = x + noise(n) * .4
    x = np.round(x * 6) / 6  # crush
    return bp(x, 120, 7000) * np.exp(-t / .12) * .7
def tap(f=1800, dur=.06):
    n = int(dur * SR); t = tt(n)
    return (np.sin(2 * np.pi * f * t) * .6 + bp(noise(n), 1500, 6000) * .5) * np.exp(-t / .008)
def key_click(seed):
    r = np.random.default_rng(seed); n = int(.05 * SR); t = tt(n)
    x = bp(noise(n), 1600 + r.uniform(-200, 400), 5200) * np.exp(-t / .006) + np.sin(2 * np.pi * r.uniform(300, 420) * t) * np.exp(-t / .01) * .3
    return x * r.uniform(.7, 1)
def scratch(dur, seed=1, lo=2200, hi=7500):
    r = np.random.default_rng(seed); n = int(dur * SR); t = tt(n)
    x = bp(noise(n), lo, hi, 2)
    mod = .55 + .45 * np.abs(np.sin(2 * np.pi * (11 + r.uniform(-2, 2)) * t + r.uniform(0, 6)))
    e = np.minimum(1, t / .015) * np.minimum(1, (dur - t) / .03)
    return x * mod * e
def chime():
    n = int(1.4 * SR); t = tt(n); x = np.zeros(n)
    for f, d, a in ((1318.5, 0, 1), (1975.5, .09, .8)):
        tt_ = np.clip(t - d, 0, None); x += a * np.sin(2 * np.pi * f * tt_) * np.exp(-tt_ / .35) * (t >= d) * np.minimum(1, tt_ / .004)
    return x * .5
def sparkle(seed=2, n_=10, dur=.8):
    r = np.random.default_rng(seed); n = int((dur + .5) * SR); x = np.zeros(n)
    for i in range(n_):
        o = int(r.uniform(0, dur) * SR); m = int(.25 * SR); tt_ = tt(m)
        x[o:o + m] += np.sin(2 * np.pi * r.uniform(3500, 8000) * tt_) * np.exp(-tt_ / .05) * r.uniform(.2, .6)
    return x
def paper_rustle(dur=.5):
    n = int(dur * SR); t = tt(n); x = bp(noise(n), 1200, 9000) * (np.abs(lp(noise(n), 30)) * 3)
    return x * np.sin(np.pi * t / dur)

