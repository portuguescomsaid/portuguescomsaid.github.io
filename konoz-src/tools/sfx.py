"""يولّد مؤثرات كنوز الصوتية الأصلية (CC0) رياضيًا: نغمات ماريمبا وأجراس ناعمة، بلا أي عينات خارجية.
التشغيل: python3 tools/sfx.py  ← يكتب src/audio/sfx/*.mp3"""
import numpy as np, subprocess, os, wave
SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'audio', 'sfx')
def n2f(n): return 440 * 2 ** ((n - 69) / 12)  # MIDI → Hz
def env(t, a=0.005, d=0.5):
    e = np.exp(-t / d); att = np.clip(t / a, 0, 1); return e * att
def marimba(note, dur=0.6, vol=1.0, decay=0.35):
    t = np.arange(int(SR * dur)) / SR; f = n2f(note)
    s = np.sin(2*np.pi*f*t) + 0.25*np.sin(2*np.pi*f*4*t)*np.exp(-t/0.05) + 0.12*np.sin(2*np.pi*f*10*t)*np.exp(-t/0.02)
    return vol * s * env(t, 0.003, decay)
def bell(note, dur=1.2, vol=1.0, decay=0.6):
    t = np.arange(int(SR * dur)) / SR; f = n2f(note)
    s = sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t/(decay*k)) for r, a, k in [(1,1,1),(2.0,.35,.7),(3.01,.18,.5),(4.2,.08,.35),(5.43,.05,.25)])
    return vol * s * np.clip(t/0.004, 0, 1)
def pop(f0=420, f1=900, dur=0.09, vol=0.8):
    t = np.arange(int(SR * dur)) / SR; f = np.linspace(f0, f1, t.size); ph = 2*np.pi*np.cumsum(f)/SR
    return vol * np.sin(ph) * env(t, 0.002, dur/3)
def noise_whoosh(dur=0.45, vol=0.35):
    t = np.arange(int(SR*dur))/SR; n = np.random.default_rng(7).standard_normal(t.size)
    k = np.linspace(0.02, 0.4, t.size); y = np.zeros_like(n); acc = 0.0
    for i in range(n.size): acc += k[i]*(n[i]-acc); y[i] = acc  # مرشح تمرير منخفض متصاعد
    return vol * y * np.sin(np.pi*t/dur)**2
def mix(parts, total):
    out = np.zeros(int(SR*total))
    for start, sig in parts:
        i = int(SR*start); j = min(out.size, i+sig.size); out[i:j] += sig[:j-i]
    return out
def reverb(x, wet=0.18):
    y = x.copy()
    for d, g in [(0.029, .5), (0.037, .45), (0.041, .4), (0.053, .35)]:
        k = int(SR*d); z = np.zeros_like(x)
        for i in range(k, x.size): z[i] = x[i-k] + g*z[i-k]
        y += wet * z / 4
    return y
def soft(x, peak=0.55):
    # تنعيم: مرشح منخفض خفيف + تطبيع + تلاشٍ في النهاية لتجنب النقرات
    y = np.convolve(x, np.ones(3)/3, mode='same'); y = y / (np.max(np.abs(y)) + 1e-9) * peak
    fade = min(2000, y.size//4); y[-fade:] *= np.linspace(1, 0, fade); return y
C5, D5, E5, F5, G5, A5, B5, C6, D6, E6, G6, C7 = 72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 91, 96
S = {
  'open':    mix([(0, marimba(C5)), (.11, marimba(E5)), (.22, marimba(G5)), (.33, bell(C6, 1.1, .7)), (.45, bell(G6, .9, .25))], 1.6),
  'tap':     soft(pop(600, 520, .05, .7), .35),
  'select':  pop(380, 820, .08),
  'correct': mix([(0, bell(G5, .9, .8, .45)), (.12, bell(C6, 1.0, .9, .5))], 1.1),
  'wrong':   mix([(0, marimba(64, .5, .6, .25)), (.16, marimba(60, .6, .55, .3))], .8),
  'points':  mix([(0, bell(E6, .4, .5, .15)), (.07, bell(B5+12, .6, .55, .2))], .7),
  'star':    mix([(i*.06, bell(n, .7, .45, .25)) for i, n in enumerate([C6, E6, G6, C7])], 1.0),
  'win':     mix([(0, marimba(C5)), (.12, marimba(E5)), (.24, marimba(G5)), (.38, bell(C6, 1.4, .8)), (.38, bell(E6, 1.4, .4)), (.38, bell(G5, 1.4, .4))], 1.9),
  'badge':   mix([(0, bell(G5, 1.3, .7)), (0, bell(D6, 1.3, .35)), (.25, bell(G6, 1.0, .35, .35)), (.35, bell(B5+12, .8, .25, .3))], 1.6),
  'chest':   mix([(0, noise_whoosh()), (.35, bell(C6, 1.2, .8)), (.43, bell(E6, 1.0, .5)), (.51, bell(G6, .9, .4))], 1.6),
  'lesson':  mix([(0, marimba(C5)), (.14, marimba(E5)), (.28, marimba(G5)), (.42, marimba(E5)), (.56, bell(C6, 1.2, .9))], 1.8),
  'levelup': mix([(i*.09, marimba(n, .5, .8)) for i, n in enumerate([C5, D5, E5, G5, A5])] + [(.5, bell(C6, 1.4, .9)), (.5, bell(G5, 1.4, .45)), (.5, bell(E6, 1.4, .35))], 2.0),
  'match':   mix([(0, pop(420, 760, .07)), (.08, pop(620, 1100, .08))], .3),
  'gamewin': mix([(0, marimba(G5)), (.1, marimba(G5)), (.2, marimba(A5)), (.32, marimba(G5)), (.45, marimba(C6)), (.58, bell(B5, 1.0, .7)), (.58, bell(D6, 1.0, .3))], 1.7),
  'daily':   mix([(0, bell(C5+12, 1.4, .5)), (.1, bell(F5+12, 1.4, .45)), (.2, bell(A5+12, 1.4, .4)), (.3, bell(C7, 1.2, .3))], 1.8),
  'achieve': mix([(0, bell(E5, 1.4, .7)), (0, bell(B5, 1.4, .3)), (.2, bell(E6, 1.0, .4)), (.32, bell(G6, .9, .3)), (.44, bell(B5+12, .8, .25))], 1.7),
}
LOUD = {'tap': .3, 'select': .4, 'wrong': .4, 'match': .45, 'points': .45}
os.makedirs(OUT, exist_ok=True)
for name, sig in S.items():
    y = soft(reverb(sig), LOUD.get(name, .55)); pcm = (y * 32767).astype('<i2')
    wav = f'/tmp/{name}.wav'
    with wave.open(wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '64k', '-ac', '1', os.path.join(OUT, name + '.mp3')], check=True)
    print(name, os.path.getsize(os.path.join(OUT, name + '.mp3')), 'bytes')
