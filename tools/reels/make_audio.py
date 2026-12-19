# Original music + sound effects for the draft reel, made in code. 120 BPM, A minor. Cuts match make_reel.py.
import numpy as np, wave
SR = 48000; END = 15.5; BPM = 120; BEAT = 60/BPM
T_HOOK, T_P = 2.2, 3.0
T_FLAW = T_HOOK + 3*T_P; T_CTA = T_FLAW + 2.2
CUTS = [T_HOOK + i*T_P for i in range(3)] + [T_FLAW, T_CTA]
N = int((END + 1.5) * SR)
mix = np.zeros(N, np.float32)
rng = np.random.default_rng(7)

def add(sig, t, gain=1.0):
    i = int(t*SR); j = min(N, i+len(sig))
    if i < N: mix[i:j] += gain*sig[:j-i]

def env(n, a=0.002, d=0.2):
    t = np.arange(n)/SR; return np.minimum(t/a, 1) * np.exp(-t/d)

def onepole(x, cut):
    """Low-pass with a cutoff (Hz) that can change sample by sample."""
    y = np.zeros_like(x); s = 0.0
    a = 1 - np.exp(-2*np.pi*np.asarray(cut)/SR) * np.ones_like(x)
    for k in range(len(x)):
        s += a[k]*(x[k]-s); y[k] = s
    return y

def kick():
    n = int(0.35*SR); t = np.arange(n)/SR
    f = 45 + 95*np.exp(-t/0.035); ph = 2*np.pi*np.cumsum(f)/SR
    return (np.sin(ph) * env(n, 0.001, 0.12)).astype(np.float32)
def hat():
    n = int(0.06*SR); x = rng.standard_normal(n).astype(np.float32)
    x = x - onepole(x, 6000); return x * env(n, 0.0005, 0.015)
def note(freq, dur, kind="bass"):
    n = int(dur*SR); t = np.arange(n)/SR
    if kind == "bass":
        s = np.sin(2*np.pi*freq*t) + 0.35*np.sin(4*np.pi*freq*t); e = env(n, 0.005, dur*0.6)
    else:  # soft pad: detuned saws, low-passed
        s = sum(((t*freq*m) % 1)*2-1 for m in (0.997, 1.0, 1.004)) / 3
        s = onepole(s.astype(np.float32), 1400); e = np.minimum(t/0.25, 1) * np.minimum((dur - t)/0.4, 1).clip(0)
    return (s*e).astype(np.float32)
def whoosh(dur=0.45):
    n = int(dur*SR); x = rng.standard_normal(n).astype(np.float32)
    cut = np.linspace(300, 7000, n); y = onepole(x, cut)
    e = np.sin(np.linspace(0, np.pi, n))**2; return y*e
def hit():
    n = int(0.4*SR); t = np.arange(n)/SR
    body = np.sin(2*np.pi*(60 + 60*np.exp(-t/0.02))*t) * env(n, 0.001, 0.15)
    click = rng.standard_normal(n) * env(n, 0.0005, 0.008)
    return (body + 0.4*click).astype(np.float32)
def snap():
    n = int(0.12*SR); x = rng.standard_normal(n).astype(np.float32)
    return (x - onepole(x, 2500)) * env(n, 0.0005, 0.03)

# chords A minor, F, C, G: 2 s per bar
roots = [55.0, 43.65, 65.41, 49.0]
pads = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]]
bars = int(END/2) + 1
for b in range(bars):
    t0 = b*2.0
    for c in pads[b % 4]: add(note(c, 2.05, "pad"), t0, 0.05)
    for k in range(4):
        tb = t0 + k*BEAT
        if tb >= END: break
        if not (T_FLAW - 0.1 < tb < T_FLAW + 0.9):   # drop the kick under the flaw line
            add(kick(), tb, 0.55)
        add(hat(), tb + BEAT/2, 0.12)
        add(note(roots[b % 4], BEAT*0.9), tb, 0.22)
# last chord rings under the end
for c in [220, 261.63, 329.63, 440]: add(note(c, 2.0, "pad"), END - 0.6, 0.06)

for c in CUTS: add(whoosh(), c - 0.3, 0.35)
for i in range(3): add(hit(), T_HOOK + i*T_P + 1.0, 0.6)      # price lands
add(hit(), T_HOOK + 0.3, 0.45)                                # "under ₹1,100?"
add(snap(), T_FLAW + 0.15, 0.5)                               # red ring
add(hit(), T_CTA, 0.7)                                        # logo

mix = mix[:int((END + 0.8)*SR)]
mix /= max(1e-6, np.abs(mix).max()) / 0.8
fade = int(0.6*SR); mix[-fade:] *= np.linspace(1, 0, fade)
pcm = (np.clip(mix, -1, 1) * 32767).astype(np.int16)
with wave.open("music.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("audio", len(pcm)/SR, "s")
