# Original background track for the GeoZiptag POV video, made in code (no samples, no licence).
# 100 BPM, C - G - Am - F, light pluck + pad + soft beat. Tap and shutter sounds on the presses.
import numpy as np, wave, sys
SR = 44100; DUR = float(sys.argv[4]) if len(sys.argv) > 4 else 51.8; N = int(SR * DUR)
BPM = 100; BEAT = 60 / BPM; BAR = BEAT * 4
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)

def midi(m): return 440 * 2 ** ((m - 69) / 12)
def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR); j = min(N, i + len(sig))
    if i >= N or j <= i: return
    s = sig[:j - i] * gain; a = (pan + 1) * np.pi / 4
    L[i:j] += s * np.cos(a); R[i:j] += s * np.sin(a)
def env(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)
def lowpass(x, cut):
    a = np.exp(-2 * np.pi * cut / SR); y = np.empty_like(x); acc = 0.0
    for k in range(len(x)): acc = (1 - a) * x[k] + a * acc; y[k] = acc
    return y

# chords: (root midi for bass, chord tones for pad/pluck)
CH = [(36, [60, 64, 67, 72]), (43, [59, 62, 67, 71]), (45, [57, 60, 64, 69]), (41, [57, 60, 65, 69])]
EVENING = (-9, -9); OUTRO = DUR - 3.6; GROOVE = 2.4

def pluck(f, dur=.9):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2*np.pi*f*t) + .35*np.sin(4*np.pi*f*t) + .12*np.sin(6*np.pi*f*t)
    return s * env(n, .004, .28)
def pad(notes, dur):
    n = int(dur * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for m in notes:
        for det in (-.12, .12): s += np.sin(2*np.pi*midi(m + det/1)*t) + .25*np.sin(4*np.pi*midi(m)*t)
    a = np.minimum(1, t / .6) * np.minimum(1, (dur - t) / .6)
    return s * a / len(notes)
def bass(f, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    return (np.sin(2*np.pi*f*t) + .3*np.sin(4*np.pi*f*t)) * env(n, .008, .35)
def kick():
    n = int(.35 * SR); t = np.arange(n) / SR
    ph = 2*np.pi*np.cumsum(45 + 90*np.exp(-t/.04)) / SR
    return np.sin(ph) * np.exp(-t/.12)
_hat = lowpass(rng.standard_normal(int(.06*SR)), 9000)
def hat(): x = rng.standard_normal(int(.05*SR)); x = x - lowpass(x, 6000); return x * env(len(x), .001, .015)
def clap():
    x = rng.standard_normal(int(.2*SR)); x = lowpass(x, 3500) - lowpass(x, 900); return x * env(len(x), .002, .06)

# arrangement
t = 0.0; bar = 0
while t < DUR:
    root, tones = CH[bar % 4]
    in_evening = EVENING[0] - .2 <= t < EVENING[1]
    groove = GROOVE <= t < OUTRO and not in_evening
    fade_in = min(1, t / 2.4 + .35)
    add(pad(tones, BAR + .6), t, .10 * fade_in)
    if t >= GROOVE - .01 and t < OUTRO + BAR:
        pattern = [0, 2, 1, 3, 2, 1, 3, 2]
        for k, p in enumerate(pattern):
            add(pluck(midi(tones[p] + 12)), t + k * BEAT / 2, .09 if not in_evening else .05, pan=(-.35 if k % 2 else .35))
    if groove:
        add(bass(midi(root), BEAT * 1.6), t, .30); add(bass(midi(root), BEAT * .9), t + BEAT * 2.5, .22)
        add(bass(midi(root + 7 if bar % 2 else root), BEAT * 1.2), t + BEAT * 2, .22)
        for b in range(4):
            add(kick(), t + b * BEAT, .42 if b in (0, 2) else .22)
            add(hat(), t + b * BEAT + BEAT / 2, .10, pan=.3)
            if b in (1, 3): add(clap(), t + b * BEAT, .16, pan=-.1)
    t += BAR; bar += 1
# final chord over the end card
add(pad(CH[0][1] + [48], 4.0), OUTRO + .2, .12)
add(pluck(midi(72), 2.5), OUTRO + .2, .12); add(pluck(midi(79), 2.5), OUTRO + .35, .09)

mus = np.stack([L, R])
# master fades
tt = np.arange(N) / SR
mus *= np.minimum(1, tt / 1.0) * np.minimum(1, (DUR - tt) / 2.5)

# sound effects on the presses (finger lands at these times)
presses = [float(x) for x in sys.argv[1].split(',')]
shutters = [float(x) for x in sys.argv[2].split(',')]
fx = np.zeros((2, N))
def put(sig, at, g):
    i = int(at * SR); j = min(N, i + len(sig)); fx[:, i:j] += sig[:j - i] * g
for p in presses:
    n = int(.03 * SR); tk = np.arange(n) / SR
    put(np.sin(2*np.pi*1700*tk) * np.exp(-tk/.006) + .3*rng.standard_normal(n)*np.exp(-tk/.003), p + .05, .22)
for s in shutters:
    for k, at in enumerate((s + .22, s + .30)):
        x = rng.standard_normal(int(.05*SR)); x = x - lowpass(x, 2500); put(x * env(len(x), .001, .012), at, .35 if k == 0 else .25)

out = mus + fx
out = np.tanh(out * 1.3) / np.tanh(1.3)
out *= .89 / np.max(np.abs(out))
pcm = (out.T * 32767).astype(np.int16)
with wave.open(sys.argv[3], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', sys.argv[3], round(DUR, 1), 's')
