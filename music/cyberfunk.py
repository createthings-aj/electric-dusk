"""Rift Riot soundtrack, take two: three original loops in the spirit of the Bomb Rush Cyberfunk / Jet Set Radio
sound (chopped breakbeats, hard stabs, melodic synth hooks, vocal chops). No melody, lyric or recording is copied.

    MUSIC_SKILL_SCRIPTS=<music-skill>/skills/music-production/scripts \
    MUSIC_SKILL_CONFIG=~/.music-skill/local-config.studio.json \
    ~/.music-skill/.venv/bin/python music/cyberfunk.py spray_day neon_crew rail_grind

    # optional vocal chops and scratches over a rendered loop:
    ~/.music-skill/.venv/bin/python music/cyberfunk.py vox <loop.wav> <vox dir> <out.wav> spray_day

Each song is a seamless 40-bar loop: drop 4 · groove 8 · hook 8 · break 4 · hook2 8 · outro 8.
Drums are gated and tight, fills come only every 16 bars, and every section after the drop carries a melody."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
KICK, SNARE, CLAP, HAT, OPEN, CRASH, RIDE, TOM_LO, TOM_MID, TOM_HI = 36, 38, 39, 42, 46, 49, 51, 41, 45, 48
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
QUALITY = {(3, 7): 'm', (4, 7): '', (3, 7, 10): 'm7', (4, 7, 11): 'maj7', (4, 7, 10): '7', (5, 7): 'sus4'}

# Melodies are (bar of the two-bar phrase, sixteenth step, semitones above the key root, length in sixteenths).
SONGS = {
    'spray_day': dict(
        title='Spray Day', tempo=132, root=48, swing=0.54, drums='chop',  # C minor · chopped breakbeat funk
        prog=[(1, 0, (3, 7)), (1, 8, (4, 7)), (1, 10, (4, 7)), (1, 7, (3, 7, 10))],  # Cm · Ab · Bb · Gm7
        bridge=[(2, 5, (3, 7, 10)), (2, 7, (5, 7))],  # Fm7 · Gsus4
        bass='riff', bass_steps=[(0, 0, 2), (3, 0, 1), (6, 7, 1), (8, 0, 2), (10, -2, 1), (11, 0, 1), (14, 3, 2)],
        keys='organ_1', stab=[2, 6, 10, 14], brass='synth_brass_bright', lead='notched_saws', counter='mg_poly',
        hook=[(0, 0, 7, 2), (0, 2, 10, 2), (0, 4, 12, 3), (0, 7, 10, 1), (0, 8, 7, 2), (0, 10, 5, 2), (0, 12, 3, 4),
              (1, 0, 5, 2), (1, 3, 7, 3), (1, 6, 10, 2), (1, 8, 12, 2), (1, 10, 15, 2), (1, 12, 12, 4)],
        call=[(0, 10, 12, 1), (0, 11, 10, 1), (0, 12, 7, 2), (0, 14, 10, 2)],
    ),
    'neon_crew': dict(
        title='Neon Crew', tempo=122, root=53, swing=0.5, drums='house',  # F minor · filtered future funk
        prog=[(1, 0, (3, 7, 10)), (1, 5, (3, 7)), (1, 8, (4, 7, 11)), (1, 7, (4, 7))],  # Fm7 · Bbm · Dbmaj7 · C
        bridge=[(2, 8, (4, 7, 11)), (2, 10, (4, 7))],  # Dbmaj7 · Eb
        bass='pulse', bass_steps=[(0, 0, 2), (2, 0, 1), (4, 7, 2), (6, 0, 1), (8, 0, 2), (10, 10, 1), (12, 7, 2), (14, 3, 2)],
        keys='ep_1', stab=[0, 3, 6, 8, 11, 14], brass='synth_brass_warm', lead='butter', counter='uni_saw', sweep=True,
        hook=[(0, 0, 12, 3), (0, 3, 15, 3), (0, 6, 17, 2), (0, 8, 15, 4), (0, 12, 12, 2), (0, 14, 10, 2),
              (1, 0, 8, 6), (1, 6, 10, 2), (1, 8, 12, 8)],
        call=[(0, 8, 15, 2), (0, 10, 12, 2), (0, 12, 10, 4)],
    ),
    'rail_grind': dict(
        title='Rail Grind', tempo=170, root=52, swing=0.5, drums='jungle',  # E minor · jungle funk
        prog=[(2, 0, (3, 7)), (2, 8, (4, 7, 11)), (2, 2, (4, 7)), (2, 11, (3, 7))],  # Em · Cmaj7 · D · Bm, two bars each
        bridge=[(2, 8, (4, 7, 11)), (2, 2, (4, 7))],
        bass='reese', bass_steps=[(0, 0, 6), (6, 0, 2), (10, 0, 6)],
        keys='prophet_vs', stab=[0], stab_len=16, brass=None, lead='smooth_lead', counter='mg_poly',
        hook=[(0, 0, 7, 4), (0, 4, 10, 4), (0, 8, 12, 2), (0, 10, 14, 2), (0, 12, 15, 4),
              (1, 0, 14, 4), (1, 4, 12, 4), (1, 8, 10, 6), (1, 14, 7, 2)],
        call=[(0, 8, 12, 2), (0, 10, 10, 2), (0, 12, 7, 4)],
    ),
}

FORM = [('drop', 4), ('groove', 8), ('hook', 8), ('break', 4), ('hook2', 8), ('outro', 8)]

# Four-bar drum patterns per style: (kick steps, [(snare step, velocity)]).
PATTERNS = {
    'chop': [
        ([0, 7, 10], [(4, 124), (9, 58), (12, 122), (14, 60)]),
        ([0, 2, 10], [(4, 124), (7, 56), (12, 122), (15, 62)]),
        ([0, 7, 8], [(4, 124), (11, 64), (12, 120)]),
        ([0, 10, 13], [(4, 124), (7, 58), (12, 122), (14, 70)]),
    ],
    'house': [([0, 4, 8, 12], [(4, 118), (12, 118)])] * 4,
    'jungle': [
        ([0, 10], [(4, 124), (7, 54), (9, 58), (12, 122), (15, 60)]),
        ([0, 2, 10], [(4, 124), (9, 58), (12, 122), (14, 64)]),
        ([0, 10, 11], [(4, 124), (7, 54), (12, 120), (15, 66)]),
        ([0, 3, 10], [(4, 124), (9, 56), (11, 62), (12, 122), (14, 70)]),
    ],
}


def write(key):
    sys.path.insert(0, os.environ['MUSIC_SKILL_SCRIPTS'])
    from musiclib.builder import Song

    S = SONGS[key]
    bars = sum(n for _, n in FORM)
    song = Song(S['title'], bars=bars, tempo=S['tempo'], meter=(4, 4), tail_seconds=6, performance={'version': 2},
                config=os.environ.get('MUSIC_SKILL_CONFIG'))
    start, at = {}, 1
    for ident, n in FORM:
        song.section(ident, n)
        start[ident] = at
        at += n
    length = dict(FORM)
    section = lambda b: next(i for i, n in FORM if start[i] <= b < start[i] + n)
    beat = lambda step: 1 + step / 4
    root = S['root']
    sw = {'swing': {'ratio': S['swing'], 'unit': 0.25}}
    duck = {'by': 'kit', 'keys': [KICK], 'depth_db': 5, 'release_ms': 120}

    kit = song.part('kit', 'drums', 'rusty 0:0', drums=True, performance=sw,
                    mix={'level_dbfs': -13, 'reverb_db': -32, 'space': 'room', 'saturate': {'drive': 0.3, 'curve': 'tanh'},
                         'noise_gate': {'threshold_db': -28, 'range_db': -60, 'attack_ms': 0.5, 'release_ms': 35}})
    machine = song.part('machine', 'drums', engine='drum_synth', drums=True, kit={'style': '909', 'tune': 1},
                        mix={'level_dbfs': -19, 'highpass': 35, 'reverb_db': -28, 'space': 'plate',
                             'noise_gate': {'threshold_db': -30, 'range_db': -60, 'attack_ms': 0.5, 'release_ms': 40}})
    if S['bass'] == 'riff':
        bass = song.part('bass', 'bass', 'bass_pick 0:0', keys=(26, 46), performance=sw,
                         mix={'level_dbfs': -18, 'highpass': 30, 'reverb_db': None, 'saturate': 0.3, 'duck': duck})
        blo, bhi = 26, 46
    else:
        patch = 'rubber_bass' if S['bass'] == 'pulse' else 'distorted_fm_bass'
        bass = song.part('bass', 'bass', engine='surge', surge={'preset': patch}, keys=(28, 60), performance=sw,
                         mix={'level_dbfs': -19, 'highpass': 30, 'lowpass': 2500 if S['bass'] == 'reese' else 18000,
                              'reverb_db': None, 'duck': duck})
        blo, bhi = 33, 52
    sub = song.part('sub', 'bass', engine='synth', synth={'preset': 'sub_bass'}, keys=(24, 52),
                    mix={'level_dbfs': -24, 'lowpass': 140, 'reverb_db': None, 'duck': duck})
    keys_mix = {'level_dbfs': -24, 'highpass': 180, 'reverb_db': -20, 'pan': -0.25, 'duck': duck}
    if S.get('sweep'):
        keys_mix['filter_sweep'] = {'type': 'lowpass', 'resonance': 0.3,
                                    'points': [[0, 400], [16, 700], [32, 9000], [80, 9000], [84, 900], [96, 9000], [160, 9000]]}
    keys = song.part('keys', 'rhythm', engine='surge', surge={'preset': S['keys']}, keys=(48, 84), performance=sw, mix=keys_mix)
    brass = None if not S['brass'] else song.part(
        'brass', 'rhythm', engine='surge', surge={'preset': S['brass']}, keys=(48, 88), performance=sw,
        mix={'level_dbfs': -22, 'highpass': 160, 'reverb_db': -18, 'pan': 0.25, 'saturate': 0.2})
    lead = song.part('lead', 'melody', engine='surge', surge={'preset': S['lead']}, keys=(55, 96), performance=sw,
                     mix={'level_dbfs': -16, 'highpass': 220, 'reverb_db': -17, 'saturate': 0.1,
                          'delay': {'beats': 0.75, 'feedback': 0.28, 'send_db': -18, 'ping_pong': True, 'highpass': 500, 'lowpass': 7000}})
    counter = song.part('counter', 'countermelody', engine='surge', surge={'preset': S['counter']}, keys=(48, 88), performance=sw,
                        mix={'level_dbfs': -24, 'highpass': 300, 'reverb_db': -18, 'pan': 0.3, 'duck': duck,
                             'delay': {'beats': 0.75, 'feedback': 0.22, 'send_db': -22, 'ping_pong': True, 'highpass': 600}})
    riser = song.part('riser', 'effect', engine='synth', synth={'preset': 'noise_riser'}, keys=(48, 84),
                      mix={'level_dbfs': -17, 'level_mode': 'peak', 'highpass': 250, 'reverb_db': -18})

    def prog_for(ident):
        return S['bridge'] if ident == 'break' else S['prog']

    def chord_at(b):
        ident = section(b)
        prog = prog_for(ident)
        k = (b - start[ident]) % sum(n for n, _, _ in prog)
        for n, off, tones in prog:
            if k < n:
                return off, tones
            k -= n

    for ident, n in FORM:
        b = 0
        while b < n:
            for ln, off, tones in prog_for(ident):
                if b < n:
                    song.harmony(start[ident] + b, 1, NAMES[(root + off) % 12] + QUALITY[tuple(tones)])
                    b += ln

    def fold(p, lo, hi):
        while p > hi:
            p -= 12
        while p < lo:
            p += 12
        return p

    for b in range(1, bars + 1):
        ident = section(b)
        k = b - start[ident]
        last = k == length[ident] - 1
        full = ident in ('groove', 'hook', 'hook2', 'outro')
        peak = ident == 'hook2'
        off, tones = chord_at(b)
        croot = root + off

        # ── drums ──
        if ident == 'break':
            kit.note(b, 1, KICK, 0.25, velocity=120)
            machine.note(b, 1, KICK, 0.25, velocity=116)
            for st in range(0, 16, 2):
                kit.note(b, beat(st), HAT, 0.25, velocity=70 + 16 * (st % 4 == 0))
            if k >= 2:
                kit.note(b, 3, SNARE, 0.25, velocity=110)
        else:
            kicks, snares = PATTERNS[S['drums']][k % 4]
            for st in kicks:
                kit.note(b, beat(st), KICK, 0.25, velocity=124 if st % 8 == 0 else 110)
                if st in (0, 8) or S['drums'] == 'house':
                    machine.note(b, beat(st), KICK, 0.25, velocity=118)
            for st, vel in snares:
                if vel < 80 and not full:
                    continue
                kit.note(b, beat(st), SNARE, 0.25, velocity=vel)
                if vel >= 110:
                    machine.note(b, beat(st), CLAP, 0.25, velocity=112)
            if S['drums'] == 'house':
                for st in range(16):
                    if st % 4 == 2:
                        kit.note(b, beat(st), OPEN, 0.25, velocity=92)
                    elif full or st % 2 == 0:
                        kit.note(b, beat(st), HAT, 0.25, velocity=78 if st % 2 == 0 else 54)
            elif S['drums'] == 'jungle':
                for st in range(0, 16, 2):
                    kit.note(b, beat(st), RIDE if peak else HAT, 0.25, velocity=84 if st % 4 == 0 else 62)
            else:
                for st in range(0, 16, 2):
                    if st == 14 and k % 2:
                        kit.note(b, beat(st), OPEN, 0.25, velocity=84)
                    else:
                        kit.note(b, beat(st), HAT, 0.25, velocity=(90 if st % 4 == 0 else 68) if full else 62)
            if k % 8 == 0:
                kit.note(b, 1, CRASH, 2, velocity=118 if k == 0 else 104)
            if b % 16 == 0 or b == bars:  # the only fills: a 32nd roll every 16 bars and back into bar 1
                roll = [SNARE, SNARE, TOM_HI, TOM_HI, TOM_MID, TOM_MID, TOM_LO, SNARE]
                for i, st in enumerate(range(8, 16)):
                    if not any(st == s for s, _ in snares):
                        kit.note(b, beat(st), roll[i], 0.125, velocity=94 + i * 4)
                    kit.note(b, beat(st) + 0.125, SNARE, 0.125, velocity=86 + i * 5)

        # ── bass ──
        if ident == 'break':
            bass.note(b, 1, fold(croot - 12, blo, bhi), 3.5, velocity=104)
            sub.note(b, 1, fold(croot - 24, 24, 40), 4, velocity=96)
        elif ident != 'drop' or k >= 2:
            for st, iv, ln in S['bass_steps']:
                bass.note(b, beat(st), fold(croot + iv - 12, blo, bhi), ln / 4 * 0.85, velocity=112 if st % 8 == 0 else 98)
            sub.note(b, 1, fold(croot - 24, 24, 40), 2, velocity=94)
            sub.note(b, 3, fold(croot - 24, 24, 40), 2, velocity=88)

        # ── chords ──
        voicing = sorted({fold(croot + 12 + t, 55, 79) for t in (0,) + tuple(tones)})
        if ident != 'drop':
            stab_len = S.get('stab_len', 1)
            for st in S['stab']:
                keys.chord(b, beat(st), voicing, 0.25 * stab_len * (0.9 if stab_len > 1 else 1), velocity=90 if full else 76)
        if brass and full and k % 2 == 0:
            hv = sorted({fold(p + 12, 60, 86) for p in voicing[:3]})
            brass.chord(b, 1, hv, 0.5, velocity=112)
            brass.chord(b, beat(7), hv, 0.25, velocity=102)
        if brass and ident == 'drop' and k == 0:
            brass.chord(b, 1, sorted({fold(p + 12, 60, 86) for p in voicing[:3]}), 1, velocity=124)

        # ── melodies ──
        def phrase(notes, half, shift, vel, part, lo=60, hi=88):
            for hb, st, iv, ln in notes:
                if hb == half:
                    part.note(b, beat(st), fold(root + 12 + iv + shift, lo, hi), ln / 4 * 0.9, velocity=vel)

        if ident in ('hook', 'hook2', 'outro'):
            phrase(S['hook'], k % 2, 12 if peak and k >= 4 else 0, 110 if peak else 100 if ident == 'hook' else 92, lead, hi=94)
        elif ident == 'groove' and k % 2 == 1:
            phrase(S['call'], 0, 0, 96, lead)
        elif ident == 'break':
            first = S['hook'][0]
            lead.note(b, 1, fold(root + 12 + first[2] + (k % 2) * 3, 60, 88), 3.5, velocity=84)
        if ident in ('groove', 'hook2', 'outro') or (ident == 'hook' and k >= 4):
            up = voicing + [voicing[0] + 12]
            order = list(range(len(up))) + list(range(len(up) - 2, 0, -1))
            for st in range(16):
                counter.note(b, beat(st), fold(up[order[st % len(order)]] + (12 if peak else 0), 48, 88), 0.2,
                             velocity=(92 if st % 4 == 0 else 70) + (8 if peak else 0))
        if ident == 'break' and k == 2:
            riser.note(b, 1, 72, 8, velocity=110)

    song.project['mix']['target_lufs'] = -12
    song.project['loop'] = {'start_bar': 0}
    song.project['style'] = {'primary': 'jazz/funk'}
    song.project['association'] = {'none': 'owner brief: original loops in the spirit of the Bomb Rush Cyberfunk soundtrack, for Rift Riot'}
    out = HERE / ('brc_' + key)
    out.mkdir(exist_ok=True)
    song.save(out / 'song.json')
    print('wrote', out / 'song.json')


def vox(loop_path, vox_dir, out_path, key):
    """Naganuma-style chops: pitched one-shots answering the snare, stutters and fake scratches. Circular, so the loop stays seamless."""
    import numpy as np
    sys.path.insert(0, str(HERE))
    from vox_chops import SR, chop, load, repitch
    import subprocess

    S = SONGS[key]
    mix = load(loop_path)
    n = len(mix)
    beat = 60 / S['tempo']
    woo, yeah = chop(f'{vox_dir}/572603.mp3', length=0.45), chop(f'{vox_dir}/572608.mp3', length=0.5)
    woo2, hey = chop(f'{vox_dir}/712756.mp3', length=0.45), chop(f'{vox_dir}/390533.mp3', length=0.3)
    y = yeah[:int(0.09 * SR)].copy()
    y[-240:] *= np.linspace(1, 0, 240)

    def scratch(x, beats=0.5):
        """Push and pull a chop like a record under the hand: the playback rate swings forward and back."""
        m = int(beats * beat * SR)
        t = np.arange(m) / m
        pos = (0.5 - 0.5 * np.cos(2 * np.pi * 2 * t)) * min(len(x) - 1, int(0.22 * SR))
        out = np.interp(pos, np.arange(len(x)), x)
        return out * np.hanning(m) ** 0.3

    def put(x, bar, b, gain, pan=0.0):
        at = int(((bar - 1) * 4 + (b - 1)) * beat * SR)
        l, r = gain * (1 - max(0, pan)), gain * (1 + min(0, pan))
        idx = (at + np.arange(len(x))) % n
        np.add.at(mix[:, 0], idx, x * l)
        np.add.at(mix[:, 1], idx, x * r)

    G = 0.4
    hook_pitches = [0, 3, 7, 10]  # the chopped "woo" sings a minor arpeggio in the hooks
    for bar in range(1, 41):
        groove, hook, brk, peak = 5 <= bar <= 12 or 33 <= bar <= 40, 13 <= bar <= 20, 21 <= bar <= 24, 25 <= bar <= 32
        if bar == 1:
            put(woo2, 1, 1, G * 1.1)
        if groove and bar % 2 == 0:
            put(hey, bar, 1.5, G * 0.9, -0.2)
            put(yeah, bar, 3.75, G * 0.8, 0.2)
        if hook or peak:
            for i, b in enumerate((2.5, 3, 3.5)):
                put(repitch(woo, hook_pitches[(bar + i) % 4] - 3), bar, b, G * 0.7, (-1) ** i * 0.25)
            if bar % 4 == 0:
                for i in range(4):  # y-y-y-yeah
                    put(repitch(y, i), bar, 4 + i * 0.25, G * (0.6 + 0.1 * i))
        if peak and bar % 2:
            put(hey, bar, 4.5, G * 0.8, 0.3)
        if brk:
            put(repitch(yeah, -5), bar, 3, G * 0.8)
        if bar % 8 == 0:
            put(scratch(yeah), bar, 3.5, G * 0.75, -0.15)
    print(f'peak before limiter {20 * np.log10(np.abs(mix).max()):.2f} dBFS')
    tmp = out_path + '.raw.f32'
    mix.astype(np.float32).tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', tmp,
                    '-af', 'volume=1dB,alimiter=limit=0.79:attack=1:release=40:level=false', out_path], check=True)
    os.remove(tmp)


if __name__ == '__main__':
    if sys.argv[1:2] == ['vox']:
        vox(*sys.argv[2:6])
    else:
        for k in (sys.argv[1:] or SONGS):
            write(k)
