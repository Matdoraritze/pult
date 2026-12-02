"""Music + sound design for the classroom spot, synced to vo/out/timing.json.
usage: audio_spot.py timing.json out_dir"""
import json, sys, os
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__))
from lib_dsp import *
import lib_dsp

T = json.load(open(sys.argv[1])); OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
DUR = T['END'] + 0.3; NN = int(DUR * SR); lib_dsp.set_len(NN)
def buf(): return np.zeros((NN, 2))

# shot boundaries (same rules as scenes.js)
bell = T['bell_audio']; endIn = T.get('endIn', bell + 3.0); F0 = T['L2'] - 0.45
C_ = T['J1_w1e'] + 0.1; D_ = T['J1_e'] + 0.3; E_ = T['L1b_e'] + 0.62
Jins0, Jins1 = T['L3_e'] + 0.1, T['L4'] - 0.02
F3_ = T['L4'] - 0.02; F4_ = T['L5'] - 0.1; F5_ = T['L6'] - 0.1
G_ = T['L6_e'] + 0.55; H_ = T['L7_e'] + 0.45; I_ = T['B1_e'] + 1.0; J_ = T['J2'] - 0.3
drop = T['L1b_dhc'] - 0.02

# ---------------------------------------------------------------- extra instruments
def bell_tone(f, dur=3.2, bright=1.0):
    n = int(dur * SR); t = tt(n); x = np.zeros(n)
    for k, (r, a, d) in enumerate(((1, 1, 1.0), (2.0, .55, .7), (2.76, .35, .45), (5.40, .18, .25), (8.93, .08, .12))):
        x += a * bright ** k * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (dur * .35 * d))
    return x * np.minimum(1, t / .003) * .5
def tick(f=2600, dur=.035):
    n = int(dur * SR); t = tt(n); return (np.sin(2 * np.pi * f * t) * .5 + bp(noise(n), 2000, 8000) * .6) * np.exp(-t / .006)
def pop(f=900, dur=.12):
    n = int(dur * SR); t = tt(n); fr = f * (1 + 1.2 * np.exp(-t / .012))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t / .03)
def blip(f, dur=.16):
    n = int(dur * SR); t = tt(n); return (sine(f, n) * .7 + sine(f * 2.01, n) * .2) * np.exp(-t / .045) * np.minimum(1, t / .002)
def tape_stop(x, dur=.45):
    """slow a stereo snippet down to a halt (record stop)."""
    n = len(x); rate = np.linspace(1, 0.05, int(dur * SR)) ; pos = np.cumsum(rate); pos = pos[pos < n - 1]
    i0 = pos.astype(int); fr = pos - i0
    y = x[i0] * (1 - fr)[:, None] + x[i0 + 1] * fr[:, None]
    return y * np.linspace(1, 0, len(y))[:, None] ** .5
def room_tone(n):
    x = lp(noise(n), 900) * .25 + bp(noise(n), 200, 2500) * .04
    # far murmur: band-limited noise with slow syllabic modulation
    m = bp(noise(n), 250, 1800) * (0.4 + 0.6 * np.abs(lp(noise(n), 4)) * 6)
    return x * .4 + m * .05

# ---------------------------------------------------------------- MUSIC
BPM = 120.0; BEAT = 60 / BPM; S16 = BEAT / 4
music_t = buf(); drums = buf(); bass = buf(); keys = buf(); pads = buf(); fx = buf()
# --- tension (0 .. "Kein Problem"): clock ticks, heartbeat, dark pad
ten_end = T['L1a'] - 0.05
n_t = int((ten_end + 0.6) * SR)
p_t = pad([mtof(m) for m in (38, 50, 53, 57, 64)], n_t, cutoff=800, detune=.18, voices=5, att=.4, rel=.4)
tension = buf(); place(tension, p_t, 0, .5)
for k in range(int(ten_end / (BEAT / 2)) + 1):
    t0 = 0.05 + k * BEAT / 2
    if t0 >= ten_end: break
    place(tension, tick(3000 if k % 2 else 2200, .03), t0, .22, pan=.25 if k % 2 else -.25)   # clock tick-tock
    if k % 2 == 0: place(tension, lp(kick(f0=110, f1=40, tau=.2, click=.1), 800), t0, .5)      # heartbeat
    if k % 2 == 0: place(tension, lp(kick(f0=100, f1=38, tau=.15, click=.05), 700), t0 + .16, .3)
