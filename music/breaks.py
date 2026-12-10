"""Rift Riot soundtrack, round three: three minimal loops where the break is the star. Original patterns only.

    MUSIC_SKILL_SCRIPTS=<music-skill>/skills/music-production/scripts \
    MUSIC_SKILL_CONFIG=~/.music-skill/local-config.studio.json \
    ~/.music-skill/.venv/bin/python music/breaks.py big_beat rave_break jungle_break

Form (40 bars, seamless): intro 4 (the break alone) · A 8 · B 8 · drop 4 (half time) · C 8 (chopped edits, cut-outs) ·
outro 8. Each section plays a different set of chops; rolls come only at bars 16, 32 and 40. Under the break: one sub
note, and at most one sparse texture that comes and goes."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
KICK, SNARE, RIM, HAT, PEDAL, OPEN, CRASH, RIDE = 36, 38, 37, 42, 44, 46, 49, 51
TOMS = [50, 48, 47, 45, 43, 41]  # high to low: the "re-pitched" snare chops in the edits

# Four-bar chop sets: each bar is (kick steps, [(snare step, velocity)]). Velocity under 80 is a ghost note.
CHOPS = {
    'big_beat': {
        'A': [([0, 10], [(4, 124), (7, 56), (12, 124), (15, 60)]),
              ([0, 3, 10], [(4, 124), (9, 58), (12, 124)]),
              ([0, 10, 11], [(4, 124), (7, 56), (12, 124), (14, 64)]),
              ([0, 6, 10], [(4, 124), (9, 60), (12, 122), (15, 70)])],
        'B': [([0, 2, 8], [(4, 124), (11, 62), (12, 124)]),
              ([0, 7, 10], [(4, 124), (6, 54), (12, 124), (13, 66)]),
              ([0, 2, 8, 11], [(4, 124), (12, 124), (15, 62)]),
              ([0, 10], [(4, 124), (7, 58), (9, 60), (12, 120), (14, 72)])],
    },
    'rave_break': {
        'A': [([0, 6, 10], [(4, 124), (9, 58), (12, 124), (14, 62)]),
              ([0, 10], [(4, 124), (7, 56), (12, 124), (15, 64)]),
              ([0, 6, 8, 10], [(4, 124), (12, 124), (13, 60)]),
              ([0, 3, 10], [(4, 124), (9, 58), (11, 60), (12, 122)])],
        'B': [([0, 8, 10], [(4, 124), (6, 56), (12, 124), (15, 66)]),
              ([0, 2, 10, 14], [(4, 124), (12, 124)]),
              ([0, 6, 10], [(4, 124), (7, 58), (12, 124), (13, 62), (15, 70)]),
              ([0, 11], [(4, 124), (9, 60), (12, 120), (14, 68)])],
    },
    'jungle_break': {
        'A': [([0, 10], [(4, 124), (7, 54), (9, 58), (12, 124), (15, 60)]),
              ([0, 2, 10], [(4, 124), (9, 56), (12, 124), (14, 62)]),
              ([0, 10, 11], [(4, 124), (7, 54), (12, 122), (15, 66)]),
              ([0, 3, 10], [(4, 124), (9, 56), (11, 60), (12, 124), (14, 70)])],
        'B': [([0, 10, 13], [(4, 124), (6, 54), (9, 58), (12, 124)]),
              ([0, 2, 7, 10], [(4, 124), (12, 124), (15, 64)]),
              ([0, 10], [(4, 124), (5, 56), (7, 58), (12, 120), (13, 60), (15, 72)]),
              ([0, 3, 6, 10], [(4, 124), (9, 58), (12, 124)])],
    },
}

SONGS = {
    'big_beat': dict(title='Heavy Lift', tempo=132, root=33, swing=0.56, hats='open',  # A · big-beat break
                     texture='stab', texture_patch='prophet_vs', chord=(0, 3, 7)),
    'rave_break': dict(title='Rave Signal', tempo=150, root=31, swing=0.52, hats='sixteenths',  # G · hardcore rave break
                       texture='motif', texture_patch='trance_stab', motif=[(3, 0), (11, 3)]),
    'jungle_break': dict(title='Rail Cut', tempo=170, root=28, swing=0.5, hats='ride',  # E · jungle break
                         texture='pad', texture_patch='prophet_vs', chord=(0, 7, 15),
                         # Owner picked this one: a looser gate so the break breathes, and quieter cymbals on their own part.
                         gate={'threshold_db': -45, 'range_db': -20, 'attack_ms': 1, 'release_ms': 120}, cymbals=True),
}

FORM = [('intro', 4), ('A', 8), ('B', 8), ('drop', 4), ('C', 8), ('outro', 8)]


def write(key):
    sys.path.insert(0, os.environ['MUSIC_SKILL_SCRIPTS'])
    from musiclib.builder import Song

    S, chops = SONGS[key], CHOPS[key]
    bars = sum(n for _, n in FORM)
    song = Song(S['title'], bars=bars, tempo=S['tempo'], meter=(4, 4), tail_seconds=6, performance={'version': 2},
                config=os.environ.get('MUSIC_SKILL_CONFIG'))
    start, at = {}, 1
    for ident, n in FORM:
        song.section(ident, n)
        start[ident] = at
        at += n
    section = lambda b: next(i for i, n in FORM if start[i] <= b < start[i] + n)
    sw = {'swing': {'ratio': S['swing'], 'unit': 0.25}}
    duck = {'by': 'kit', 'keys': [KICK], 'depth_db': 6, 'release_ms': 110}
    kit = song.part('kit', 'drums', 'rusty 0:0', drums=True, performance=sw,
                    mix={'level_dbfs': -12, 'reverb_db': -30, 'space': 'room', 'saturate': {'drive': 0.35, 'curve': 'tanh'},
                         'noise_gate': S.get('gate', {'threshold_db': -28, 'range_db': -60, 'attack_ms': 0.5, 'release_ms': 35})})
    # Rides and crashes sit on their own part, well under the break, when the song asks for it.
    cym = None if not S.get('cymbals') else song.part('cymbals', 'drums', 'rusty 0:0', drums=True, performance=sw,
                    mix={'level_dbfs': -19, 'highpass': 400, 'reverb_db': -30, 'space': 'room'})
    layer = song.part('layer', 'drums', engine='drum_synth', drums=True, kit={'style': '909', 'tune': 1},
                      mix={'level_dbfs': -20, 'highpass': 35, 'reverb_db': None,
                           'noise_gate': {'threshold_db': -30, 'range_db': -60, 'attack_ms': 0.5, 'release_ms': 40}})
    sub = song.part('sub', 'bass', engine='synth', synth={'preset': 'sub_bass'}, keys=(24, 52),
                    mix={'level_dbfs': -19, 'lowpass': 160, 'reverb_db': None, 'duck': duck})
    tex = song.part('texture', 'rhythm', engine='surge', surge={'preset': S['texture_patch']}, keys=(45, 84), performance=sw,
                    mix={'level_dbfs': -25, 'highpass': 200, 'lowpass': 1600 if S['texture'] == 'pad' else 6000,
                         'reverb_db': -16, 'space': 'hall', 'duck': duck,
                         'delay': {'beats': 0.75, 'feedback': 0.3, 'send_db': -20, 'ping_pong': True, 'highpass': 500}})
    rev = song.part('reverse', 'effect', engine='synth', synth={'preset': 'reverse_cymbal'}, keys=(48, 84),
                    mix={'level_dbfs': -20, 'level_mode': 'peak', 'highpass': 400, 'reverb_db': -20})
    song.harmony(1, 1, ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][S['root'] % 12] + 'm')
    root = S['root']

    for b in range(1, bars + 1):
        ident = section(b)
        k = b - start[ident]
        ev = {}  # (beat position, key) -> velocity, so no key is struck twice at once
        hit = lambda pos, key, vel: ev.__setitem__((round(pos, 4), key), max(vel, ev.get((round(pos, 4), key), 0)))
        beat = lambda step: 1 + step / 4
        cut = ident == 'C' and k in (2, 3)          # the kick and bass drop out: snares and hats alone
        stutter = ident == 'C' and k in (1, 5)      # beats 3-4 become re-pitched chops down the toms
        roll = b % 16 == 0 or b == bars

        if ident == 'drop':  # half time: kick on the One, snare on 3, the hats open up
            hit(1, KICK, 124)
            hit(beat(10), KICK, 104)
            hit(3, SNARE, 124)
            if k == 3:
                for i, st in enumerate((12, 13, 14, 15)):
                    hit(beat(st), TOMS[i + 1], 96 + i * 6)
            for st in range(0, 16, 4):
                hit(beat(st), OPEN if st == 8 else HAT, 88)
        else:
            chop_set = chops['B'] if ident in ('B', 'C') else chops['A']
            kicks, snares = chop_set[k % 4]
            if ident == 'intro' and k < 2:
                kicks, snares = kicks[:1], [s for s in snares if s[1] > 100]  # the bare skeleton first
            for st in kicks:
                if not cut and not (stutter and st >= 8):
                    hit(beat(st), KICK, 124 if st in (0, 8) else 110)
                    if key != 'jungle_break' and st in (0, 8, 10):
                        hit(beat(st), 'L' + str(KICK), 116)
            for st, vel in snares:
                if stutter and st >= 8:
                    continue
                if ident == 'intro' and vel < 80:
                    continue
                hit(beat(st), SNARE, vel)
                if vel >= 110 and key != 'jungle_break':
                    hit(beat(st), 'L39', 104)
            if stutter:  # re-pitched chop: the snare sliced into falling toms on beats 3 and 4
                for i, st in enumerate(range(8, 16)):
                    hit(beat(st), TOMS[i % 6] if i < 6 else SNARE, 92 + i * 4)
            # hats
            if S['hats'] == 'ride':
                for st in range(0, 16, 2):
                    if ident in ('B', 'C'):
                        hit(beat(st), RIDE, 70 if st % 4 == 0 else 56)
                    else:
                        hit(beat(st), HAT, 84 if st % 4 == 0 else 60)
            elif S['hats'] == 'sixteenths':
                for st in range(16):
                    if ident == 'intro' and st % 2:
                        continue
                    hit(beat(st), OPEN if st % 4 == 2 else HAT, 86 if st % 4 == 2 else (74 if st % 2 == 0 else 52))
            else:
                for st in range(0, 16, 2):
                    hit(beat(st), OPEN if st == 14 and k % 2 else HAT, 88 if st % 4 == 0 else 66)
            if k == 0 and ident != 'intro':
                if not S.get('cymbals'):
                    hit(1, CRASH, 116)
                elif ident in ('A', 'C'):  # crashes only where the break comes back in: after the intro and after the drop
                    hit(1, CRASH, 80)
            if roll:  # the only rolls: 32nds on beats 3 and 4
                for i, st in enumerate(range(8, 16)):
                    hit(beat(st), SNARE, 90 + i * 4)
                    hit(beat(st) + 0.125, SNARE, 84 + i * 5)
        for (pos, key_), vel in sorted(ev.items(), key=lambda kv: kv[0][0]):
            if isinstance(key_, str):
                layer.note(b, pos, int(key_[1:]), 0.25, velocity=vel)
            elif cym and key_ in (RIDE, CRASH):
                cym.note(b, pos, key_, 0.25, velocity=vel)
            else:
                kit.note(b, pos, key_, 0.125 if pos % 0.25 else 0.25, velocity=vel)

        # ── sub: one note, out in the intro and the cut-outs ──
        if ident != 'intro' and not cut:
            if ident == 'drop':
                sub.note(b, 1, root, 3.5, velocity=104)
            else:
                sub.note(b, 1, root, 1.5, velocity=104)
                sub.note(b, beat(10), root, 1, velocity=94)

        # ── one sparse texture that comes and goes ──
        if ident in ('B', 'C', 'outro') and not (ident == 'outro' and k >= 4):
            if S['texture'] == 'stab' and k % 4 == 0:
                tex.chord(b, 1, [root + 24 + t for t in S['chord']], 2.5, velocity=96)
            elif S['texture'] == 'pad' and k % 2 == 0:
                tex.chord(b, 1, [root + 24 + t for t in S['chord']], 7.6, velocity=80)
            elif S['texture'] == 'motif' and ident != 'outro':
                for st, iv in S['motif']:
                    tex.note(b, beat(st), root + 36 + iv, 0.4, velocity=100)

        # ── a reversed cymbal sucks into the drop and into section C ──
        if b in (start['drop'] - 1, start['C'] - 1):
            rev.note(b, 1, 72, 4, velocity=110)

    song.project['mix']['target_lufs'] = -12
    song.project['loop'] = {'start_bar': 0}
    song.project['association'] = {'none': 'owner brief: minimal, breakbeat-centred loops for the game Rift Riot'}
    out = HERE / ('breaks_' + key)
    out.mkdir(exist_ok=True)
    song.save(out / 'song.json')
    print('wrote', out / 'song.json')


if __name__ == '__main__':
    for k in (sys.argv[1:] or SONGS):
        write(k)
