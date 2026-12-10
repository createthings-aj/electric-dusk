"""Lays Think-break style vocal chops ("Woo!", "Yeah!", "Hey!") over a rendered song loop.

    python music/vox_chops.py <loop.wav> <vox dir> <out.wav> <bpm>

The vox dir holds the CC0 Freesound previews named by sound id (credits in src/sound/CREDITS.md).
The loop is treated as circular: a chop that runs past the end wraps to the start, so the loop stays seamless.
Form (bars, 1-based) matches music/funk.py: drop 1-4, groove 5-12, hook 13-20, break 21-24, hook2 25-32, outro 33-40."""
import subprocess
import sys

import numpy as np

SR = 48000


def load(path, channels=2):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels).copy()


def chop(path, start=None, length=0.42):
    """The voiced part of a clip: from its onset, at most `length` seconds, faded, high-passed, peak 1."""
    x = load(path, 1)[:, 0]
    env = np.convolve(np.abs(x), np.ones(240) / 240, 'same')
    on = int(np.argmax(env > env.max() * 0.08)) if start is None else int(start * SR)
    x = x[max(0, on - 96):max(0, on - 96) + int(length * SR)]
    # one-pole high-pass at ~160 Hz keeps the chops off the kick and bass
    a = np.exp(-2 * np.pi * 160 / SR)
    y = np.zeros_like(x)
    prev_x = prev_y = 0.0
    for i, s in enumerate(x):
        prev_y = a * (prev_y + s - prev_x)
        prev_x = s
        y[i] = prev_y
    fade = min(len(y), int(0.03 * SR))
    y[-fade:] *= np.linspace(1, 0, fade)
    y[:48] *= np.linspace(0, 1, 48)
    return y / (np.abs(y).max() + 1e-9)


def repitch(x, semitones):
    rate = 2 ** (semitones / 12)
    idx = np.arange(0, len(x) - 1, rate)
    return np.interp(idx, np.arange(len(x)), x)


def main(loop_path, vox, out_path, bpm):
    mix = load(loop_path)
    n = len(mix)
    beat = 60 / float(bpm)
    bar = 4 * beat
    woo = chop(f'{vox}/572603.mp3', length=0.5)
    yeah = chop(f'{vox}/572608.mp3', length=0.55)
    woo2 = chop(f'{vox}/712756.mp3', length=0.5)
    hey = chop(f'{vox}/390533.mp3', length=0.35)
    stab = yeah[:int(0.085 * SR)].copy()  # the "y-" of yeah, for stutters
    stab[-240:] *= np.linspace(1, 0, 240)

    def put(x, bar_no, beat_no, gain, pan=0.0):
        """Place x at bar (1-based) and beat (1-based, fractional), wrapping around the loop."""
        at = int(((bar_no - 1) * bar + (beat_no - 1) * beat) * SR)
        l, r = gain * (1 - max(0, pan)), gain * (1 + min(0, pan))
        for i in range(0, len(x), n):
            seg = x[i:i + n]
            idx = (at + i + np.arange(len(seg))) % n
            np.add.at(mix[:, 0], idx, seg * l)
            np.add.at(mix[:, 1], idx, seg * r)

    G = 0.42
    for b in range(1, 41):
        groove = 5 <= b <= 12 or 33 <= b <= 40
        hook = 13 <= b <= 20
        peak = 25 <= b <= 32
        brk = 21 <= b <= 24
        last = b in (4, 12, 20, 24, 32, 40)
        if b == 1:
            put(woo2, b, 1, G * 1.1)
        if (groove and b % 2 == 1) or hook or peak:
            put(woo, b, 2, G, -0.15)          # "Woo!" on the 2 ...
            if not last:
                put(yeah, b, 4, G * 0.95, 0.15)  # ... "Yeah!" on the 4
        if peak and b % 2 == 0 and not last:
            put(hey, b, 3.5, G * 0.8, 0.3)
        if brk and b < 24:
            put(repitch(yeah, -5), b, 3, G * 0.9)  # pitched-down yeah on the half-time snare
            put(repitch(woo, -3), b, 1.5, G * 0.6, -0.3)
        if last:  # stutter into the next section: y-y-y-y-yeah, rising
            steps = [3 + k * 0.25 for k in range(4)] if not brk else [1 + k * 0.25 for k in range(12)]
            for k, s in enumerate(steps):
                put(repitch(stab, k * (0.5 if brk else 1.0)), b, s, G * (0.6 + 0.4 * k / len(steps)), (-1) ** k * 0.2)
            put(yeah, b, 4, G * 1.05)
    peak = np.abs(mix).max()
    print(f'mix peak before limiter {20 * np.log10(peak):.2f} dBFS')
    tmp = out_path + '.raw.f32'
    mix.astype(np.float32).tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', tmp,
                    '-af', 'volume=1dB,alimiter=limit=0.79:attack=1:release=40:level=false', out_path], check=True)


if __name__ == '__main__':
    main(*sys.argv[1:5])