n_r = int((ten_end - C_) * SR)
if n_r > 0: place(tension, sweep_bp(noise(n_r), 300, 3000, q=2) * np.linspace(0, 1, n_r) ** 2, C_, .25)
ts_i = int(ten_end * SR)
stop = tape_stop(tension[ts_i - int(.35 * SR):ts_i + int(.6 * SR)].copy())
tension[ts_i - int(.35 * SR):] = 0
place(music_t, tension, 0, 1.0)
place(music_t, stop, ten_end - .35, .9)
# --- groove from the drop to the bell
prog_ = [(43, [55, 59, 62, 66, 69]), (42, [54, 57, 62, 66, 69]), (47, [54, 59, 62, 66, 69]), (45, [52, 57, 61, 64, 69])]
def grid(k): return drop + k * S16
groove_end = endIn - 0.02
nbars = int(np.ceil((groove_end - drop) / (BEAT * 4))) + 1
for b in range(nbars):
    t0 = drop + b * BEAT * 4
    if t0 >= groove_end: break
    root, tones = prog_[b % 4]
    L = min(BEAT * 4, groove_end - t0 + .02)
    place(pads, pad([mtof(m) for m in tones], int((L + .9) * SR), cutoff=2000 + 300 * (b % 2), detune=.1, voices=5, att=.08, rel=.9), t0, .3)
    for e in range(8):
        tb = t0 + e * BEAT / 2
        if tb >= groove_end or Jins0 - .05 <= tb < Jins1: continue
        place(bass, sub(mtof(root), int(.24 * SR), tau=.12 if e % 2 else .2), tb, .6 if e % 2 else .36)
    arp = [tones[i] + 12 for i in (0, 2, 4, 2, 1, 3, 4, 3)]
    for s in range(16):
        ta = t0 + s * S16
        if ta >= groove_end or Jins0 - .05 <= ta < Jins1: continue
        if H_ <= ta < I_ and s % 2: continue
        place(keys, pluck(mtof(arp[s % 8]), bright=2400 + 500 * (b % 2)), ta, .13 if s % 4 else .18, pan=-.35 if s % 2 else .35)
for k in range(0, int((groove_end - drop) / S16) + 1):
    t0 = grid(k)
    if t0 >= groove_end or Jins0 - .05 <= t0 < Jins1: continue
    in_build = I_ <= t0 < bell
    if k % 4 == 0: place(drums, kick(), t0, .85)
    if k % 4 == 2: place(drums, hat(open_=True), t0, .13, pan=.15)
    place(drums, hat(tau=.016), t0, .06 + .04 * (k % 2 == 1), pan=-.25 if k % 2 else .25)
    if k % 16 in (4, 12): place(drums, clap(), t0, .36)
    if in_build: place(drums, clap() * .5, t0, .05 + .25 * ((t0 - I_) / max(.1, bell - I_)) ** 2)  # snare roll build
# riser into the bell
n_b = int((bell - I_) * SR)
place(fx, sweep_bp(noise(n_b), 300, 9000, q=1.2) * np.linspace(0, 1, n_b) ** 2.4, I_, .5)
place(fx, lp(saw(np.geomspace(110, 880, n_b), n_b), 3000) * np.linspace(0, 1, n_b) ** 3, I_, .08)
# drop hit
place(fx, impact(2.4, 40, .35), drop, .7)
place(fx, sparkle(4, 12, .8), drop + .05, .16)
# Jonas cut-away: comedic filter dip -> handled by a short "record scratch"
scr = sweep_bp(noise(int(.32 * SR)), 2500, 500, q=3) * np.sin(np.linspace(0, np.pi, int(.32 * SR)))
place(fx, scr, Jins0 - .02, .35)
# end: big chord + tail
fin = pad([mtof(m) for m in (50, 57, 62, 66, 69, 76)], int((DUR - endIn + .1) * SR), cutoff=2600, detune=.12, voices=5, att=.02, rel=2.0)
place(pads, fin, endIn, .6)
place(bass, sub(mtof(38), int(3.0 * SR), tau=1.1), endIn, .9)
place(drums, kick(f0=160, f1=40, tau=.6, click=.6), endIn, 1.0)
for i, m in enumerate((74, 78, 81, 86)):
    place(keys, pluck(mtof(m), n=int(1.6 * SR), bright=3000), endIn + .25 + i * .12, .2, pan=[-.4, .4, -.2, .2][i])
