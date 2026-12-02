"""mix.py vo.wav music.wav sfx.wav out.wav  -> mastered stereo mix, -14 LUFS, TP <= -1 dBTP"""
import sys, numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal
from scipy.ndimage import maximum_filter1d
SR = 48000; N = None
def load(f):
    x, sr = sf.read(f, always_2d=True); assert sr == SR, (f, sr)
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    return x
vo, mu, fx = load(sys.argv[1]), load(sys.argv[2]), load(sys.argv[3])
N = max(len(vo), len(mu), len(fx))
padto = lambda x: np.pad(x, ((0, N - len(x)), (0, 0)))
vo, mu, fx = padto(vo), padto(mu), padto(fx)
meter = pyln.Meter(SR)
def lufs(x): return meter.integrated_loudness(x)
def gain_to(x, target): return x * 10 ** ((target - lufs(x)) / 20)
vo = gain_to(vo, -16.0)
mu = gain_to(mu, -25.5)
fx = gain_to(fx, -26.0)
# sidechain duck music under VO
env = np.sqrt(signal.sosfilt(signal.butter(2, 8, 'low', fs=SR, output='sos'), (vo ** 2).mean(1)).clip(0))
env = env / (np.percentile(env[env > 1e-4], 90) + 1e-9)
# asymmetric smoothing: fast attack, slow release
g = np.empty(N); a_att, a_rel = np.exp(-1 / (.015 * SR)), np.exp(-1 / (.35 * SR)); s = 0.0
e = np.clip(env, 0, 1)
for i in range(N):
    c = a_att if e[i] > s else a_rel
    s = c * s + (1 - c) * e[i]; g[i] = s
duck = 1 - .42 * g     # up to ~ -4.7 dB
mu = mu * duck[:, None]
mix = vo + mu + fx
# gentle glue: high-pass + slight bus compression
mix = signal.sosfilt(signal.butter(2, 25, 'high', fs=SR, output='sos'), mix, axis=0)
def limiter(x, ceil_db=-1.3, look=.005, rel=.08):
    ceil = 10 ** (ceil_db / 20); L = int(look * SR)
    pk = maximum_filter1d(np.abs(x).max(1), size=2 * L + 1)
    tg = np.minimum(1, ceil / (pk + 1e-12))
    out = np.empty_like(tg); ar = np.exp(-1 / (rel * SR)); s = 1.0
    for i in range(len(tg)):
        s = tg[i] if tg[i] < s else ar * s + (1 - ar) * tg[i]; out[i] = s
    d = np.zeros_like(x); d[L:] = x[:-L]  # delay signal to align with lookahead
    return d * out[:, None]
for it in range(3):
    cur = lufs(mix); mix = mix * 10 ** ((-14.0 - cur) / 20)
    mix = limiter(mix)
# remove lookahead offset (3 passes * L)
L = int(.005 * SR) * 3
mix = np.concatenate([mix[L:], np.zeros((L, 2))])
tp = 20 * np.log10(np.abs(signal.resample_poly(mix, 4, 1, axis=0)).max())
print(f'LUFS {lufs(mix):.2f}  truepeak {tp:.2f} dBTP  vo {lufs(vo):.1f} mu {lufs(mu):.1f} fx {lufs(fx):.1f}')
sf.write(sys.argv[4], mix.astype(np.float32), SR, subtype='FLOAT')

