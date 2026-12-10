"""Rift Riot soundtrack: three fast funk battle loops, written note by note with music-skill's builder.

    MUSIC_SKILL_SCRIPTS=<music-skill>/skills/music-production/scripts \
    MUSIC_SKILL_CONFIG=~/.music-skill/local-config.studio.json python music/funk.py riot_strut

Each song is a seamless loop (bar 1 follows the last bar) of a full-band funk groove: a sampled acoustic kit
(Big Rusty Drums, CC0) doubled by drum-machine claps, a picked electric bass (Bass YR, CC0) with slapped octaves,
Surge XT horns, organ or clav stabs and a lead hook. Sections build: groove → hook → break → hook up a step → peak."""
import os
import sys
from pathlib import Path

sys.path.insert(0, os.environ['MUSIC_SKILL_SCRIPTS'])
from musiclib import blocks  # noqa: E402
from musiclib.builder import Song  # noqa: E402

HERE = Path(__file__).resolve().parent

# Kit keys (General MIDI)
KICK, SNARE, CLAP, RIM, HAT, PEDAL, OPEN, CRASH, RIDE, TOM_LO, TOM_MID, TOM_HI = 36, 38, 39, 37, 42, 44, 46, 49, 51, 41, 45, 48

SONGS = {
    'riot_strut': dict(
        title='Riot Strut', tempo=128, root=40, swing=0.54,  # E
        # (bars, chord root offset, chord tones above the root an octave up)
        prog=[(2, 0, [3, 7, 10, 14]), (2, 5, [4, 7, 10, 14])],  # Em9 → A9 vamp
        bridge=[(1, 8, [4, 7, 11]), (1, 10, [4, 7, 10]), (1, 0, [3, 7, 10]), (1, 10, [4, 7, 10])],  # C · D · Em · D
        bass=[(0, 0, 2, 118), (3, 12, 1, 104), (4, 0, 1, 70), (6, 10, 1, 100), (7, 12, 1, 112), (10, 7, 2, 104),
              (12, 0, 1, 72), (13, 10, 1, 96), (14, 12, 1, 116), (15, 7, 1, 92)],
        stab=[2, 6, 7, 11, 14], stab_len=1,
        keys_patch='organ_1', horn_patch='synth_brass_bright', lead_patch='turbo',
        hook=[(0, 0, 12, 2), (0, 2, 15, 2), (0, 4, 17, 3), (0, 7, 19, 3), (0, 10, 22, 2), (0, 12, 19, 4),
              (1, 2, 17, 2), (1, 4, 15, 2), (1, 6, 12, 6), (1, 14, 10, 2)],
    ),
    'neon_hustle': dict(
        title='Neon Hustle', tempo=132, root=43, swing=0.52,  # G
        prog=[(1, 0, [3, 7, 10, 14]), (1, 5, [4, 7, 10, 14]), (1, 3, [4, 7, 11, 14]), (1, 2, [3, 7, 10])],  # Gm9 C9 E♭maj9 Dm7
        bridge=[(1, 8, [4, 7, 11]), (1, 10, [4, 7, 10]), (1, 5, [3, 7, 10]), (1, 7, [4, 7, 10, 13])],
        bass=[(0, 0, 1, 118), (2, 12, 1, 108), (4, 0, 1, 104), (6, 12, 1, 108), (8, 0, 1, 104), (10, 12, 1, 110),
              (11, 10, 1, 90), (12, 0, 1, 104), (14, 12, 1, 114), (15, 7, 1, 96)],
        stab=[2, 6, 10, 13], stab_len=1,
        keys_patch='trance_stab', horn_patch='synth_brass_warm', lead_patch='moogy_saw', four_floor=True,
        hook=[(0, 0, 19, 2), (0, 2, 22, 1), (0, 3, 24, 3), (0, 8, 22, 2), (0, 10, 19, 2), (0, 12, 17, 4),
              (1, 0, 15, 2), (1, 3, 17, 3), (1, 6, 19, 2), (1, 8, 22, 4), (1, 13, 19, 3)],
    ),
    'turbo_groove': dict(
        title='Turbo Groove', tempo=150, root=46, swing=0.52, breaks=True, melody=False,  # the owner wanted the break, bass and chords only  # B♭
        # Darker and plainer, at the owner's request: no slap octaves or jazz extensions.
        prog=[(2, 0, [3, 7, 10]), (1, 8, [4, 7, 11]), (1, 10, [2, 7])],  # B♭m7 (2 bars) · G♭maj7 · A♭sus2
        bridge=[(2, 8, [4, 7, 11]), (2, 5, [3, 7, 10])],  # G♭maj7 · Fm7
        bass=[(0, 0, 3, 120), (3, 0, 1, 92), (6, -2, 2, 106), (8, 0, 3, 114), (11, 7, 1, 90), (12, 3, 2, 102), (14, -2, 2, 100)],
        stab=[0, 10], stab_len=4,
        keys_patch='prophet_vs', horn_patch='synth_brass_bright', lead_patch=None,
        hook=[(0, 0, 12, 1), (0, 1, 15, 1), (0, 2, 17, 2), (0, 4, 20, 2), (0, 6, 17, 1), (0, 7, 20, 3), (0, 10, 22, 2),
              (0, 12, 24, 4), (1, 0, 22, 2), (1, 2, 20, 2), (1, 4, 17, 2), (1, 6, 15, 2), (1, 8, 12, 8)],
    ),
}