for i, m in enumerate((81, 86, 90, 93)):
    place(keys, pluck(mtof(m), n=int(2.0 * SR), bright=2200), T['L8_w3'] + i * .07, .14, pan=[-.3, .3, -.15, .15][i])
keys_w = reverb(delay_pp(keys, BEAT * .75, fb=.3, mix=.26), IR_L, .3)
pads_w = reverb(pads, IR_L, .38); drums_w = reverb(drums, IR_S, .12); fx_w = reverb(fx, IR_L, .3)
music = music_t + drums_w * .9 + lp(bass, 400) + keys_w + pads_w * .8 + fx_w * .8
music = hp(music, 28)
fo = np.ones(NN); i0 = int((DUR - 1.4) * SR); fo[i0:] = np.linspace(1, 0, NN - i0) ** 1.5
music *= fo[:, None]

# ---------------------------------------------------------------- SFX
sfx = buf()
def wh(t, d=.36, f0=400, f1=5000, p=1, g=.28): place(sfx, whoosh(d, f0, f1, -.8 * p, .8 * p, 1.6), t - d * .6, g)
# room tone in classroom shots
amb = np.stack([room_tone(NN), room_tone(NN)], 1)
mask = np.ones(NN)
for a, b in ((E_, Jins0), (Jins1, G_)): mask[int(a * SR):int(b * SR)] = .35
mask = np.convolve(mask, np.ones(int(.2 * SR)) / int(.2 * SR), 'same')
sfx += amb * mask[:, None] * .5
# shot A flash + "LINUS!"
place(sfx, impact(1.0, 60, .5), 0.0, .3)
wh(C_, .3, 300, 6000, 1, .45)                 # whip pan to Jonas
place(sfx, impact(1.2, 55, .5), T['J1_zwei'] - .03, .35)  # big countdown slam
place(sfx, paper_rustle(.5), C_ + .2, .08)
wh(D_, .3, 600, 3500, -1, .25)
# kinetic domain card
place(sfx, pop(1100), T['L1b_dhc'] - .02, .3)
place(sfx, scratch(.5, 3, 2500, 8000), T['L1b_dhc'] + .05, .12)
# iPad up + URL typing + tap
wh(E_, .5, 300, 3000, 1, .22)
url_a, url_b = E_ + .12, E_ + .75
for k in range(20): place(sfx, key_click(300 + k), url_a + k / 20 * (url_b - url_a), .2, pan=rs.uniform(-.2, .2))
place(sfx, tap(1500, .06), E_ + .74, .3)
place(sfx, chime(), E_ + 1.0, .12)
# feature beats: chip pops
F1_, F2_ = F0, T['L3'] - .25
for tb in (F1_, F2_, F3_, F4_, F5_): place(sfx, pop(1300, .1), tb + .05, .22); wh(tb, .3, 800, 6000, 1, .14)
# F1: pencil drawing the "a" three times (frames 0..31 over 0.25 .. D*0.72)
D1 = F2_ - F1_; a0, a1 = F1_ + .25, F1_ + D1 * .72; seg = (a1 - a0) / 3
for i in range(3):
    s0 = a0 + i * seg
    place(sfx, tap(2600, .04), s0, .2, pan=.2)
    place(sfx, scratch(seg * .7, 10 + i, 2500, 8000), s0 + .02, .22, pan=.2)
    place(sfx, tap(1700, .05), s0 + seg * .85, .18)   # "Speichern"
