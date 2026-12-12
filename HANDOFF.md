# Rift Riot handoff

The game was renamed from Electric Dusk to **Rift Riot** on December 9, 2026. The repository and Pages URL still use `electric-dusk`.

[Play the game](https://createthings-aj.github.io/electric-dusk/) · [Source](https://github.com/createthings-aj/electric-dusk) · [Build and deploy history](https://github.com/createthings-aj/electric-dusk/actions/workflows/pages.yml)

## Current checkpoint · December 10, 2026, 12:40 PM (Pacific time) · audit Milestone 2, part 1 live

Live at riftriot.online (Worker version b6157202), commit d0e88cf. Done: plan items 2.1, 2.3 and 2.7, plus part of 2.8.

- **Spring bones** (`src/springBones.ts`):
  - Moving pieces: Air's scarf, Water's hair chain (Hair, Puff1, Puff2), and Fire's hair and sash.
  - They run on damped springs (Hz, damping, a trail angle at 8 m/s, and a soft limit), each about its own attachment point.
  - Ribbons (`tip: true`) aim by their far tip and hinge only about the body's left-right axis. The scarf curls to both sides of the body, so letting it twist threw one end through the face.
  - Rest pose is the equilibrium, and the springs write only to those secondary bones, after everything else.
- **Follow-through** (`followThrough` in `artists.ts`):
  - The chest leans into acceleration and back when braking. Negative X tips this rig's chest forward.
  - The body rolls into turns. Lean and roll are each capped at about 8° and scaled by `recover`, so they vanish during signature clips.
  - Rivals squash up to 6% on landing.
  - Not done: the head trailing turns.
- **Menu and HUD motion** (Sonnet, reviewed by Opus):
  - Fades between screens, a KO!/"Knocked out" banner, a damage arc toward the attacker, sliding feed entries and staggered results.
  - Calmer camera and reduced motion turn these down.
  - A knockout by the map now shows "Knocked out" rather than "KO!".
  - Map select hides instantly, because `online.ts` owns it.
- **Garbage (2.8, partial):** Water's 65 baked wave frames are decoded while the menu is idle (`wavePrep`) instead of on the first Tidal Sweep. Profiling showed the remaining garbage (about 17–33 MB/s) comes mostly from the sim's `move`. That is left alone under the movement rule unless the golden replay proves a rewrite identical.
- **Validated:**
  - 74 checks pass, and the golden replay is unchanged.
  - `poses.cjs` shows no signature change in Chromium or WebKit. Sprint and jump move 4–6 cm from the intended lean and squash.
  - Real match: 60 fps; worst frame 67 ms (Chromium) and 73 ms (WebKit). No errors.
  - The KO! banner path was checked by reading the code, not triggered in play.
- **Next, needing the owner's eye:** 2.2 (new ribbon and cord bones, a rig change), 2.5 (toon shading v2, colour shifts on approved heads) and 2.6 (clipping pass in garments). Then 2.4 (more VFX emitters) and Milestone 3 (netcode).

## Earlier checkpoint · December 10, 2026, 1:00 PM (Pacific time) · audit Milestone 1 live

The owner approved `docs/audit/AUDIT-PLAN.md`. Phones get a "Grab a keyboard!" screen instead of touch controls. Live at riftriot.online (Worker version 7ac2cb6b), commits b272d2e and 7997cdb.

- **Safety net:** `npm test` now includes a golden replay (`tests/golden-replay.json`). It hashes a seeded four-bot match on each map tick by tick against the approved build fec7985, so any change to movement or move timing fails. Rerecord it only for an approved gameplay change: `GOLDEN_WRITE=$PWD/tests/golden-replay.json npm test`. `node tools/audit/poses.cjs` compares bone poses through each fighter's signature, sprint, jump, guard and attack in Chromium and WebKit (`tools/audit/README.md`). `?lag=N` delays online messages for testing.
- **Hit feel:**
  - On a hit, fighters flash toward the attacker's element colour. The old emissive flash never ran on the cel material.
  - A knockout pops white for 0.36 s and shrinks into element shards instead of vanishing. Shards are pooled and instanced (`src/vfx.ts`).
  - The camera shakes on impacts: rotation only, view only, turned off by Calmer camera.
  - The renderer drives all of this from what it sees, never from the sim.
- **Look:** fighter ink keeps at least about 1.7 px at any distance and follows welded normals (`celSculpt.ts`). Shaders warm up before the first match. Fighters breathe and shift weight while standing still.
- **UI:**
  - Health and energy bars update every frame, and a damage chip trails the health bar.
  - Ability slots pop when used, and the keycaps are 12.5 px.
  - The Menu button sits above the nameplates, and the lobby fits at 1280×720.
  - Touch-only devices see `#phone-gate`; `?nogate` skips it.
- **Validated:**
  - 74 checks pass, and the golden replay is unchanged on all four maps.
  - Signature poses are within 1 mm of the approved build in both engines. Jump and guard differ by 2–3 mm in their first frames while the idle breathing eases out.
  - Real match: 60 fps in both engines. The worst stall went from 267 ms to 183 ms in Chromium and is 70 ms in WebKit. No console errors.
- **Next:** Milestone 2 in the plan (spring bones for scarf, hair and sash; lean and foot planting; snapshot smoothing and size).

## Earlier checkpoint · December 9, 2026 (Pacific time)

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

**Intense audio pass and menu button (owner-requested, December 9 evening):**
- **Songs:** the three tracks are now written note by note with the MIT [music-skill](https://github.com/owoevan-dev/music-skill) (v0.14.0, cloned to `~/Developer/music-skill`, setup in `~/.music-skill/`). They play on CC0 Big Rusty Drums, the CC0 Bass YR picked bass, Surge XT horns, keys, slap and lead, with a sidechained sub. Each is a 40-bar seamless loop: drop → groove → hook → break → hook an octave up with horns → outro fill. Riot Strut runs at 128 BPM in E, Neon Hustle at 132 BPM in G with four on the floor, and Turbo Groove at 150 BPM in B♭, rebuilt as hardcore breaks with tight gated drums, 8th hats, no lead synth. It uses a Think-style break pattern, a dark B♭m7–G♭maj7–A♭sus2 progression on held prophet_vs chords and a plain low bassline (the owner found the funk bass and chords cheesy), and has no horns, hook melody or vocals; the owner removed them. `music/vox_chops.py` (CC0 woo/yeah chops) is kept but unused at the owner's request: a chopped four-bar break, a 909 kick and clap layered under the kit, 32nd-note rolls into each section, and the drums pushed forward. The owner approved the element SFX. They are mastered to −12 LUFS and stream from `src/sound/music/*.mp3` (about 1.2 MB each), playing in order. Source: `music/funk.py`, rebuilt with `MUSIC_SKILL_SCRIPTS=… MUSIC_SKILL_CONFIG=~/.music-skill/local-config.studio.json ~/.music-skill/.venv/bin/python music/funk.py`, then `studio.py render music/<song>/song.json --output <dir>`. Encode `loop.wav` to 128 kbps MP3.
- **Element sounds:** 13 sounds in `src/sound/sfx/`, cut and layered from CC0 Freesound recordings (credits in `src/sound/CREDITS.md`). Each element has an attack, a dash and a super, plus Earth's wall. They load after the first click or key; the synth versions play until they arrive. Supers and Surge add a synth sub-bass hit. The owner's `PJSAM.ISO` is Pajama Sam (copyrighted) and was not used; nor were the unlicensed local foley packs.
- **Menu:** a **Menu (Esc)** button at the top left of the HUD opens Pause. The pause and result screens' exit button is now **Main menu**.


## Maps, map events and readable pickups (December 9 night)
- `src/maps/`: `types.ts` (the MapDef type), `build.ts` (masses, stairs with 0.2 m risers, perimeter), `lastTrainDepot.ts`, `monsoonMarket.ts`, `broadcastPeak.ts` and `index.ts` (the `maps` list). Signal Works is now a MapDef in `src/level.ts` (`signalWorks`).
- `level.ts` holds the active map as live bindings (`solids`, `spawns`, `supplies`, `pads`, `sideSteps`, `bounds`, `map`), switched between matches with `useMap()`. The nav grid rebuilds per map; bot approach routes come from each map.
- `sim.ts`: `Match.mapState` and `mapEvent()`. Depot has the Express (a 45 s train with a horn 3 s ahead; 45 damage and a hit away from the track). Market has the Surge Tide (60 s period, 15 s flood: Water ×1.22 speed, the others ×0.7). Peak has Prime Time (2:00–1:40 and 1:00–0:40: the spotlight builds Surge and energy). `hazard()` credits a KO to the last rival to hit the victim within 4 s, otherwise the feed names the hazard. Bots step off the tracks when the horn sounds.
- Art in `src/art/strike/arenas.ts`, built lazily per map from its masses (`kit` tools exported from `court.ts`, where Signal Works is now `signalGroup`). The sky, fog and background change per map. Set pieces: the train, floodwater sheets with rain, the spotlight shaft.
- Lobby has an **Arena** picker (saved in settings `map`). Practice always uses Signal Works. Tab's site plan rebuilds per map.
- Pickups were redesigned after the owner said the "diamond thing" was vague: a white medkit (Health), a mint battery (Energy), and Overdrive (the old "charge": a gold bolt in rings under a light beam). Each has a floating name tag within 16 m. Pause → Pickups explains them.
- Tests: 71 sim checks, including per-map placement, a bot match with the event running on each map, and Express KO credit.

## Soundtrack: Underpass, Static, Dead Signal (December 9 late)
- The owner approved v4 of three dark 170 BPM jungle tracks, which replace Riot Strut, Neon Hustle and Turbo Groove (those are still in git history and `music/funk.py`).
- Generator: `music/neu_jungle.py <pack dir> <out dir> [track ...]`. It arranges samples from Rhythm Lab's free "Neu Jungle Vol.2" demo pack. The samples are not in the repo; keep the unzipped pack locally to re-render. Credits are in `src/sound/CREDITS.md`.
- Owner direction, in order:
  - Minimal, break-focused, jungle.
  - Not too gated.
  - Quiet rides and crashes.
  - Sidechain the bass under the drums.
  - No drone pads.
  - The bass must switch up, not loop.
  - Stay low: nothing above the root, falling fills.
  - Use the held sub (heard at about 50 s in Underpass) often as a counter-bass.
- The bass sections use `low_bass()` with these patterns:
  - the song's main lines;
  - `hold`, a long sub;
  - `counter`, a sub counter-line under sparse reese hits;
  - `fall`, a falling fill;
  - rests.
- Licence: Rhythm Lab's FAQ says its samples are royalty-free to use anywhere, except a few packs it doesn't name. No demo-specific terms were found. The owner chose to ship.
- The owner asked to copy the demo song in Rhythm Lab's video. That was declined because it is their composition; these are original arrangements instead.


## Map select and online lobby (December 9 late)
- **Play** now opens a full-screen map select with a picture of each arena (`src/maps/shots/*.jpg`). Clicking one starts the solo match, and the choice is saved as `settings.map`. The old Arena row is gone. To retake the pictures, run a build with `?mapshots` and call `riftShot(id, from, to, fov)`, which `ArenaView.shot()` renders.
- **Play online** (`src/online.ts`) offers:
  - Quick match.
  - Create a private room: a 5-character code plus an invite link, `#room=CODE`.
  - Join with a code.
- Rooms hold 4 players. Open seats are shown as bot seats, and the first player is the host. Everyone can vote for a map with the same picture cards:
  - Private rooms: the host starts a 15 s vote.
  - Quick match: the vote starts by itself at 2 players.
  - The vote closes early once everyone has voted. Ties are broken at random, and with no votes a random map wins.
  - After the vote, players can play the chosen map against bots, and the host can go back to the room.
- **Online matches themselves are not built yet**; that is phase 1–2 of `docs/multiplayer-plan.md`.
- **Server:** `server/`, a Cloudflare Worker running two Durable Objects that use SQLite storage, which the Workers Free plan allows:
  - `Room`: one per code, using the WebSocket hibernation API, with an alarm for the vote timer.
  - `Matchmaker`: a single instance that tracks open quick-match rooms.
  - The protocol is in `src/net/protocol.ts`, shared with the client and covered by `npm test`.
- **Local run:** `cd server && npm install && npm run dev` serves on :8787. Open the game with `?server=http://127.0.0.1:8787`.
- **Deploying:** the owner runs `cd server && npx wrangler login && npx wrangler deploy`. Then set `LOBBY_SERVER` in `src/net/config.ts` to the printed workers.dev URL and push. Until then, Play online says online play isn't switched on yet.

## Real online matches (December 9, night)

- **Where it lives:** riftriot.online, served by the Cloudflare Worker `riftriot` (`server/`). It also serves the game files. Deploy with `cd server && npm run deploy`. rancid.tv is not touched.
- **Access:** the account has an "All Workers" Access app limited to account members. A "Rift Riot" app (Worker riftriot, plus riftriot.online and *.riftriot.online) uses the shared Bypass policy "Make this Worker public", so the site is public. Live checks passed on Dec 9.
- **How a fight runs:**
  - After the vote, the Room Durable Object counts down 4 s, then runs `src/sim.ts` itself at 90 ticks a second.
  - Each element is played by one person; the server moves a taken pick to the first free element. Empty seats are bots on Normal.
  - Browsers send packed inputs (`[seq, x, z, buttons, yaw, pitch]`). The server sends a whole-match snapshot every 5 ticks (about 13 KB each, roughly 240 KB/s per player) plus the events since the last one.
  - The browser runs its own copy for instant movement. On each snapshot it loads the server state (`src/net/snapshot.ts` keeps object links and -0) and replays the inputs the server hasn't used yet.
  - Facing is taken from the server at the start and after a respawn.
  - Leavers become bots, and so does anyone whose inputs stop for 3 s (a dropped connection may never close); rejoining (same browser) takes the fighter back. The match ends on the server, then everyone returns to the room for another vote.
- **Sim changes:** `humans`/`inputs`/`isHuman()` replace the six player-only checks. Player -1 (server) gives the map start to a random seat. Navigation grids are cached per map.
- **Tests:** `npm test` has 73 checks, including a snapshot reload test on all four maps. Browser checks (Chromium host plus WebKit guest, against `wrangler dev`) cover: start, separate elements, movement seen by the other player, positions agreeing, the clock running while paused, leaving becoming a bot, a full match to the results with matching boards, and back to the room for a second fight.
- **Test hook:** `?nettest` exposes `window.riftNet()`.

## Character restyle (December 9, late night)

Original stylized look for all four fighters, worked from the owner's reference images and `docs/art/style-brief.md` (no outside game assets used). Moves, rigs, hitboxes and signatures are unchanged.

- `src/celSculpt.ts`: harder facets (`FACET` .2, 6-sided minimum lofts, low-poly spheres and tubes), shader patterns (`setPattern`: wind, ripple, strata, flames), `setZone` (oversized fists and shoes, ~1.5x) and `setWarp` (reshapes whole garments without touching the skeleton).
- `src/celRoster.ts` / `src/celWater.ts`: slimmer waists and midriffs, flared and raked trouser hems, oversized tops per fighter (Air wide shell and puffed sleeves, Water opened bell sleeves, Earth hunched puffer, Fire boxy cropped racer with a popped collar).
- `src/celHeads.ts`: heads ~10% smaller with a blended neck; headgear moved here (Air goggles, Water raked band with fin, Earth slab headphones with boom mic, Fire ember headband with tails); flame crest ponytail for Fire, swept locks for Air, cuffed buns for Water.
- Eyes: `EYES` table holds the 10 reviewed styles (`docs/art/eye-options.png`); the game uses `EYE=4`, "Element glow", enlarged (solid element-coloured iris, highlight, liner wing). A rounder variant was tried and rejected.
- Renders: `docs/art/roster-stylized-v4.png`, `heads-stylized.png`, `eyes-glow.png`.

## Approved heads (December 10)

AJ approved a new head set, delivered as `Rift-Riot-Claude-Handoff.zip` (patch against 1811d16). It replaces the Element glow heads for Air, Water and Fire; Earth keeps its amber glow eyes under a brow rail.

- Air: round navy beanie, flared side and nape spikes, ivory nose bandage, defined chin, raised teal collar with an offset zipper (`celRoster.ts`).
- Water: asymmetric buns, turquoise stripe on the viewer's left, blue on the right.
- Earth: visible amber eyes over the respirator.
- Fire: split orange-and-black bob, narrower head.
- Verified in real matches in WebKit and Chromium against the package's `Approved roster.html` (front and profile): `docs/art/heads-approved-*.png`. The `EYES` table stays in `celHeads.ts`.

## Milestone 2 part 2 (2026-12-10, commit 51d5e3d, deployed)
- Gloves (src/celGloves.ts): blocky snowboard gloves, per-fighter vibrant palettes (Air mint, Water violet, Earth lime, Fire flare yellow).
- Air's chest harness rebuilt as flat straps following the shell, crossing at a centred buckle.
- Toon shading v2 (celSculpt): per-panel normals, horizon-tinted rim light (celRim, set in court.ts look()).
- Spring bones: hems for all four, Water's face locks, Fire's bob; rebuilt in setArtwork. New celSculpt addBone/setHang.
- Checks: npm test 74 pass, golden replay unchanged, poses.cjs signatures unchanged (Chromium + WebKit), real.cjs 60 fps both engines, no console errors.
- Evidence: docs/audit/evidence/m2-part2/.
- Not done: clipping pass on garments (2.6). Open question for owner: world shadows imply a light direction opposite to the fighters' light (.40,.80,.50).

## Milestone 2 part 3: clipping pass (2026-12-10, deployed)
- Air's jacket front decluttered: thinner, sparser wind streaks; removed the diagonal storm zipper, its wind flap and pull, and the grey shoulder piping. The harness X is now the one strong chest shape.
- New tool tools/audit/clips.cjs: close front-quarter and side views of each fighter in 12 poses.
- Fixed: Air's hanging belt strap now rides the right thigh (it poked through the trousers in sprint and slide). Water's bell sleeves flare less below the arm, so they no longer cut into her thighs and hips.
- Earth and Fire: no visible garment clipping found at close range.
- Checks: npm test 74 pass, golden replay and signature poses unchanged (Chromium + WebKit), 60 fps in both engines, no console errors.
- Evidence: docs/audit/evidence/m2-part3/.
- Still open for the owner: world shadow light direction vs the fighters' light.

## Wrists kept anatomical (2026-12-10, deployed)
- Owner: hands sometimes looked reversed or over-turned. tools/audit/joints.cjs measured it: hands spun up to ~177 deg about the forearm (Earth signature, Water and Air Surge) and tilted sideways up to 38 deg.
- Fix: src/wrists.ts runs after the finished pose, before spring bones. It keeps forearm turn within 110 deg supination / 25 deg pronation, wrist bend within 70 ext / 75 flex, and tilt within 22 radial / 30 ulnar. It only turns the Hand bone, so wrist positions, arms and hand paths are unchanged.
- After: every hand in every move is inside those limits (Chromium and WebKit). Knees bend only backward, within range.
- Not changed: some elbows bend out of their hinge plane in signature/Surge poses (e.g. Fire's left arm in the signature). Fixing that would reshape approved signature arm poses; it's the owner's call.
- Checks: npm test 74 pass, golden replay and signature poses unchanged, 60 fps both engines.

## Elbows as true hinges (2026-12-10, owner approved, deployed)
- src/elbows.ts runs after the finished pose, before the wrist limits. When an elbow bends sideways or backward, it re-solves the arm: the elbow swings around the shoulder-to-wrist line and the upper arm rolls until the bend lies in the hinge plane, picking the solution closest to the animated arm. The forearm keeps its own animated turn; the hand keeps its exact world position and orientation.
- Result (tools/audit/joints.cjs, both engines): sideways elbow bend 0-2 deg everywhere (was up to 86), no backward bends. Shoulders, wrists and every other bone are unchanged; only elbow positions move (up to 30 cm at the most twisted signature frames).
- Guard G4 baseline (tools/audit/golden-poses.json) re-recorded at this build with owner approval; it now also absorbs the approved Milestone 2 sprint lean and jump squash. poses.cjs lists elbow movement separately and still fails on any signature change.
- Known and left: elbow flex reaches 150-161 deg in Earth's and Fire's guard (in-plane, but past a real elbow's ~150). Limiting it would move the hands.
- Evidence: docs/audit/evidence/m2-part3/elbows-*-signature.jpg (before/after strips).

## 2.4 VFX library: motion effects (2026-12-10, deployed)
- src/vfx.ts gains particleField: pooled, instanced, one draw call per shape, fixed arrays, nothing allocated per frame; pops in, holds, shrinks away.
- Wired in artists.ts (motionFx and the pickup loop), from state the renderer already reads (render only):
  - landing dust ring, scaled by landing load (all fighters);
  - slide dust kicked up behind the feet (all fighters);
  - element-coloured streaks on dash start and during wall ride / banked glide (rivals only, off with Reduced motion);
  - slow sparkle rising over pickups that are ready (off with Reduced motion).
- Draw calls +3. Checks: npm test 74 pass, golden replay unchanged, poses within 1 mm (Chromium and WebKit), sim files untouched, allocation unchanged (20.1 MB/s), frame times in the usual range, no console errors.
- Not done from 2.4: ambient motes per arena (no per-arena look file exists yet). Next in the plan: 2.8 render-side garbage, then Milestone 3.

## New Air and Water heads from the Profile Studio (2026-12-10, owner supplied, deployed)
- The owner tuned both heads in the Profile Studio (~/Documents/Codex/2026-12-09/giv/work/rift-heads) and exported rift-riot-head-proportions.json (format v2; copy in docs/audit/evidence/heads-2026-12-10/).
- src/headProportions.ts is the studio's module (same linear offsets) plus approvedShapes with the owner's values. celHeads.ts gains the studio's region markers; celSculpt.ts gains markHeadRegion and shapeHead, which reshape the head before finish(), so panel normals and outlines follow the new shape.
- To retune: open the studio, load the JSON, adjust, export, and replace approvedShapes in src/headProportions.ts.
- Checks: npm test 74 pass, poses unchanged, no console errors.

## 2.8 Render-side garbage (2026-12-10, deployed)
- New tools/audit/alloc.cjs profiles garbage by function. Before: 29.3 MB per game second in the harness, with three.js shader look-ups (getParameters and related) at about 2.8 MB/s.
- Causes and fixes:
  - Transparent two-sided materials (the Overdrive beam, the Prime Time shaft and the signature effect meshes in art/refine/elements.ts) were drawn in two passes, so three.js flipped their side and re-resolved the shader twice a frame per object. They now use forceSinglePass.
  - Water's refraction target was encoded as linear while the screen is sRGB, so every visible material swapped shaders twice a frame while the wave was up. The target is now sRGB-encoded (flagged so three.js uses its colour space). Wave captures match within JPEG noise.
  - Elbow and wrist solvers no longer allocate per frame.
- After: 25.7 MB per game second; shader look-ups during play went from about 2,800 to under 100 per 15 s. The remainder is the sim (move, segmentBox, contains, floor), which is guarded (G2) and left.
- Checks: npm test 74, poses unchanged, signature captures pixel-identical, real matches in Chromium and WebKit with no console errors.

## 3.1 Snapshot diet, part 1: deltas and input batching (2026-12-10, deployed)
- Measured first (tools/audit/netsize.cjs): snapshots were 250-270 KB/s as JSON, but the live server already negotiates WebSocket compression, so the real wire was 25-29 KB/s. The plan's 253 KB/s was the uncompressed figure.
- src/net/delta.ts: lossless deltas against the previous snapshot on the same connection (WebSocket messages arrive whole and in order). A new or rejoining connection gets one whole snapshot first. Only browsers whose hello says delta: true get deltas, so pages opened before this deploy keep getting whole snapshots.
- roundDerived rounds the attack-form centrelines and widths of Air, Water and Fire to 1 mm on the wire. The sim rebuilds them every tick before reading them, so prediction stays bit-exact (a new test loads a rounded snapshot and runs 300 ticks against the server copy on every map). Earth's lines are real state and stay exact.
- Result: 41-46 KB/s uncompressed (was about 250), about 19-21 KB/s on the wire (was 25-29). The client parses about a fifth of the JSON.
- Inputs now go out about 30 times a second (was once per display frame, 60-144).
- Checks: npm test 75; tools/audit/net.cjs at 0, 80 and 160 ms lag: one whole snapshot then deltas, 18 snapshots and 30 input messages a second, views agree, no new console errors (the favicon 404 is also on the live site). No sim file changed.
- Next in 3.1: smoothing (rivals from a ~110 ms interpolation buffer, own corrections blended out over ~150 ms).

## 3.1 Snapshot diet, part 2: smoothing (2026-12-10, deployed)
- Measured with tools/audit/net.cjs: prediction is exact almost all the time (median and 95th-percentile correction 0). Real corrections are rare (about 10-25 per 15 s), mostly bots reacting to humans, 0.1-1.5 m (up to 2.5 m at 160 ms lag). Before this change each one was a one-frame pop.
- ArenaView.correct / clearCorrection (artists.ts): a correction becomes a draw offset that glides out on a smoothstep ease over max(150 ms, 0.26 s per metre), so no frame moves more than about 10 cm. It applies to the camera (own) and to rivals' bodies and shadows. Knockouts, respawns and moves over 2.5 m are shown as they are. Render only; the sim never sees it.
- Not done, by decision: the planned 110 ms interpolation buffer for rivals. Corrections are too rare to justify drawing every rival in the past, and it would separate rivals' bodies from their attack effects. Revisit if real players report rival rubber-banding at high ping.
- net.cjs now reports correction sizes (own, human rivals, bots) and the largest glide step (observed 0.096 m at 80 ms lag).
- Checks: npm test 75, poses unchanged, offline real matches in Chromium and WebKit with no errors, net.cjs at 0/80/160 ms. No sim file changed.

## 3.3 Fighter cost (2026-12-10, deployed)
- Each fighter is drawn twice (body plus outline shell). Triangles per fighter, before → now (full model / far version):
  - Air 18,240 → 14,203 / 10,246
  - Water 38,020 → 26,712 / 14,657
  - Earth 28,972 → 21,451 / 13,146
  - Fire 13,332 → 10,493 / 8,483
- Hidden triangles: tools/audit/visibility.cjs renders every triangle in its own colour through idle, signature, sprint, jump, guard, attack, slide, mobility, Surge and dodge from 28 viewpoints. Triangles never seen, and not touching a seen one (safety margin), are dropped from the index at load (src/fighterCull.ts, lists in src/art/fighterCull.json). Shape, rig, outline geometry and first-person arms are untouched. Lists carry a fingerprint (positions rounded to 0.5 mm, because Safari's maths differs from Chrome's in the last bits); a changed sculpt disables its list and logs a console warning until `node tools/audit/visibility.cjs write` is rerun.
- Far version: past 18 m (with 1 m hysteresis) rivals draw a second build with half density on the larger curved surfaces (setDetail in waterTailoring.ts), also culled. ArenaView.pickDetail chooses; the audit harness calls it after placing its camera.
- Water's trousers: 64x60 → 48x44 surface (side-by-side close-ups show no visible change; pattern is shader-drawn).
- Not changed, by decision: Earth's cornrows and the refined faces (approved head baseline). That keeps Earth at 21.5k and Water at 26.7k, over the 20k target.
- Checks: every audit sheet (close-ups, detail, distance, combat, clips, motion) in Chromium and WebKit, culled vs unculled: identical except 5 pixels where a buried Fire hair surface's ink sliver no longer shows. Distance sheet: 4-14 m identical, 22 m differs in 19 faint pixels. npm test 75, poses unchanged, real matches clean.

## 3.4 Adaptive resolution (2026-12-10, deployed)
- src/adaptiveQuality.ts (pure logic, unit-checked in npm test) multiplies the pixel ratio by 1 / 0.85 / 0.72 / 0.6. Budget: about 55 fps, or 80% of the display rate if that is slower (display rate read from the fastest frames, capped at 57 Hz).
- Down: over a quarter of frames long in 2 s. If frames are not 8% faster, keep stepping; if even 0.6 does not help, the cause is not resolution (busy CPU, 30 fps power cap): go back and wait 30 s, doubling to 4 min.
- Up: after 10 s with almost no long frames; a climb that fails doubles the wait (to 80 s), so it settles.
- Only changes in calm moments (alive, not casting, not hit in 2 s) unless worse than 30 fps. The first 3 s after play starts or resumes are not judged.
- Online and offline alike; the lobby preview is not affected. The Low effects setting still applies its own lower base (0.83).
- Test hooks: `?qualitytest` exposes `riftQuality()`; `?slowgpu=N` / `?slowcpu=N` add artificial frame cost.
- Checked with tools/audit/quality.cjs in Chromium and WebKit: normal match stays at full; slow drawing settles at 0.85; slow CPU returns to full after probing. npm test 76, poses unchanged. Sim untouched.

## 3.6 First-person arms (2026-12-10, deployed)
- Placement only (artists.ts FIRST_PERSON): scale 0.72 -> 0.66, down 0.11 -> 0.13, and a new upward tilt about the eye (Air 0.48 rad, others 0.35) so the forearm, sleeve stripes and glove read instead of the upper sleeve. The tilt fades out looking down (gone by -0.6 rad pitch). Clips, moves and effects untouched; effects still leave from the hands.
- Rejected: pushing the arms forward (shows the open shoulder ends of the cut-out arms); a separate narrow-FOV arms pass (hand-attached effects would no longer line up).
- Known, pre-existing: at a steep downward look Water's sleeve openings show dark (same at the old placement).
- Harness: `A.firstPerson(id)` takes a seat and `A.renderOwn()` renders through the game camera; `A.tick` now passes the seated player's input to the sim (other audits seat nobody, unchanged). New tools/audit/firstperson.cjs.
- Checks: firstperson sheets in Chromium and WebKit, npm test 76, poses unchanged, real matches clean.

## 3.5 Hit-stop TRIAL (2026-12-10, deployed off by default)
- Owner said "Try hit-stop". Live only with `?hitstop=1` (https://riftriot.online/?hitstop=1); everyone else sees no change.
- Heavy hits (35+ damage, i.e. signatures, or a knockout): victim and attacker hold their finished pose 50-80 ms (scales with damage; knockouts 80 ms), then blend back to live over 70 ms; victim shakes 3.5 cm fading over 120 ms. Display only (ArenaView.applyHold): sim, positions, effects keep running, so the victim slides ~5 cm in the held pose during knockback.
- Proof the default is untouched: combat sheets with the flag off are pixel-identical to the previous commit in Chromium and WebKit; sim files unchanged; npm test 76; poses unchanged. Real matches with the flag on: no console errors in either browser.
- Evidence: docs/audit/evidence/m3-hitstop/ (side-by-side video of all four signatures, Earth strip).
- Owner decision pending: keep (turn on for everyone), tune (hold length, shake, include basic attacks), or drop.
- 2026-12-10 owner: "Turn it on". Hit-stop is now on for everyone; `?hitstop=0` turns it off. The victim shake is skipped with the reduced-motion setting (the hold stays). The audit harness keeps it off so existing baselines stay comparable; tools/audit/hitstop.cjs shows it on.

## Close-out (2026-12-10, deployed)
- World shadows now fall away from the fighters' light (.40,.80,.50) on every map (owner decision after a side-by-side). court.ts castShadow paints each block's shadow as the convex hull of its footprint and the footprint moved along the light. Evidence: docs/audit/evidence/shadow-direction-compare.jpg.
- Head trails turns (the 2.3 leftover): up to 9 degrees, ~80 ms behind the body, rivals only, scaled by `recover` so it is absent during signature clips. Probe: a steady 3.6 rad/s left turn puts the head 8.3 degrees behind.
- Checks: npm test 76; poses.cjs all 20 within 1 mm in Chromium and WebKit; real matches clean; sim files untouched.

### Audit status: complete
- Milestones 0-3 are done and live, including hit-stop (on; ?hitstop=0 to compare).
- Left by decision or rule, not forgotten:
  - Sim-side garbage (2.8): it lives in the sim's `move`, which the movement rule protects.
  - Rival interpolation buffer (3.1): it would split rivals from their effects.
  - Fire's soft VFX style: kept as approved.
  - Ambient motes per arena (2.4): needs a per-arena look decided first.
  - Water's sleeve openings at a steep downward first-person look.
- Tools for future work are listed in tools/audit/README.md.


## Beta readiness (2026-12-10, deployed 76928f8)
- **Ping:** the client pings every 2 s and the HUD (next to the timer) shows the median of the last 5 round trips: green under 80 ms, amber under 150, red above.
- **Server limits** (server/src/index.ts): 8 KB message cap (close 1009); per-socket token buckets, 60/s with a 120 burst for everything and 4/s (burst 12) for lobby actions; excess is dropped and 200 drops close the socket with 4008. Inputs need 6 finite numbers.
- **Name filter** (`offensive()` in src/net/protocol.ts): folds case, accents and look-alike digits, tolerates repeated letters but keeps doubled ones doubled (so "Niger Delta" passes). Long words match anywhere; short ones (dick, cock, kkk…) only as whole words, so Scunthorpe, Cocktail and Dickens pass. Refused names show as "Rioter". Test list in tests/match.ts.
- **Telemetry** (D1 `riftriot-beta`, server/migrations/, server/src/beta.ts, src/telemetry.ts): visits, practice/tutorial/online match start and end with frame-time stats and the quality level, up to 5 errors per page load, and server-side online match start and end. Stores browser and system family only: no IPs, player ids, names or page addresses. Do Not Track, Global Privacy Control or `?notrack` turn it off; local and file pages never report (`?telemetrytest` forces it for beta.cjs).
- **Read it:** `cd server && npm run report` (last 7 days; `npm run report -- 30`, or `-- 7 local` for the dev database).
- **Version label:** build.cjs stamps the git short hash (plus "+" for uncommitted src changes) as `__RIFT_VERSION__`; it appears in the lobby footer and in every report, and deploy sets the Worker's `VERSION` (shown in /api/health). Deploy now also applies D1 migrations.
- **Feedback:** "Send feedback" in the lobby footer and the pause menu opens a form (up to 1000 characters, 3 per minute per visitor) stored with version, browser and game context (mode, map, fighter, quality, ping).
- **Privacy:** src/privacy.html is copied to the site (served at /privacy) and linked from the footer and the form.
- **Load test** (tools/audit/load.cjs, local wrangler dev on one core): 5, 10 and 25 rooms (50 sockets) hold snapshots at 55.8 to 57.3 ms median, p95 63 to 69 ms, ping under 3 ms, no errors. 50 rooms (100 sockets) saturate the one local core (106% CPU): median 63.6 ms, p95 104 ms, ping 91 ms. So one room costs about 2% of a core. On Cloudflare each room is its own Durable Object spread across machines, so the site has far more headroom than one local core; the free plan's request and duration allowances are the likelier limit.
- **Still needs the owner:** a real playtest with people on real machines, a Firefox decision (checks use Chromium and WebKit only), and a target low-end device.

## Volume settings (2026-12-10, deployed)
- Settings now has **Volume** (everything) and **Music volume** sliders, 0 to 100% in 5% steps, saved with the other settings (`volume`, `musicVolume`). The gain is the slider value squared, so the slider feels even to the ear: 0.9 × v² on the master bus, 0.42 × m² on the music bus. The Sound and Music checkboxes still mute. Letting go of the Volume slider plays a click so the level can be heard.
- Checked in Chromium and WebKit: gains (50% → 0.225, music 20% → 0.0168), the percentage labels, and that the values come back after a reload.

## Hit markers (2026-12-10, deployed)
- Four ticks flash around the crosshair when your attack lands: **white** for a hit, **red and thicker** for a crit, **red with a ring** for a knockout, **small and grey** when it was guarded. They also differ in shape, not only colour, and they have a dark outline so they stay readable over flames. Calmer camera turns off the pop and keeps a plain fade. Crits have their own brighter confirm sound.
- **What a crit is:** the game had no crit mechanic, and adding one (such as headshots) would change combat, which is off limits without the owner. So a crit is the one real damage bonus that already exists: the move's element beats the target's (×1.15, `R.advantage`), unguarded. The element comes from the move, not the attacker, so a turned shot keeps its element; melee combos and the train never crit. The rule is in src/hitKind.ts, used for solo and online alike.
- **Checks:** npm test (77) watches `Match.damage` from outside during bot matches on several maps and confirms a crit marker appears exactly when the sim applied the bonus. This caught the turned-shot case. tools/audit/hitmarkers.cjs shows all four markers in a real match in Chromium and WebKit; poses within 1 mm; the golden replay is unchanged (no sim changes).
- Test switch: `?autopilot` lets the bot play your fighter in solo matches.

## Lobby and feedback round (2026-12-10, deployed)
- **White fighter in the lobby, fixed:** after a match the selected fighter could come back washed out in white. The hit flash and knockout fade drive a shader tint that the lobby preview never cleared. `ArenaView.preview` now resets it. Reproduced before the fix (finish a match just after taking a hit, then Main menu) and confirmed fixed for all four fighters in Chromium and WebKit (tools/audit/lobbyreturn.cjs).
- **Bigger hit response:** hit markers are about 60% larger and stay longer (hit 0.34 s, crit 0.44 s, KO 0.65 s). New original confirm sounds: a short bright tick on a small thump for hits, and the tick plus a ringing two-note chime for crits (`sfx.hitConfirm` / `sfx.critConfirm`). A rendered sample is at tools/audit/out/hit-sounds.wav.
- **Countdown:** solo matches open with 3, 2, 1, Fight! (`#countdown`, `sfx.count`). The fight is frozen until "Fight!" (match clock stays at 0) and the camera can look around. Pausing holds the countdown. Practice lessons skip it; online already counts down in the room.
- **Switch elements:** the element picker now also appears, smaller, in the online room (other players' elements greyed out; the server already gives each player a different one) and on the solo results screen, so Play again uses the new pick. All copies stay in step with the lobby picker.
- **Arena screen** is centred on the page with the title centred over the cards.
- **Pickups** in How to play are now one row per pickup: a coloured icon badge, the name and what it does in large type, and how to spot it underneath.
- Checks: npm test 77, poses within 1 mm, hitmarkers.cjs, beta.cjs, room.cjs, lobbyreturn.cjs; Chromium and WebKit.

## Donate button (2026-12-11, deployed)
- Main menu, as a sticker beside the logo with a 22px gap so it never covers it (owner's pick from four placements; it is about 30% larger than the first version and tracks the logo's size at every window size via `--logo-w` on `.logo-row`): a tilted pill striped in the four element colours ("Fuel the Riot!" / "Tips keep Rift Riot free") with a heart that beats now and then. Hover slides the stripes from Air/Water to Earth/Fire and speeds the heart up; Calmer camera and reduced-motion settings stop the animation. It opens the link in a new tab.
- The link is the owner's Ko-fi, https://ko-fi.com/verynormalthings, set in src/links.ts (`DONATE_URL`). If it is emptied the button stays hidden. `?donate=https://…` previews it with any https link.

## Feedback goes to a Google Form (2026-12-11, deployed)
- The owner's form: https://docs.google.com/forms/d/e/1FAIpQLSeY9huRVFNUKRM3ujrtKJGb_j_esDrmpov5pwEU7NM3Q3gEHw/viewform (`FEEDBACK_URL` in src/links.ts). It opens in a new tab from three places: a "Send feedback" pill in the home screen footer, the "Send feedback" button in the menu panel (pause and How to play), and a "Found a bug or have an idea?" row at the end of Settings.
- The built-in feedback box (src/feedback.ts) and the server's /api/feedback endpoint are removed. The D1 `feedback` table is kept with what it already holds; `npm run report` still lists it.
- privacy.html now says feedback is collected by Google Forms under Google's policy and the game adds nothing to it.

## In-game feedback form that fills the Google Form (2026-12-11, deployed)
- Replaces the plain links from earlier the same day. "Talk to the Riot" (src/feedback.ts, `#feedback` in shell.html) opens from the home screen footer, the menu panel and Settings. It asks the form's own questions: feedback type (five coloured buttons with the form's exact choices), feedback text (required, 1000 characters) and email (optional). It shows a "Got it!" sticker and closes itself. If sending fails it offers the web form link (`FEEDBACK_URL`).
- POST /api/feedback (server/src/beta.ts `handleFeedback`) checks the input (3 a minute per address) and posts it to the form's formResponse URL. The fields are entry.317843983 "Which game?" (always RIFT RIOT), entry.2094198103 the type, entry.1884896066 the email and entry.1496690299 the text. A context line goes on the end of the text: version, browser, where, mode, map, fighter, quality and ping. If the owner edits the form's questions or choice labels, update `FORM` and `FEEDBACK_KINDS` there and the `data-kind` values in shell.html.
- Tests set `FEEDBACK_FORM_POST` (a wrangler `--var`) so feedback goes to a local stand-in. Never point a test at the real form.

## Music starts at 65% (2026-12-11, deployed)
- The owner found the music too loud at 100%. `musicVolume` now defaults to 0.65. A `musicSet` flag records whether the player has moved the music slider; until they do, saved settings are reset to 65% on load, so returning players get the new level too.

## Cog settings icon, beta bar bottom right (2026-12-11, deployed)
- The settings button (#guide) is now a solid cog that turns a little on hover.
- The beta bar (version, Send feedback, Privacy) moved inside the lobby panel (.entry). On wide screens it is pinned bottom right under the super move name (.fighter-id is now bottom: max(8%, 66px)). At 900px wide or less it sits in the flow under the Practice button. Checked at 1440, 1280, 1024, 800 and 390 px wide in Chromium and WebKit: no overlap.

## Favicon; beta bar beside the Practice button (2026-12-11, deployed)
- Favicon: src/brand/favicon.svg is the master. It is now "Element diamonds": four element-coloured diamonds (water, fire, earth, air) around the logo's cream spark, chosen by the owner on 2026-12-11. The owner rejected a lone big R on a tile because it looks like the Rockstar Games logo, so don't go back to that. The home-screen PNGs (apple-touch-icon, icon-192, icon-512) put it on the #151724 navy with padding; favicon.ico is transparent. favicon.ico (16/32/48), apple-touch-icon.png (180), icon-192.png and icon-512.png were rendered from it. build.cjs copies them to dist. If the SVG changes, re-render the PNGs and the ICO.
- Beta bar: the owner wanted the home layout as before. .fighter-id is back at bottom: 8%, and nothing is added under the buttons. The bar sits just right of the Practice button, positioned from .entry, with its bottom exactly level with the button's bottom. It is one row above 1150px and stacked below that; on phones (560px or less) it sits under the button. Measured at 1440, 1280, 1024, 800 and 390 px wide in both browsers: bottoms level, and no overlap with Practice or the super move name.

## Gameplay bug pass: stairs, netcode, keys (2026-12-11, deployed 73935ac)

The owner reported four bugs. Phase 1 (Fable 5.2) reproduced them with scripted input in Chromium and WebKit before any fix; Phases 2 and 3 (Opus 5.5) fixed and shipped them. Before/after numbers: `tools/audit/results/2026-12-11-summary.png` (raw JSON beside it).

- **Stairs momentum (the one deliberate movement change):**
  - Cause: in `move()`'s collision loop only a grounded fighter could step up a riser. An airborne fighter touching one was treated as hitting a wall, and its speed on that axis was set to zero. A hop up stairs stopped dead in 82–98% of runs; a slide-hop in 83–98%.
  - Fix: an airborne fighter also steps up a riser under 24 cm, provided it is also under 24 cm above the surface below. A ledge well above the floor (the vent-to-bridge route) is still a wall. The pop is smoothed through `stairOffset`, like a grounded step. Earth's ramp vault is untouched.
  - After: 0% stopped, 100% speed kept, identical in Node, Chromium and WebKit (`stairs.cjs`).
  - Golden replay: Signal Works and Monsoon Market are bit-identical. Last Train Depot and Broadcast Peak diverge only at the tick a bot hops onto a riser (`stepdiff.ts`), so those two hashes were re-recorded.
  - New check: a hop that meets a riser keeps its speed (it fails on the old code).
- **Fast-movement glitching (packet rate):**
  - Cause: when an input was late, the server re-ran the previous one (presses included) without advancing the ack. Once more than 6 inputs had queued, it threw away the backlog. The client was pulled back by lost ticks × speed, so the glitch scaled with speed and with how bunched the packets were. A 100 ms hitch or under about 13 fps did the same.
  - Fix: `src/net/inputQueue.ts`. Each input is played on its own tick.
    - A late input is guessed: last movement and aim, no presses. That tick is still acknowledged.
    - When the late input arrives it is not replayed, but its presses carry to the next tick.
    - Snapshots carry `b` (the server asks the client clock to run 5% fast or 3% slow to keep a small buffer) and `g` (guessed ticks and backlog trims, for audits).
    - Only a backlog over 30 inputs is trimmed.
  - Results, corrections over 10 cm per 14 s window:
    - Jitter, bunched packets, a 10/s uplink, spikes, hitches and 12 fps: 21–241 → 0, in both engines.
    - Live server over normal wifi: 83–102 per 15 s → 0, except 6 during one real wifi stall.
  - Cost: about 2–10 more ticks of input buffer on a jittery connection. On a clean one it is unchanged.
- **Browser shortcuts and stuck keys:**
  - Ctrl is a slide key, so sliding while moving formed browser shortcuts, and the game cancelled none of them.
  - Now:
    - Every Ctrl and Alt combination is cancelled during play.
    - Keys pressed with Cmd are ignored, because macOS never sends their key-up.
    - Releasing Cmd clears all held keys.
    - Leaving the page mid-fight asks first. This matters because Chromium keeps Ctrl+W, Ctrl+T and Ctrl+N in a normal tab, and no page can cancel them; only fullscreen Keyboard Lock can, and the game has no fullscreen mode.
    - New setting "Ctrl slides too", on by default. C always slides.
  - Focus loss already paused the game and cleared keys (verified).
  - Not reproducible in automation: real tab closing, because synthetic keys never reach the browser's own shortcut handling.
- **Audit extras:**
  - A fight that started before the arena finished loading left that player out of it, with a bot playing them. It is now held until loading ends (`latestart.cjs`: the old build never joined; the new one does).
  - The frame loop survives an exception.
  - Checked and fine: client and server run the same `move` at 90 Hz, snapshot handling costs about 1 ms, and the game recovers fully once the network is clean.
  - One early Chromium run with 8000 mouse events a second showed 258 corrections. Five reruns didn't reproduce it, so it is treated as a test artefact.
- **Validated:** 79 checks pass. Every tool was run in Chromium and WebKit, against a local wrangler dev for the shaped profiles and in a private room on the live server for clean ones; no public matches were joined.

## Online fights count down 3, 2, 1, Fight! (2026-12-12, deployed)

- **Owner asked:** "we also need a countdown before battles begin."
- **What players see:** online fights now start with the same in-arena 3, 2, 1, Fight! that solo matches use. Players see the arena and can look around while it counts.
- **Server:**
  - `beginMatch` sends `start` with `count: 3` (`FIGHT_COUNT_SECONDS`) and holds the sim, bots included, until `fightAt`.
  - Players' silence timers start at `fightAt`, so the 3 s count cannot turn anyone into a bot.
  - A rejoin during the count gets the time left.
- **Client:** counts down whatever is left of `count`, timed from when `start` arrived, which also covers a start held for loading. It sends no inputs until Fight!.
  - The countdown keeps running while the menu is open, because the server's does.
  - The start sound now plays only when there is no countdown; Fight! has its own sound.
- **Solo change:** the solo countdown now draws the arena each frame. Before, the frame loop skipped rendering during the count.
- **Unchanged:** the room's "Fight in 4 s" after the vote, so the total wait from vote to fight is about 7 s.
- **Validated:**
  - `fightcount.cjs`: in both engines, 3, 2, 1 and Fight! appear a second apart. Nothing moves before Fight!, the first snapshot arrives 3.06 s after start, and W moves the fighter afterwards.
  - Solo countdown checked in both engines.
  - `latestart.cjs` passes.
  - 79 checks pass.
- **Frames:** `tools/audit/results/2026-12-12-online-countdown.png`.