# Form (bars): every song uses the same arc so the three sit together as a playlist.
FORM = [
    ('drop', 4, 'drums and bass alone, kicked off by a horn hit'),
    ('groove', 8, 'full band groove: stabs, keys, sixteenth hats'),
    ('hook', 8, 'the lead hook over the groove'),
    ('break', 4, 'the bridge chords, half-time drums, a riser into the return'),
    ('hook2', 8, 'the hook an octave up with horns doubling: the peak'),
    ('outro', 8, 'groove with a tom fill that turns straight back into bar 1'),
]


# Melody options for Turbo Groove, auditioned side by side: python music/funk.py turbo_groove:A
OPTIONS = {
    'A': dict(arp='mg_poly'),  # a sixteenth-note arpeggio on the chords
    'B': dict(lead_patch='smooth_lead',  # a slow, falling minor lead in the hooks
              hook=[(0, 0, 12, 6), (0, 6, 10, 2), (0, 8, 7, 8), (1, 0, 5, 4), (1, 4, 3, 4), (1, 8, 0, 8)]),
    'C': dict(lead_patch='notched_saws', arp='mg_poly',  # a clipped call-and-response riff, arpeggio under the peak
              hook=[(0, 0, 12, 1), (0, 3, 15, 1), (0, 6, 12, 1), (0, 8, 10, 2), (0, 11, 7, 1), (0, 14, 10, 2),
                    (1, 0, 7, 3), (1, 6, 5, 1), (1, 8, 3, 4)], arp_peak_only=True),
}