place(sfx, pop(700, .14), F1_ + D1 * .62, .25)  # charset card
# F2: typing the answers, then the handwriting lands on the sheet
D2 = (T['L3_e'] + .1) - F2_
ta0, ta1 = F2_ + D2 * .16, F2_ + D2 * .58
for k in range(int((ta1 - ta0) / .055)): place(sfx, key_click(500 + k), ta0 + k * .055 + rs.uniform(-.01, .01), .16, pan=rs.uniform(-.25, .25))
wh(F2_ + D2 * .5, .5, 300, 3000, -1, .16)
for i in range(4):
    s0 = F2_ + D2 * (.66 + i * .065)
    place(sfx, scratch(.22, 30 + i, 2200, 7500), s0, .16, pan=.15)
# Jonas cut-away
place(sfx, pop(500, .2), Jins0 + .05, .2)
# F3: style switches
D3 = F4_ - F3_
for k in range(7): place(sfx, tick(2200 + 140 * k, .03), F3_ + .1 + k * (D3 - .35) / 7, .22, pan=-.3 + k * .1)
place(sfx, pop(900), F3_ + .3, .18); place(sfx, pop(1000), F3_ + .45, .18)
# F4: three cards
for k, key in enumerate(('L5_mind', 'L5_zeit', 'L5_tab')): place(sfx, pop(800 + 150 * k, .14), T[key] - .1, .26); wh(T[key] - .05, .25, 1000, 7000, 1 - 2 * (k % 2), .12)
# F5: taps on PDF + GoodNotes
place(sfx, tap(1500, .07), T['L6_pdf'], .36)
place(sfx, tap(1600, .07), T['L6_gn'], .36)
place(sfx, chime(), T['L6_gn'] + .15, .2)
for i in range(5): place(sfx, tap(3200 + i * 180, .03), T['L6_gn'] + .35 + i * .08, .06, pan=-.4 + i * .2)
# G / H
wh(G_, .45, 300, 4000, -1, .25)
place(sfx, paper_rustle(.4), T['M1_e'] - .1, .1)   # Linus turns the iPad
wh(H_, .35, 500, 5000, 1, .22)
place(sfx, paper_rustle(.6), T['B1_e'] - .1, .14); place(sfx, pop(1200), T['B1_e'] + .35, .2)
# I: screens light up one after another (cascade of blips)
nst = 20; Di = (J_ - I_)
for i in range(nst):
    ton = I_ + .15 + (i / nst) * (Di - .6)
    place(sfx, blip(mtof(74 + [0, 2, 4, 7, 9, 12][i % 6] + 12 * (i // 12)), .14), ton + .05, .10, pan=rs.uniform(-.6, .6))
wh(I_, .5, 300, 4000, 1, .22)
wh(J_, .3, 600, 4500, -1, .2)
# K: school gong (Schulgong) + end card
for i, (m, d) in enumerate(((78, 0), (74, .55), (76, 1.1), (69, 1.65))):
    place(sfx, bell_tone(mtof(m), 3.0, .9), bell + d, .32, pan=[-.2, .2, -.1, .1][i])
place(sfx, impact(1.6, 45, .5), bell, .45)
place(sfx, impact(2.6, 40, .35), endIn, .7)
place(sfx, sparkle(9, 14, 1.0), endIn + .05, .2)
place(sfx, scratch(.7, 77, 2500, 8000), endIn + .45, .18)          # squiggle drawn
for i in range(3): place(sfx, pop(1000 + 200 * i, .1), endIn + .7 + i * .12, .18)
place(sfx, scratch(.6, 78, 2000, 7000), endIn + 1.05, .14)          # underline
sfx = reverb(sfx, IR_S, .14)

sf.write(os.path.join(OUT, 'music.wav'), music.astype(np.float32), SR, subtype='FLOAT')
sf.write(os.path.join(OUT, 'sfx.wav'), sfx.astype(np.float32), SR, subtype='FLOAT')
print('music peak', round(float(np.abs(music).max()), 2), 'sfx peak', round(float(np.abs(sfx).max()), 2), 'dur', round(DUR, 2))
