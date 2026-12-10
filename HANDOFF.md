# Rift Riot handoff

The game was renamed from Electric Dusk to **Rift Riot** on December 9, 2026. The repository and Pages URL still use `electric-dusk`.

[Play the game](https://createthings-aj.github.io/electric-dusk/) · [Source](https://github.com/createthings-aj/electric-dusk) · [Build and deploy history](https://github.com/createthings-aj/electric-dusk/actions/workflows/pages.yml)

## Current checkpoint · December 9, 2026 (Pacific time)

The owner asked to remove redundant information and make the game more stylized and intuitive so kids can play. This pass changed only the interface in `src/shell.html`, `src/game.ts`, `src/startup.ts` and the new `src/icons.ts`. Fighters, signatures, the simulation and arena movement are unchanged; all 58 simulation checks pass.

- **Fighter select:** element tiles with icons, Speed and Toughness pips, one plain sentence per fighter, Easy / Normal / Hard rival buttons (Easy is the default and is remembered), a big **Play!** button and **Practice as [element]**. The duplicate title bar, stat line and control strip are gone; controls and settings sit behind a gear button. Air and Earth are male; Water and Fire are female (the owner confirmed this), and the fighter copy uses he/she accordingly.
- **HUD:** a score-and-timer pill, a heart health bar with an energy bar, and five ability slots (Attack, Super, Power, Shield, Surge) with key badges, cooldown sweeps, an "Energy" or "Land" reason when unavailable, Fire's two dash pips, and a Surge slot that fills and glows. The zone name and attack-name text were removed from the HUD.
- **Practice:** a centered coach card with progress dots, keycaps for the step and one short sentence, plus a "Nice!"-style cheer and chime on each completed step. Earth's shield step teaches the wall-to-ramp trick.
- **Panels:** Pause has Resume, Restart and Pick fighter, with a keycap control grid, **More moves** and **Settings**. The fighter-artwork selector was removed and the approved cel-shaded roster is always used.

Validated: Playwright Chromium and WebKit completed all six practice steps for each fighter, a real match (HUD slots, super, map and scores), pause/resume, a 1280 × 620 viewport and the WebGL-unavailable message, with no console errors. Firefox remains excluded.

**Trap fixes (follow-up the same evening, owner-approved):** a folding Earth ramp now lifts anyone standing in its path onto its surface, and fighters already overlapping a wall or ramp step can always walk out of it. Step-ups now check headroom. Earth raises a wall only where the folded ramp (1.86 m) plus a fighter's height fits under any ceiling, so walls are refused under the Freight viaduct and the low deck. Respawn points avoid ramp steps as well as walls. Across 24 bot matches, the worst time spent inside geometry fell from 3.7 s to 0.5 s; Earth raises about 15% fewer walls because the low-ceiling spots are now refused. Three regression tests were added (61 checks).

**Stuck-bot fixes (owner-approved):** bots notice a blocked push within 0.4 s instead of waiting out several decisions, then back off at an angle and hop, alternating sides; wall routes are paused briefly so steering cannot cancel the hop. A held power-move press is released for one tick when it could fire, so bots no longer lose a press that landed while the move was unavailable. A ground waypoint with no route now heads for the goal instead of the bot's own cell. Across 36 bot matches, pushes lasting over 1 s fell from 9 to 0 (worst 2.1 s to 0.6 s). Bots use power moves about 5% more often; total knockouts were about 6% lower in that sample. One regression test was added (62 checks).

**Earth footing fix (owner-approved):** Fault Stomp and Earth's Surge now need ground contact, as Shale Ridge already did and as the bots already played. A press up to 150 ms before landing still fires on touchdown through the input buffer. The Super slot shows "Land" while Earth is airborne, and Earth's practice step says to stand on the ground first. The vent-to-bridge route test now has Earth strike on the stride before the jump (63 checks).

**Water bot balance (owner-approved):** Tidal Sweep's authored windup (0.3 s) is unchanged, and so is the player's Water. A Water bot now holds still and faces its target before Tidal Sweep or Surge: 0.55 s on Easy, 0.45 s on Normal, 0.35 s on Hard (`waterStrikeSet` in `src/sim.ts`). In 36 bot matches, Water's wins (ties counted) fell from 23 to 16 and its kill/death ratio from 1.53 to 1.15. Air is now 1.31, Earth 0.89 and Fire 0.72; Fire was already the weakest. Tidal Sweep knockouts fell from 97 to 42 while Undertow Whip rose from 92 to 128. One test was added (64 checks).

**Rift Riot rename, faster load and audio (owner-requested, December 9 evening):**
- **Name and logo:** the owner's logo is `src/brand/rift-riot-logo.svg`. `build.cjs` inlines it into the lobby so it shows before any script loads, with the global icon stroke removed. The rules line uses the Barlow Condensed display font. Saved settings carry over from the old `electric-dusk-settings` key.
- **Load:** the art data moved out of the script into binary files (`src/art/breaker/*.bin`). The site build writes them as content-hashed files under `assets/` that download in parallel, while `Play.html` still embeds everything. The Water wave is repacked losslessly (`waveData.ts`, byte-identical after decoding): 5.7 MB down to 2.9 MB. The script went from 12.6 MB to 1.16 MB (360 KB gzipped). Total download is about 7.1 MB, down from 8.7 MB. In local tests, time to Play was 4.6 s → 3.7 s on software-rendered Chromium and 2.4 s → 0.7 s on WebKit.
- **Audio:** `src/audio.ts` synthesizes everything live with Web Audio, so there are no files and no licences. It has sound effects for each element (attack, super windup and release, Surge, power moves), movement, hits, hurt, block, counter, KO, being knocked out, respawn, pickups, Surge ready, UI clicks, fighter picks, match start, and win or lose. It also plays three original funk tracks that cycle in order: Riot Strut (124 BPM), Neon Hustle (130) and Turbo Groove (138). Music starts on the first click or key, ducks under menus, and has its own setting with the song name and a Next song button. `renderOffline()` renders songs or effects for previews.

## Start here

Use the GitHub repository's `main` branch as the source of truth. The public game runs locally in a desktop WebGL 2 browser with a keyboard and mouse. Fighter select leads straight into Transit Court, a 46 × 58 m arena with three bots. A fresh checkout works independently of the original development account. A contributor needs repository write access to publish updates.

With Node.js 22, clone the repository, then run:

```sh
npm ci
npm test
npm run build -- dist
python3 -m http.server 8080 --directory dist
```

Visit `http://localhost:8080/`. The build also produces a self-contained `Play.html`. A push to `main` runs the tests and deploys `dist/` to GitHub Pages.

## Current design

The owner liked the final cel-shaded roster in the full seed-30 match. Keep the distinct masks, hair, outfits, Earth's narrower face, weighted necks, and original T-pose bind rigs. The signature effects are Air's Spiral Palm, Water's breaking Tidal Sweep, Earth's Fault Stomp, and Fire's Cinder Punch. The arena's wider routes, escape behavior, wall ride, banked ice turn, wall ramp, and wall kick are established gameplay.

The latest feedback concerned a crowded pause menu and delayed attacks. Left-click or K now starts the quick elemental attack on the next simulation tick when available. Holding repeats it. Right-click or J triggers the signature. A ready player signature starts just before the authored release frame, with 45 ms of startup sampled at 90 Hz. Opponents keep the authored windup so players can see and counter them. The animation, effects, and collision still advance on the same cast clock. A 150 ms tap buffer covers presses just before attacks become available. Earth needs ground contact for its quick attack, its signature and its Surge.

Fighter select offers **Practice as [element]** for all four elements. This opens a rival-free, untimed practice session in the real arena with six prompted steps: move, sprint and jump, use the fighter's E ability, quick attack, signature, and guard. The E prompt explains Air's ride, Water's ice lane, Earth's vault, or Fire's dash and how each connects to walls and corners. Earth's quick attack prompt asks the player to land after vaulting. A completion panel can start a match or return to fighter select. Practice uses the same controls and physics as the match.

Pause puts Resume first, then Restart and Pick fighter; More moves and Settings expand independently, and More moves shows a tip for the selected fighter. Health, energy, Surge and every ability's cooldown stay visible during play as icon slots. The next useful playtest is a first-time player learning each element and then entering a match. The owner's hands-on assessment of this tutorial and control pass is pending.

## Where to work

| Concern | Files |
| --- | --- |
| Mouse/keyboard input, pause, settings and HUD | `src/game.ts`, `src/shell.html`, `src/icons.ts` |
| Attack timing, movement, bot decisions and hit detection | `src/tuning.ts`, `src/sim.ts`, `src/techniques.ts` |
| Masks, hair, skins and animation | `src/celHeads.ts`, `src/celRoster.ts`, `src/celWater.ts`, `src/artists.ts` |
| Map layout and navigation | `src/district.ts`, `src/level.ts`, `src/navigation.ts` |
| Startup, tests and publishing | `src/startup.ts`, `tests/match.ts`, `build.cjs`, `.github/workflows/pages.yml` |

The simulation suite includes per-fighter checks for next-tick quick attacks and signature release within 60 ms. For browser QA, use Chromium and Safari/WebKit. Test a brief mouse click, a held primary, both keyboard alternatives, pause/resume, a short viewport, and the WebGL-disabled message. Firefox was excluded at the owner's request.