def write(key):
    key, _, option = key.partition(':')
    S = dict(SONGS[key], **OPTIONS.get(option, {}))
    bars = sum(b for _, b, _ in FORM)
    song = Song(S['title'], bars=bars, tempo=S['tempo'], meter=(4, 4), tail_seconds=6, performance={'version': 2},
                config=os.environ.get('MUSIC_SKILL_CONFIG'))
    start = {}
    at = 1
    for ident, n, intent in FORM:
        song.section(ident, n, intent=intent)
        start[ident] = at
        at += n

    def section(bar):
        return next(i for i, n, _ in FORM if start[i] <= bar < start[i] + n)

    root = S['root']
    sw = {'ratio': S['swing'], 'unit': 0.25}
    brk = S.get('breaks')
    duck = {'by': 'kit', 'keys': [KICK], 'depth_db': 5 if brk else 3, 'release_ms': 110 if brk else 140}

    kit = song.part('kit', 'drums', 'rusty 0:0', drums=True, performance={'swing': sw},
                    mix={'level_dbfs': -13 if brk else -15, 'reverb_db': -32 if brk else -22, 'space': 'room',
                         'saturate': {'drive': 0.35, 'curve': 'tanh'} if brk else 0.25,
                         **({'noise_gate': {'threshold_db': -28, 'range_db': -60, 'attack_ms': 0.5, 'release_ms': 35}} if brk else {})})
    clap = song.part('clap', 'drums', engine='drum_synth', drums=True, kit={'style': '909', 'tune': 1, 'gated_ms': 160, 'gated_db': -8},
                     mix={'level_dbfs': -19 if brk else -22, 'highpass': 40 if brk else 200, 'reverb_db': -28 if brk else -18, 'space': 'plate',
                          'saturate': 0.2 if brk else 0,
                          **({'noise_gate': {'threshold_db': -30, 'range_db': -60, 'attack_ms': 0.5, 'release_ms': 40}} if brk else {})})
    bass = song.part('bass', 'bass', 'bass_pick 0:0', keys=(26, 46), performance={'swing': sw},
                     mix={'level_dbfs': -19, 'highpass': 30, 'reverb_db': None, 'saturate': 0.35, 'duck': duck})
    slap = song.part('slap', 'bass', engine='surge', surge={'preset': 'fm_slap'}, keys=(36, 72), performance={'swing': sw},
                     mix={'level_dbfs': -22, 'highpass': 90, 'reverb_db': None, 'saturate': 0.3, 'duck': duck})
    sub = song.part('sub', 'bass', engine='synth', synth={'preset': 'sub_bass'}, keys=(24, 52),
                    mix={'level_dbfs': -24, 'lowpass': 140, 'reverb_db': None, 'duck': duck})
    keys = song.part('keys', 'rhythm', engine='surge', surge={'preset': S['keys_patch']}, keys=(48, 84), performance={'swing': sw},
                     mix={'level_dbfs': -27 if brk else -24, 'highpass': 180, 'reverb_db': -20, 'pan': -0.3, 'duck': duck})
    horns = song.part('horns', 'rhythm', engine='surge', surge={'preset': S['horn_patch']}, keys=(48, 88), performance={'swing': sw},
                      mix={'level_dbfs': -21, 'highpass': 160, 'reverb_db': -17, 'pan': 0.25, 'saturate': 0.2,
                           'delay': {'beats': 0.75, 'feedback': 0.22, 'send_db': -22, 'ping_pong': True, 'highpass': 600}})
    unison = song.part('unison', 'countermelody', engine='surge', surge={'preset': S['horn_patch']}, keys=(48, 88), performance={'swing': sw},
                       mix={'level_dbfs': -23, 'highpass': 200, 'reverb_db': -17, 'pan': -0.25, 'saturate': 0.2})
    lead = None if not S['lead_patch'] else song.part('lead', 'melody', engine='surge', surge={'preset': S['lead_patch']}, keys=(52, 96), performance={'swing': sw},
                     mix={'level_dbfs': -16, 'highpass': 220, 'reverb_db': -17, 'saturate': 0.15,
                          'delay': {'beats': 0.75, 'feedback': 0.3, 'send_db': -17, 'ping_pong': True, 'highpass': 500, 'lowpass': 7000}})
    arp = None if not S.get('arp') else song.part('arp', 'countermelody', engine='surge', surge={'preset': S['arp']}, keys=(48, 88),
                    performance={'swing': sw}, mix={'level_dbfs': -25, 'highpass': 300, 'reverb_db': -18, 'pan': 0.3, 'duck': duck,
                    'delay': {'beats': 0.75, 'feedback': 0.25, 'send_db': -20, 'ping_pong': True, 'highpass': 600}})
    riser = song.part('riser', 'effect', engine='synth', synth={'preset': 'noise_riser'}, keys=(48, 84),
                      mix={'level_dbfs': -16, 'level_mode': 'peak', 'highpass': 250, 'reverb_db': -18})

    # ── harmony, written once ──
    def chords_for(ident):
        return S['bridge'] if ident == 'break' else S['prog']
    for ident, n, _ in FORM:
        prog = chords_for(ident)
        b = 0
        while b < n:
            for length, off, tones in prog:
                if b >= n:
                    break
                name = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][(root + off) % 12]
                q = {(3, 7, 10, 14): 'm9', (4, 7, 10, 14): '9', (4, 7, 11, 14): 'maj9', (3, 7, 10): 'm7', (4, 7, 11): 'maj7',
                     (4, 7, 10): '7', (4, 7, 10, 13): '7b9', (2, 7): 'sus2'}[tuple(tones)]
                song.harmony(start[ident] + b, 1, name + q)
                b += length

    def chord_at(bar):
        ident = section(bar)
        prog = chords_for(ident)
        b = (bar - start[ident]) % sum(l for l, _, _ in prog)
        for length, off, tones in prog:
            if b < length:
                return off, tones
            b -= length

    beat = lambda step: 1 + step / 4  # 16th step (0–15) → beat

    # Hardcore breaks: a four-bar chopped break (kicks, snares, ghost snares as (step, velocity)),
    # a drum-machine kick and clap layered under the kit, rolls into every section.
    # Modelled on the feel of the classic 'Think' break (a pattern only, played on our own kit):
    # kick on the One and pushed off-beats, hard 2 and 4, ghost snares around the backbeat.
    BREAK = [
        ([0, 6, 10], [(4, 124), (7, 56), (12, 122), (15, 58)]),
        ([0, 3, 10], [(4, 124), (9, 60), (12, 122), (14, 64)]),
        ([0, 6, 10], [(4, 124), (7, 56), (12, 122), (15, 58)]),
        ([0, 3, 10, 11], [(4, 124), (9, 60), (12, 120), (13, 70), (15, 96)]),
    ]

    def breakbeat(bar, ident, in_sec, last, full, peak):
        if ident == 'break':  # half-time stomp, then a snare roll that doubles up into the drop
            if in_sec < 3:
                kit.note(bar, 1, KICK, 0.25, velocity=124)
                clap.note(bar, 1, KICK, 0.25, velocity=120)
                kit.note(bar, beat(10), KICK, 0.25, velocity=110)
                kit.note(bar, 3, SNARE, 0.25, velocity=124)
                clap.note(bar, 3, CLAP, 0.25, velocity=120)
                for st in range(0, 16, 2):
                    kit.note(bar, beat(st), HAT, 0.25, velocity=74 + 20 * (st % 4 == 0))
            else:
                for i, st in enumerate(range(0, 8, 2)):
                    kit.note(bar, beat(st), SNARE, 0.25, velocity=72 + i * 6)
                for i, st in enumerate(range(8, 16)):
                    kit.note(bar, beat(st), SNARE, 0.125, velocity=94 + i * 4)
                    kit.note(bar, beat(st) + 0.125, SNARE, 0.125, velocity=90 + i * 4)
            return
        kicks, snares = BREAK[in_sec % 4]
        busy = full or ident == 'drop'
        for st in kicks:
            kit.note(bar, beat(st), KICK, 0.25, velocity=126 if st in (0, 10) else 112)
            if st in (0, 2, 10):
                clap.note(bar, beat(st), KICK, 0.25, velocity=122 if st == 0 else 108)
        for st, vel in snares:
            if vel < 80 and not busy:
                continue
            kit.note(bar, beat(st), SNARE, 0.25, velocity=min(127, vel + (4 if peak else 0)))
            if vel >= 110:
                clap.note(bar, beat(st), CLAP, 0.25, velocity=118)
        # hats: 16ths with accents and an open hat lifting into beat 4; a ride on top at the peak
        for st in range(0, 16, 2):  # tight 8th hats, an open hat into beat 4 every other bar
            if st == 14 and in_sec % 2:
                kit.note(bar, beat(st), OPEN, 0.25, velocity=84)
            else:
                kit.note(bar, beat(st), HAT, 0.25, velocity=(92 if st % 4 == 0 else 70) if busy else 66)
        if in_sec % 4 == 0:
            kit.note(bar, 1, CRASH, 2, velocity=124 if in_sec == 0 else 108)
        if last and (bar % 16 == 0 or bar == bars):  # a 32nd-note roll every 16 bars and back into bar 1
            fill = [SNARE, SNARE, TOM_HI, TOM_HI, TOM_MID, TOM_MID, TOM_LO, SNARE]
            for i, st in enumerate(range(8, 16)):
                kit.note(bar, beat(st), fill[i], 0.125, velocity=96 + i * 4)
                kit.note(bar, beat(st) + 0.125, SNARE, 0.125, velocity=88 + i * 5)

    for bar in range(1, bars + 1):
        ident = section(bar)
        in_sec = bar - start[ident]
        last = in_sec == dict((i, n) for i, n, _ in FORM)[ident] - 1
        off, tones = chord_at(bar)
        full = ident in ('groove', 'hook', 'hook2', 'outro')
        peak = ident == 'hook2'

        # ── drums ──
        if brk:
            breakbeat(bar, ident, in_sec, last, full, peak)
        elif ident == 'break':
            for st in (0, 10):
                kit.note(bar, beat(st), KICK, 0.25, velocity=112)
            clap.note(bar, 3, CLAP, 0.25, velocity=118)
            kit.note(bar, 3, SNARE, 0.25, velocity=120)
            for st in range(0, 16, 4):
                kit.note(bar, beat(st), HAT, 0.25, velocity=70)
            if in_sec == 3:
                for i, st in enumerate(range(8, 16)):
                    kit.note(bar, beat(st), SNARE, 0.25, velocity=70 + i * 7)
        else:
            if S.get('four_floor'):
                kicks = [0, 4, 8, 12] + ([14] if in_sec % 2 else [])
            else:
                kicks = [0, 3, 7, 10] + ([13] if in_sec % 2 else [15])
            for st in kicks:
                kit.note(bar, beat(st), KICK, 0.25, velocity=124 if st % 4 == 0 else 108)
            for st in (4, 12):
                kit.note(bar, beat(st), SNARE, 0.25, velocity=124 if peak else 118)
                clap.note(bar, beat(st), CLAP, 0.25, velocity=120 if full else 96)
            # ghost notes between the backbeats
            for st in (7, 9, 15):
                if full:
                    kit.note(bar, beat(st), SNARE, 0.25, velocity=46)
            hat_steps = range(16) if (full or ident == 'drop') else range(0, 16, 2)
            for st in hat_steps:
                if S.get('four_floor') and st % 4 == 2:
                    kit.note(bar, beat(st), OPEN, 0.25, velocity=96)
                elif st % 8 != 6 or S.get('four_floor'):
                    kit.note(bar, beat(st), HAT, 0.25, velocity=[104, 62, 84, 66][st % 4])
                else:
                    kit.note(bar, beat(st), OPEN, 0.25, velocity=92)
            if in_sec == 0:
                kit.note(bar, 1, CRASH, 2, velocity=118 if peak or ident == 'drop' else 104)
            if last and ident == 'outro':  # tom fill that lands on bar 1
                for i, (st, t) in enumerate([(8, TOM_HI), (9, TOM_HI), (10, TOM_MID), (11, TOM_MID), (12, TOM_LO), (13, TOM_LO), (14, SNARE), (15, SNARE)]):
                    kit.note(bar, beat(st), t, 0.25, velocity=96 + i * 4)
            elif last and ident in ('groove', 'hook'):
                for i, st in enumerate((13, 14, 15)):
                    kit.note(bar, beat(st), SNARE, 0.25, velocity=84 + i * 14)

        # ── bass: the riff on the chord root, octave slaps, a fall into each section ──
        broot = root + off
        sp = broot
        while sp > 39:
            sp -= 12
        while sp < 24:
            sp += 12
        if ident == 'break':
            for st, ln in ((0, 6), (10, 2), (12, 4)):
                p = broot
                while p > 46:
                    p -= 12
                bass.note(bar, beat(st), p, ln / 4, velocity=112)
            sub.note(bar, 1, sp, 4, velocity=100)
        else:
            for st, iv, ln, vel in S['bass']:
                p = broot + iv
                if iv >= 12:  # the slapped octave pops on the FM slap, the sampled bass plays the root under it
                    q = p
                    while q > 60:
                        q -= 12
                    while q < 40:
                        q += 12
                    slap.note(bar, beat(st), q, ln / 4 * 0.6, velocity=min(127, vel + 4))
                while p > 46:
                    p -= 12
                while p < 26:
                    p += 12
                bass.note(bar, beat(st), p, ln / 4 * 0.85, velocity=min(127, vel + (6 if peak else 0)))
            sub.note(bar, 1, sp, 1.5, velocity=96)
            sub.note(bar, beat(10), sp, 1, velocity=88)

        # ── stabs: keys on the off-beat pattern, horns on the One and the pushes ──
        voicing = [root + off + 12 + t for t in tones]
        voicing = [p - 12 if p > 82 else p for p in voicing]
        if ident != 'drop':
            for st in S['stab']:
                keys.chord(bar, beat(st), voicing, 0.25 * S['stab_len'], velocity=92 if full else 80)
        horny = S.get('melody', True)
        if horny and full and (in_sec % 2 == 0 or peak):
            hv = sorted(p + 12 if p + 12 <= 86 else p for p in voicing[:3])
            horns.chord(bar, 1, hv, 0.5, velocity=112)
            horns.chord(bar, beat(6), hv, 0.25, velocity=100)
            horns.chord(bar, beat(10), hv, 0.5, velocity=106)
        if horny and ident == 'drop' and in_sec == 0:
            horns.chord(bar, 1, sorted(p + 12 if p + 12 <= 86 else p for p in voicing[:3]), 1, velocity=124)

        # ── arpeggio: up and down the chord in sixteenths ──
        if arp and ident in ('groove', 'hook', 'hook2', 'outro') and (peak or not S.get('arp_peak_only')):
            tones_up = sorted(voicing) + [sorted(voicing)[0] + 12]
            order = list(range(len(tones_up))) + list(range(len(tones_up) - 2, 0, -1))
            for st in range(16):
                p = tones_up[order[st % len(order)]] + (12 if peak else 0)
                while p > 86:
                    p -= 12
                arp.note(bar, beat(st), p, 0.2, velocity=(96 if st % 4 == 0 else 74) + (8 if peak else 0))

        # ── lead hook (two bars, played four times per hook section) ──
        if ident in ('hook', 'hook2'):
            half = in_sec % 2
            shift = 12 if peak and in_sec >= 4 else 0
            for hb, st, iv, ln in S['hook']:
                if hb == half:
                    p = root + 12 + iv + shift
                    while p > 96:
                        p -= 12
                    if S['lead_patch']:
                        lead.note(bar, beat(st), p, ln / 4 * 0.9, velocity=110 if peak else 102)
                    if peak and horny:
                        unison.note(bar, beat(st), p - 12 if p - 12 >= 48 else p, ln / 4 * 0.8, velocity=96)

        # ── riser into the second hook ──
        if ident == 'break' and in_sec == 2:
            riser.note(bar, 1, 72, 8, velocity=110)

    song.project['mix']['target_lufs'] = -12
    song.project['loop'] = {'start_bar': 0}
    song.project['style'] = {'primary': 'jazz/funk'}
    song.project['association'] = {'none': 'the owner set the brief: three intense, fast funk battle loops for the game Rift Riot'}
    out = HERE / (key + ('_' + option if option else ''))
    out.mkdir(exist_ok=True)
    song.save(out / 'song.json')
    print('wrote', out / 'song.json', bars, 'bars')


if __name__ == '__main__':
    for k in (sys.argv[1:] or SONGS):
        write(k)
