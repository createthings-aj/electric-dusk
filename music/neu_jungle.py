"""Arrange original 170 BPM jungle loops from the Rhythm Lab "Neu Jungle Vol.2" demo samples.

The samples are not in the repo. Point it at the unzipped demo folder:
    python music/neu_jungle.py <pack dir> <out dir>      (writes one wav per track)
The arrangement (which loops play when, the chops, the bassline and the chords) is ours;
the sounds are Rhythm Lab's. Needs numpy and ffmpeg.
"""
import subprocess
import sys

import numpy as np

SR = 44100
BPM = 170
BAR = 60 / BPM * 4
pack, outdir = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(170)


def load(name, bpm=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{pack}/{name}.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    if bpm and bpm != BPM:
        a = resample(a, BPM / bpm)  # old-sampler style: speed and pitch move together
    return a


def resample(a, ratio):
    """Play `a` faster by `ratio` (pitch rises too)."""
    n = int(len(a) / ratio)
    x = np.arange(n) * ratio
    return np.stack([np.interp(x, np.arange(len(a)), a[:, c]) for c in (0, 1)], 1)


def semis(a, s):
    return resample(a, 2 ** (s / 12))


def fade(a, ms=4):
    k = min(len(a) // 2, int(SR * ms / 1000))
    a = a.copy()
    r = np.linspace(0, 1, k)[:, None]
    a[:k] *= r
    a[-k:] *= r[::-1]
    return a


def onepole(a, cutoff, high=False):
    """One-pole filter response, applied in the frequency domain."""
    n = len(a)
    f = np.fft.rfftfreq(n, 1 / SR)
    low = 1 / np.sqrt(1 + (f / cutoff) ** 2)
    h = np.sqrt(1 - low ** 2) if high else low
    return np.fft.irfft(np.fft.rfft(a, axis=0) * h[:, None], n, axis=0)


D = 'Drum Loops WAV/'
S = 'Synth Sounds WAV/'
def B(name, bpm=170):
    return load(D + name, bpm)


breaks = {
    'erupt': B('170 Erupt Drumloop 1'), 'hydro': B('170 Hydro Drumloop 1'), 'mosaic': B('170 Mosaic Drumloop 4'),
    'bingo1': B('170 Bingo Drumloop 1'), 'bingo2': B('170 Bingo Drumloop 2'),
    'karate': B('171 Karateka Drumloop 3', 171), 'kron': B('172 Kron Drumloop 2', 172),
    'taichi': B('169 Tai Chi Drumloop 2', 169), 'buzzin': B('172 Buzzin Drumloop 1', 172),
    'xcite': B('174 Xcite Drumloop 3', 174), 'cicada': B('175 Cicada Drumloop 3', 175),
    'proteus': B('169 Proteus Drumloop 1', 169), 'irresp': B('171 Irrespondent Drumloop 2', 171),
    'gritter': B('163 Gritter Drumloop 1', 163), 'assasin': B('168 Assasin Drumloop 2', 168),
    'port': B('173 Port Drumloop 4', 173), 'formless': B('165 Formless Drumloop 1', 165),
    'train': B('165 Jungle Train Drumloop 1', 165),
}
perc = B('170 Dirtmode Percloop')
top = B('171 Hollow Toploop', 171)
snd = {k: load(S + v) for k, v in {
    'reese': 'MKS Reese Bass 6 E', 'sub': 'DCZ Bass 1 E', 'drop': 'One Drop Bass 4 G', 'fraktal': 'Fraktal Bass 1 B',
    'em9': 'Serenity Vibes Em9 1', 'ep': 'FS1 EP 4 Em7', 'korden': '170 Korden Chordloop G', 'bm7': 'Throne Pad Bm7',
    'cmaj7': 'Atmos Keypad 2 Cmaj7', 'zero': 'Zero Mass Texture', 'anx': 'Anxiety Texture C', 'ufo': 'UFO Delay FX 2',
    'dub': 'Dub 1 FX G', 'reese2': '2500 Reese Bass 2 C', 'void': 'Void Drop Bass G', 'a4': 'A4 Drop Bass 10 G',
    'throne': 'Throne Pad Bm7'}.items()}


def at(bar):
    return int(round(bar * BAR * SR))


def two_bars(a):
    return a[: at(2)]


def chop(a, seed, amount=4):
    """Re-slice a 2-bar break in eighths: repeats, swaps and stutters, like a hand edit."""
    r = np.random.default_rng(seed)
    e = at(2) // 16
    order = list(range(16))
    for _ in range(amount):
        i = r.integers(4, 16)
        order[i] = r.choice([order[i - 1], order[i - 2], r.integers(0, 16), 2, 6])
    if r.random() < 0.5:  # stutter the last beat
        order[14] = order[15] = order[12]
    return np.concatenate([fade(a[k * e:(k + 1) * e], 2) for k in order])


def halftime(a):
    """The first bar of a break played at half speed fills two bars: the classic half-time switch."""
    return resample(a[: at(1)], 0.5)[: at(2)]


class Track:
    def __init__(self, bars):
        self.bars = bars
        n = at(bars + 8)
        self.drums, self.cym, self.bass, self.music = (np.zeros((n, 2)) for _ in range(4))

    def put(self, buf, a, bar, gain=1.0):
        i = at(bar)
        buf[i:i + len(a)] += a[: len(buf) - i] * gain

    def brk(self, name, bar, edit=None, gain=1.0, half=False, hp=None):
        a = two_bars(breaks[name])
        if half:
            a = halftime(breaks[name])
        if edit is not None:
            a = chop(a, edit)
        if hp:
            a = onepole(a, hp, high=True)
        # Cymbals and rides stay under the break: split at 6 kHz and turn the top down.
        hi = onepole(a, 6000, high=True)
        self.put(self.drums, a - hi, bar, gain)
        self.put(self.cym, hi, bar, gain * 0.55)

    def intro(self, bars, gain=0.7):
        for bar in range(0, bars, 2):
            self.put(self.drums, two_bars(perc), bar, gain)
            self.put(self.cym, onepole(two_bars(top), 6000, high=True), bar, 0.25)
            if bar >= bars // 2:
                self.put(self.drums, onepole(two_bars(top), 6000), bar, 0.6)

    def line(self, bars, notes, reese=0.55, sub=0.5, src='reese', shift=0):
        """notes: (beat, semitone, length in beats) over 2 bars, repeated."""
        for start in bars:
            for beat, s, length in notes:
                n = int(length * BAR / 4 * SR)
                if reese:
                    self.put(self.bass, fade(semis(snd[src], s + shift)[:n], 8), start + beat / 4, reese)
                if sub:
                    self.put(self.bass, fade(semis(snd['sub'], s)[:n], 8), start + beat / 4, sub)

    def duck(self, depth=0.6, release=0.12):
        """Sidechain: the bass dips each time a kick or snare hits, then swells back."""
        hop = int(SR * 0.004)
        key = np.abs(onepole(self.drums, 180).sum(1))
        blocks = key[: len(key) // hop * hop].reshape(-1, hop).max(1)
        env = np.zeros_like(blocks)
        fall = np.exp(-hop / SR / release)
        e = 0.0
        for i, v in enumerate(blocks):
            e = max(v, e * fall)
            env[i] = e
        env = np.minimum(1, env / (np.percentile(env, 98) + 1e-9))
        g = 1 - depth * np.interp(np.arange(len(key)), np.arange(len(env)) * hop, env)
        return g[:, None]

    def write(self, path, duck=0.0, bass_tone=None):
        bass = onepole(self.bass, 30, high=True)
        if bass_tone:
            bass = onepole(bass, bass_tone)
        if duck:
            bass = bass * self.duck(duck)
        mix = self.drums * 0.9 + self.cym * 0.9 + bass + self.music
        total = at(self.bars)
        loop = mix[:total].copy()
        loop[: len(mix) - total] += mix[total:]  # wrap the tail into the start: seamless loop
        loop = loop / np.max(np.abs(loop)) * 0.9
        loop.astype(np.float32).tofile(path + '.f32')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', path + '.f32',
                        '-af', 'alimiter=limit=0.8:level=false,loudnorm=I=-12:TP=-2:LRA=7', '-ar', str(SR), path], check=True)
        print(path, 'bars', self.bars, 'seconds', round(total / SR, 1))


# Bass switch-up kit: shared shapes over 2 bars (beat, semitone, length in beats).
RUN_UP = [(0, 0, 1), (1, 0, 1), (2, 3, 1), (3, 5, 1), (4, 7, 1), (5, 5, 1), (6, 3, 0.5), (6.5, 1, 0.5), (7, -2, 1)]
STABS = [(0, 0, 0.5), (0.75, 0, 0.25), (1.5, 12, 0.5), (3, 0, 0.5), (4, 0, 0.5), (4.75, 12, 0.25), (5.5, 3, 0.5), (7, -2, 0.5)]
HOLD = [(0, 0, 3.5), (4, -2, 3.5)]


def bassplan(t, plan, patterns, **kw):
    """plan: list of (bar, pattern name); None rests, letting the break play alone."""
    for bar, name in plan:
        if name:
            pat = patterns[name]
            sub_only = name == 'hold'
            t.line([bar], pat, **({**kw, 'reese': 0, 'sub': 0.58} if sub_only else kw))


LOW_FALL = [(0, 0, 1), (1, 0, 1), (2, -2, 1), (3, -4, 1), (4, -5, 1), (5, -4, 1), (6, -2, 1), (7, 0, 1)]


def low_bass(t, plan, pats, reese=0.45, src='reese', shift=0):
    """The low, dark bass used by Underpass, Static and Dead Signal. Besides the song's own lines:
    'hold' is a long sub, 'counter' a slow sub counter-line (root, down a third, up a step) under sparse reese hits."""
    for bar, name in plan:
        if name == 'hold':
            t.line([bar], HOLD, reese=0, sub=0.58)
        elif name == 'counter':
            t.line([bar], [(0, 0, 4), (4, -4, 2), (6, -2, 2)], reese=0, sub=0.55)
            t.line([bar], [(0, 0, 0.5), (1.5, 0, 0.5), (3, -2, 0.5), (4.5, 0, 0.5), (6, 1, 0.5)],
                   reese=reese * 0.88, sub=0, src=src, shift=shift)
        elif name:
            t.line([bar], pats[name], reese=reese, sub=0.4, src=src, shift=shift)


STEP = [(0, 0, 1.5), (1.5, 0, 0.5), (2, 3, 1.0), (3, 5, 1.0), (4, -2, 2.0), (6, -4, 1.0), (7, -2, 1.0)]


def rail_yard():
    """Drumfunk. Switch-up: the break drops to half time with the reese held, then snaps back."""
    t = Track(48)
    t.intro(4)
    for k, bar in enumerate(range(4, 24, 2)):
        t.brk(['erupt', 'hydro', 'erupt', 'karate'][k % 4], bar, edit=k if k % 3 == 2 else None)
    for bar in range(24, 32, 2):
        t.brk('erupt' if bar < 28 else 'hydro', bar, half=True)
    for k, bar in enumerate(range(32, 48, 2)):
        t.brk(['karate', 'erupt', 'irresp', 'hydro'][k % 4], bar, edit=20 + k if k % 2 else None)
    t.line(list(range(8, 24, 2)) + list(range(32, 48, 2)), STEP)
    t.line(range(24, 32, 2), [(0, 0, 6), (6, -2, 2)], reese=0.6)
    for bar in range(8, 24, 4):
        t.put(t.music, fade(snd['ep'][: at(1)], 30), bar, 0.3)
    t.put(t.music, snd['dub'][: at(6)], 24, 0.35)
    return t


def night_bus():
    """Liquid. Switch-up: at bar 24 the chords move from Em9 to Bm7 and the break swaps from Bingo to Mosaic."""
    t = Track(48)
    for bar in range(0, 8, 4):
        t.put(t.music, snd['em9'][: at(4)], bar, 0.5)
    t.intro(8, 0.5)
    for k, bar in enumerate(range(8, 24, 2)):
        t.brk(['bingo1', 'bingo2', 'bingo1', 'taichi'][k % 4], bar, edit=30 + k if k == 7 else None)
    for k, bar in enumerate(range(24, 44, 2)):
        t.brk(['mosaic', 'proteus'][k % 2], bar, edit=40 + k if k % 4 == 3 else None)
    for bar in range(44, 48, 2):
        t.brk('bingo2', bar, hp=300)
    for bar in range(8, 24, 4):
        t.put(t.music, snd['em9'][: at(4)], bar, 0.42)
    for bar in range(24, 44, 4):
        t.put(t.music, snd['bm7'][: at(4)], bar, 0.4)
        t.put(t.music, fade(snd['ep'][: at(1)], 30), bar + 2, 0.28)
    t.put(t.music, snd['em9'][: at(4)], 44, 0.45)
    t.line(range(8, 24, 2), [(0, 0, 3), (3, 3, 1), (4, -2, 3), (7, -5, 1)], reese=0, sub=0.6)
    t.line(range(24, 44, 2), [(0, 7, 3), (3, 5, 1), (4, 3, 4)], reese=0, sub=0.6)
    return t


def underpass():
    """Dark. Switch-up: the break plays alone, cuts out for a bar of echo, then the reese drops in hard."""
    t = Track(48)
    for k, bar in enumerate(range(0, 14, 2)):
        t.brk(['kron', 'buzzin'][k % 2], bar, hp=400 if bar < 4 else None, edit=50 + k if k % 3 == 2 else None)
    t.brk('kron', 14, edit=59)
    t.put(t.music, snd['ufo'][: at(2)], 15, 0.35)  # bar 16: the cut-out
    t.drums[at(15):at(16)] *= 0
    t.cym[at(15):at(16)] *= 0
    for k, bar in enumerate(range(16, 32, 2)):
        t.brk(['xcite', 'cicada', 'kron', 'xcite'][k % 4], bar, edit=60 + k if k % 2 else None)
    for bar in range(32, 36, 2):
        t.brk('buzzin', bar, edit=70 + bar, hp=250)
    for k, bar in enumerate(range(36, 48, 2)):
        t.brk(['cicada', 'kron', 'xcite'][k % 3], bar, edit=80 + k if k % 2 else None)
    drop = [(0, 0, 1), (1.5, 0, 0.5), (2, 1, 1), (4, 0, 1.5), (6, -2, 0.5), (6.5, 1, 1.5)]
    # Stays low: nothing above the minor third, fills fall rather than rise, and the held sub
    # from the post-breakdown section comes back often as a counter line under the reese.
    alt = [(0, 0, 0.5), (0.5, 0, 0.5), (1, 0, 0.5), (2, 1, 1), (3, -2, 1), (4, 0, 0.5), (4.5, 0, 0.5), (5, 0, 1), (6, 3, 2)]
    fall = [(0, 0, 1), (1, 0, 1), (2, -2, 1), (3, -4, 1), (4, -5, 1), (5, -4, 1), (6, -2, 1), (7, 0, 1)]
    plan = [(16, 'drop'), (18, 'hold'), (20, 'alt'), (22, 'counter'), (24, 'hold'), (26, 'drop'), (28, 'counter'),
            (30, None), (36, 'hold'), (38, 'counter'), (40, 'drop'), (42, 'hold'), (44, 'counter'), (46, 'fall')]
    low_bass(t, plan, {'drop': drop, 'alt': alt, 'fall': fall}, reese=0.48)
    return t


def sewer_line():
    """Dark. Switch-up: a dead stop on bar 24, then the break comes back chopped to pieces over a darker reese."""
    t = Track(48)
    t.put(t.music, fade(onepole(snd['throne'][: at(8)], 900), 400), 0, 0.5)
    for k, bar in enumerate(range(0, 24, 2)):
        t.brk(['gritter', 'assasin', 'gritter', 'port'][k % 4], bar, hp=500 if bar < 4 else None,
              edit=100 + k if k % 4 == 3 else None)
    t.drums[at(23.5):at(24)] *= 0  # the stop
    t.cym[at(23.5):at(24)] *= 0
    t.put(t.music, snd['void'][: at(1)], 23.5, 0.4)
    for k, bar in enumerate(range(24, 40, 2)):
        a = chop(two_bars(breaks[['assasin', 'port'][k % 2]]), 110 + k, amount=8)
        hi = onepole(a, 6000, high=True)
        t.put(t.drums, a - hi, bar)
        t.put(t.cym, hi, bar, 0.5)
    for k, bar in enumerate(range(40, 48, 2)):
        t.brk(['gritter', 'port'][k % 2], bar)
    a = [(0, 0, 2), (2, 0, 0.5), (3, -1, 1), (4, 0, 2), (6, 3, 1), (7, 1, 1)]
    t.line(range(8, 24, 2), a, reese=0.42, sub=0.4, src='reese2', shift=4)
    t.line(range(24, 48, 2), [(0, 0, 1.5), (1.5, 0, 0.5), (2, -1, 2), (4, 0, 1), (5, 1, 1), (6, -2, 2)],
           reese=0.45, sub=0.42, src='reese2', shift=4)
    t.put(t.music, fade(snd['zero'][: at(8)], 400), 32, 0.35)
    return t


def static():
    """Dark. Switch-up: a filter build that strips the break to its top end, then the drop lands on bar 17."""
    t = Track(48)
    for k, bar in enumerate(range(0, 16, 2)):
        t.brk(['irresp', 'formless'][k % 2], bar, hp=[200, 200, 300, 300, 600, 1000, 2000, 3500][k])
    for k, bar in enumerate(range(16, 48, 2)):
        if 30 <= bar < 34:
            t.brk('karate', bar, half=True)
        else:
            t.brk(['karate', 'irresp', 'formless', 'karate'][k % 4], bar, edit=120 + k if k % 3 == 1 else None)
    riff = [(0, 0, 1), (1, 0, 0.5), (1.5, 0, 1), (3, -2, 1), (4, 0, 1.5), (5.5, -4, 1), (7, -5, 1)]
    sparse = [(0, 0, 1), (3, -2, 1), (4, 0, 1), (7, -5, 1)]
    low_bass(t, [(16, 'riff'), (18, 'counter'), (20, 'sparse'), (22, 'counter'), (24, 'riff'), (26, None), (28, 'hold'),
                 (30, 'hold'), (32, 'hold'), (34, 'riff'), (36, 'counter'), (38, 'sparse'), (40, 'counter'), (42, 'riff'),
                 (44, None), (46, 'fall')],
             {'riff': riff, 'sparse': sparse, 'fall': LOW_FALL}, src='fraktal', shift=-7)
    return t


def dead_signal():
    """Dark, slower-feeling. Switch-up: bars 25-32 run half-time on the Jungle Train break with only a sub,
    then the full break and the drop bass return together."""
    t = Track(48)
    t.intro(8, 0.6)
    for k, bar in enumerate(range(8, 24, 2)):
        t.brk(['train', 'proteus', 'cicada', 'train'][k % 4], bar, edit=130 + k if k % 4 == 3 else None)
    for bar in range(24, 32, 2):
        t.brk('train', bar, half=True)
    for k, bar in enumerate(range(32, 48, 2)):
        t.brk(['cicada', 'train', 'proteus', 'cicada'][k % 4], bar, edit=140 + k if k % 2 else None)
    drop = [(0, 0, 1.5), (2, 0, 0.5), (2.5, -2, 1.5), (4, 0, 1), (5, 1, 1), (6, -2, 2)]
    roll = [(0, 0, 0.5), (0.5, 0, 0.5), (1, 0, 0.5), (1.5, 0, 0.5), (2, -2, 1), (4, 0, 0.5), (4.5, 0, 0.5), (5, -4, 1), (6, -2, 1), (7, -5, 1)]
    low_bass(t, [(8, None), (10, 'hold'), (12, 'drop'), (14, 'counter'), (16, 'drop'), (18, 'roll'), (20, 'counter'), (22, None),
                 (24, 'hold'), (26, 'hold'), (28, 'hold'), (30, None),
                 (32, 'drop'), (34, 'counter'), (36, 'roll'), (38, 'counter'), (40, 'drop'), (42, None), (44, 'counter'), (46, 'fall')],
             {'drop': drop, 'roll': roll, 'fall': LOW_FALL}, src='a4', shift=-15)
    t.put(t.music, snd['dub'][: at(6)], 24, 0.35)
    t.put(t.music, snd['ufo'][: at(4)], 31, 0.3)
    return t


tracks = {'rail_yard': rail_yard, 'night_bus': night_bus, 'underpass': underpass,
          'sewer_line': sewer_line, 'static': static, 'dead_signal': dead_signal}
dark = {'underpass', 'sewer_line', 'static', 'dead_signal'}
for name in sys.argv[3:] or tracks:
    tracks[name]().write(f'{outdir}/{name}.wav', duck=0.55 if name in dark else 0, bass_tone={'static': 1400, 'dead_signal': 1400}.get(name, 2200) if name in dark else None)
