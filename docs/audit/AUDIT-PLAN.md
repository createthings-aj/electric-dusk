# Rift Riot audit and refinement plan

**Approved by AJ on December 10, 2026.** Phones get a "Play on a computer" screen instead of touch controls.

December 10, 2026 · audited at commit `fec7985` (the live build) · written on Fable 5.2 · **no game code has been changed**

Goal: make the game smoother and more refined (models, motion, secondary physics, VFX, UI, rendering, performance and netcode) without changing the approved fighters' moves, signatures or movement feel.

Companion files in this folder: `RESEARCH.md` (49 cited sources), `evidence/` (every image named below) and `harness/` (the capture scripts used).

## How the audit was done

- Built `fec7985` out of tree and served it locally. All 73 sim checks pass.
- **Real matches** in Playwright Chromium 159 and WebKit, both on the real GPU (Apple M2 Pro): lobby, map select, a 24 s solo match with scripted keyboard and mouse input, Tab board, pause, phone and tablet viewports, and a two-browser online match (Chromium host, WebKit guest) against `wrangler dev`.
- **A capture harness** that imports the game's own `ArenaView` and `Match` and adds a spectator camera, so fighters can be filmed close-up and frame by frame. It is deterministic: both engines produced identical fighter positions and identical draw-call and triangle counts.
- Limits, stated once: I had one machine (M2 Pro), so "mid-range laptop" is approximated by a 4× CPU throttle and is not a real measurement. No phone or tablet hardware was tested, only their viewport sizes. The online test ran over loopback, so it shows bandwidth and worst-case snaps but not behaviour under real latency.

## Findings, ranked by feel gained per unit of effort

Effort: S = a day or less, M = 2–4 days, L = a week or more.

| # | Finding | Evidence | Impact | Effort |
|---|---|---|---|---|
| 1 | **A knocked-out fighter vanishes in a single frame.** No burst, flash, fall or fade. `artists.ts` sets `root.visible = hp > 0`. | `evidence/still-ko-vanish.jpg`; row 3 of every `combat-*.jpg` | Very high | S |
| 2 | **Hits have almost no visible response.** The hit-flash code writes to `material.emissive`, which the cel material (`MeshBasicMaterial`) doesn't have, so it does nothing on all four fighters. There is no impact burst at the contact point, no camera shake and no hit-stop anywhere in the code. The only responses are a 0.22 rad chest lean and a reticle colour change. | Probe: all four rigs report "NO-emissive"; row 1 of `combat-fire-chromium.jpg` (Flame Jet passes through Air with no reaction) | Very high | S |
| 3 | **Nothing on the fighters moves on its own.** The rigs already carry secondary bones (Air `Scarf`; Water `Hair`, `Puff1`, `Puff2`; Fire `Hair`, `Sash`) and garments are bound to them, but they rotated 0.0000 rad through an 80-tick sprint and jump. Earth has no secondary bones. | Probe output; `evidence/still-run-rigid-scarf.jpg` (scarf identical in all ten frames at 12.4 m/s) | High | M |
| 4 | **Idle is a frozen pose.** The largest bone change over 2 s at rest was 0.0007 rad. The lobby preview is the same frozen pose with a slow turntable. | Probe output; `ui-lobby-fire-webkit.jpg` | High | S |
| 5 | **Outlines disappear at fighting distance.** The outline is a fixed 5.5 mm shell. At 1280×720 and the game's 78° view that is about 1.0 px at 4 m, 0.5 px at 8 m and 0.3 px at 14 m (a fighter is 186, 93 and 53 px tall at those ranges). The brief asks for thick dark outlines. Outlines also break at hard corners. | `evidence/still-distance-14m-22m.jpg`, `distance-*.jpg`, `detail-*.jpg` (Earth's sleeve, Air's shell) | High | S |
| 6 | **Shade boundaries are stair-stepped.** Facet normals come from screen-space derivatives, which gives 2×2-pixel blocks along every light/shadow edge (most visible on Water's hair, Air's scarf, Fire's collar). The light direction is hard-coded, so fighters are lit the same on all four maps, and there is no rim light to lift them off dark backgrounds. | `evidence/still-shading-outline-detail.jpg`, same in WebKit (`detail-webkit.jpg`) | Medium-high | M |
| 7 | **Movement VFX are minimal.** Dash, Air ride and Flare Step show one ring at the feet: no trail, no speed lines. Slide and landings raise no dust. There are no ambient particles on three of the four maps. | Rows 4–5 of `combat-*.jpg` | High | M |
| 8 | **Attack VFX don't share one style.** Air, Water and Earth use flat cel shapes; Fire's Flame Jet and fireball are soft, noisy and textured. Spiral Palm (54 damage) reads thinner than Gale Fan (17 damage). | `combat-air-chromium.jpg` rows 1–2 against `combat-fire-chromium.jpg` | Medium | M (needs a decision) |
| 9 | **Body motion has no follow-through.** Sprint reaches 8.1 m/s in 67 ms and 90% in 133–189 ms, and the torso stays upright throughout: no lean into acceleration or turns. On stopping, the arms return to guard in about 130 ms as one snap. Jumps have no take-off squash; landings do dip the hips 8–12 cm. The body's yaw is the aim yaw with no lag. | `motion-air-chromium.jpg`, `motion-earth-chromium.jpg`, `harness/motion.cjs` output | Medium-high | M |
| 10 | Foot sliding is small: the planted foot slips 5–14% of body speed at full sprint. Not a priority. | `harness/motion.cjs` output | Low | — |
| 11 | **Clipping in the rest stance.** Earth's fingers pass into his vest, Air's leading hand passes through the harness strap, and Water's sleeve panel cuts the thigh. | `closeups-chromium.jpg`, `detail-webkit.jpg` | Medium | S–M |
| 12 | **First-person arms read as flat blobs.** They are the body's arms at 0.72 scale; Air's fill the bottom third of the screen with one flat colour, and they have no sway or lag. | `ui-hud-a-chromium.jpg`, `m-phone-landscape-hud.jpg` | Medium | M |
| 13 | **The game can't be played by touch.** There are no touch handlers in `game.ts`, `online.ts` or `shell.html`. On a phone the HUD shows "Click and drag to look around" and mouse and keyboard badges; there is no way to move. | `m-phone-landscape-hud.jpg`, `m-tablet-hud.jpg`; grep count 0 | High for phone players | L |
| 14 | **Lobby overflows at common sizes.** At 1280×720 the Practice button is cut off and the logo is cropped at the top (the compact layout only starts below 700 px). On a landscape phone the Play button starts at 403 px in a 390 px viewport. | `ui-lobby-chromium.jpg`, `m-phone-landscape-lobby.jpg` | Medium | S |
| 15 | **HUD feedback is thin.** Bars repaint about 19 times a second and jump straight to the new value: no lagging damage chip, no pulse on the slot you pressed, no screen transitions. Key-badge text is 10.1 px. The Menu button overlaps rival nameplates. | `ui-hud-*.jpg`, `m-phone-landscape-hud.jpg`; `mobile.cjs` output | Medium | S–M |
| 16 | **Frame rate is fine; hitches and garbage are not.** 60 fps with p99 16.8 ms (Chromium) and 18 ms (WebKit) at 1280×720, unchanged under a 4× CPU throttle. But 5 frames over 33 ms in the first 17 s (worst 267 ms Chromium, 97 ms WebKit), the renderer holds 121 shader programs, and the heap grows about 20 MB/s, forcing 27 collections in 24 s. | `real.cjs` output | Medium | S (warm-up), M (garbage) |
| 17 | **Scene cost.** 83 draw calls on average (319 peak) and 249k triangles on average (538k peak). Fighters are about three quarters of that because each is drawn twice (body and outline): Water 37.9k triangles, Earth 28.8k, Air 17.5k, Fire 13.2k. CPU cost is small: 0.13 ms per sim tick, 1.4 ms per frame to submit. | Probe output | Low on laptops, likely high on phones | M |
| 18 | **Online bandwidth is as estimated.** 253 KB/s down per player: 18 snapshots a second at 14.1 KB median (19.5 KB peak), as JSON. Uplink is 4 KB/s in 60 messages a second. | `net.cjs` output | Medium | L |
| 19 | **Online corrections are applied instantly.** Over loopback 95% of corrections were under 5 mm, but the largest were 0.55–0.69 m and they land in one frame: there is no interpolation buffer or error smoothing in the client. Real-latency behaviour was not measured. | `net.cjs` output; `onSnapshot` in `game.ts` | Medium-high online | M |

What is already good and should be left alone: silhouettes are distinct up close and by colour block at range; the approved heads hold up in both engines; foot planting is sound; sim and render CPU costs are low; the two engines render identically.

## The guard on approved moves and movement

Every item below is checked against the same five guards. Milestone 0 builds the ones that don't exist yet.

- **G1 Sim checks:** `npm test` passes all 73 checks.
- **G2 Untouched files:** `git diff --stat` shows no change to `src/sim.ts`, `src/tuning.ts`, `src/techniques.ts`, `src/surfaces.ts`, `src/level.ts`, `src/maps/*` or `src/art/breaker/*.bin` (the baked signature clips). Render-only items must pass this.
- **G3 Golden replay (new):** a seeded four-bot match on each map, hashing every fighter's state and every event for 30 s of ticks. The hash recorded at `fec7985` must match after the change. This proves movement and move timing are bit-identical.
- **G4 Golden poses (new):** for each fighter, world positions of the 29 primary bones sampled through the signature clip, a sprint cycle, a jump and a guard. Items that should not touch the primary pose must match to 1 mm. Items that add motion on top (idle, lean) must match exactly while a signature clip is playing.
- **G5 Frames:** the harness sheets (`closeups`, `detail`, `distance`, `motion-*`, `combat-*`) re-captured in Chromium and WebKit and compared with `evidence/`, plus the real-match Playwright run with no console errors.

## Milestones

Model: **Opus** = Opus 5.5 does it. **Sonnet** = a Sonnet subagent does it and Opus reviews before commit.

### Milestone 0 · Safety net (half a day)

| Item | Files | Verify | Risk to moves | Model |
|---|---|---|---|---|
| 0.1 Golden replay test (G3) | `tests/golden.ts`, `test.cjs` | Hash stable across three runs and both Node and browser | None: test only | Opus |
| 0.2 Golden pose capture (G4) and the harness moved to `tools/audit/` | `tools/audit/*` (not shipped in the build) | Re-run reproduces `evidence/` sheets | None | Sonnet (one capture script at a time) |
| 0.3 Dev-only latency switch `?lag=80` that delays socket messages in the browser | `src/online.ts` | Online check passes with 0, 80 and 160 ms | None: off unless the flag is set | Opus (netcode) |

### Milestone 1 · Quick wins (each a day or less)

| Item | Before → after target | Files | Verify | Risk to moves | Model |
|---|---|---|---|---|---|
| 1.1 Working hit flash | Flash does nothing → victim flashes to a bright element tint for 150 ms (driven by the existing `flash` timer) | `celSculpt.ts` (shader uniform), `artists.ts` | G1, G2, G5: `combat-*` row 1 shows the flash in both engines | None: reads `a.flash`, writes a uniform | Opus (shader) |
| 1.2 KO moment | Vanish in 1 frame → 350 ms: white flash, element burst, body pops and scatters into shards, then gone | `artists.ts`, new effect in the VFX file | G1–G3; `combat-*` row 3 shows 4+ frames of KO | None: respawn timing stays in the sim; only visibility is delayed on screen | Opus for the hook, Sonnet tunes particles |
| 1.3 Camera shake and kick | No shake → trauma-based shake (shake = trauma², decays 0.5/s, rotation-biased, small) on damage dealt, damage taken, landings and nearby signatures. Off when Reduced motion is on | `artists.ts` (camera only) | G1–G3; frame capture shows offset under 1.5° at max | None: applied after the sim, never fed back into aim | Opus |
| 1.4 Screen-constant outlines | 0.3–1 px beyond 4 m → 1.5–2.5 px at every distance (thickness scaled by view depth and clamped) | `celSculpt.ts` outline shader | G5: `distance-*` at 14 m and 22 m show a visible outline in both engines | None | Opus (shader) |
| 1.5 Shader warm-up | Hitches to 267 ms → no frame over 33 ms after the first second (compile all effect programs during loading) | `artists.ts`, `startup.ts` | `real.cjs`: `over33` ≤ 1 in both engines | None | Sonnet |
| 1.6 Idle life | Frozen → breathing (chest and shoulders 2–3°), a slow weight shift and blink-length head settles; fades to zero the moment the fighter moves, guards or casts. Same in the lobby preview | `locomotion.ts`, `artists.ts` | G1–G4 (poses identical during clips and while moving); `motion-*` idle frames differ | Low: blended only when gait, cast, guard and gesture are all zero | Opus (pose pipeline) |
| 1.7 Health bar chip and HUD pops | Bars jump → a pale chip drains behind the bar over 400 ms; the pressed slot pulses; bars repaint every frame | `shell.html`, `game.ts` (HUD only) | Playwright HUD frames before and after a hit | None | Sonnet |
| 1.8 Layout fixes | Practice button cut off at 720 px; Play below the fold on landscape phones; 10 px key text; Menu over nameplates → all visible, key text ≥ 12 px, no overlap | `shell.html` | `ui-lobby`, `m-*` screenshots at 1280×720, 844×390, 390×844, 1024×768 | None | Sonnet |

### Milestone 2 · Medium work (2–4 days each)

| Item | Before → after target | Files | Verify | Risk to moves | Model |
|---|---|---|---|---|---|
| 2.1 Spring bones, phase A | Six existing bones never move → Air's scarf, Fire's sash and hair, Water's hair and puffs swing with velocity, turns and landings. Per-joint verlet (VRM spring-bone formula) on a fixed sub-step, sphere colliders for head and chest, settles within 0.5 s | new `src/springBones.ts`, `artists.ts` | G1–G4 (primary bones identical; secondary bones excluded from G4); `motion-*` shows the scarf trailing; probe shows rotation > 0.2 rad in a sprint | Low: writes only to secondary bones, after the clip and locomotion are applied | Opus |
| 2.2 Spring bones, phase B | Earth has nothing; hems and cords are rigid → new chains: Fire's headband tails, Earth's boom mic and a headphone cord, Air's nape spikes, Water's bun ties and bell-sleeve ends, jacket hems, trouser hems. Bones are added to the skeleton in code; the baked clips are untouched | `celSculpt.ts` (new `bindChain`), `celRoster.ts`, `celWater.ts`, `celHeads.ts` (binding only, no shape change), `springBones.ts` | G1–G4; `closeups-*` at rest match `evidence/` within outline width (shapes unchanged) | Medium: rig and skinning change. The rest shape of approved heads and garments must be pixel-close | Opus |
| 2.3 Follow-through in body motion | Upright torso, snapping arms → lean into acceleration and turns (critically damped spring on chest and hips, at most 8°), head trails the turn by ~80 ms, arms ease back over 200 ms, 6% squash on take-off and landing for rivals, sway on first-person arms | `locomotion.ts`, `artists.ts` | G1–G3; G4 exact during signature clips; `motion-*` strips show the lean | Low-medium: render only, but it changes how approved movement looks. Speeds, timings and hitboxes are untouched. Capped amounts, reviewed by the owner | Opus |
| 2.4 VFX library | Bespoke one-off effects in six files → one pooled, instanced system (`src/vfx.ts`) with flat cel shapes: impact burst, dash and ride trail ribbon, slide dust, landing ring, KO shards, speed lines, pickup sparkle, ambient motes per arena. Peak in the first quarter of each effect's life, short tail | new `src/vfx.ts`, `artists.ts`, `arenas.ts` | G1–G3; `combat-*` rows 4–5 show trails and dust; draw calls +≤ 6; no allocation per frame | None: effects are spawned from sim events the game already emits | Opus builds the system; Sonnet tunes each emitter |
| 2.5 Toon shading v2 | Stair-stepped terminators, one fixed light, no rim → flat normals baked per face (no derivative blocks), a three-step ramp, a thin rim light, light direction and tint taken from each arena's `look` | `celSculpt.ts`, `artists.ts`, `arenas.ts` | G5: `detail-*` shows clean terminators in both engines; lineup on all four maps | None to moves. Colour shifts on approved heads need the owner's eye | Opus (shader) |
| 2.6 Clipping pass | Hands and panels intersect at rest → no intersections in rest, guard and run. Fixed in garment geometry (`setWarp`, `setZone`), never by changing the clip's rest pose | `celRoster.ts`, `celWater.ts` | G4 (poses identical); `closeups-*`, `detail-*` | None to moves; small garment refinements only, no head changes | Opus |
| 2.7 HUD and menu motion | Hard cuts → 150–200 ms transitions between lobby, map select, HUD, pause and results; KO banner; directional damage arc; animated feed and results board | `shell.html`, `game.ts` | Playwright frames across each transition in both engines; Reduced motion disables them | None | Sonnet |
| 2.8 Garbage diet | 20 MB/s, 27 collections in 24 s → under 3 MB/s on the render side (reuse vectors in `artists.ts`, `techniqueArt.ts`, `defenceArt.ts`; stop rebuilding feed HTML each paint). The sim's own allocations are left alone unless G3 stays identical | render files, `game.ts` | `real.cjs` heap numbers; G3 | None if the sim is untouched | Opus |

### Milestone 3 · Bigger systems (a week or more each)

| Item | Before → after target | Files | Verify | Risk to moves | Model |
|---|---|---|---|---|---|
| 3.1 Snapshot diet and smoothing | 253 KB/s JSON, corrections applied in one frame → binary, quantised, delta-against-acknowledged snapshots (target under 25 KB/s), inputs batched to 30 messages a second, rivals drawn from a 110 ms interpolation buffer, own corrections blended out over ~150 ms | `src/net/*`, `server/src/index.ts`, `game.ts` (online path), `artists.ts` (draw offset) | G1, G3 (sim identical); snapshot reload test on all maps; `net.cjs` with `?lag=0/80/160`: bandwidth, and largest on-screen jump under 0.1 m | None to the sim. Rivals are drawn ~110 ms in the past, which is the normal trade-off; hit detection stays on the server | Opus (netcode) |
| 3.2 Phone screen (owner decision, Dec 10: no touch controls) | Phone players land in an unplayable match → touch-only devices see a "Play on a computer" screen with the logo and the riftriot.online link instead of Play | `shell.html`, `game.ts` | Playwright WebKit 390×844 and 844×390 with touch show the screen; desktop Chromium and WebKit unchanged | None | Sonnet, reviewed by Opus |
| 3.3 Fighter cost | 13–38k triangles, drawn twice → interior faces removed, a far-distance version past 18 m, target ≤ 20k per fighter up close with the same silhouette | `celSculpt.ts`, `celRoster.ts`, `celWater.ts` | `closeups-*` and `distance-*` match within outline width; triangle counts from the probe | None to moves; silhouettes must not change | Opus |
| 3.4 Adaptive quality | Fixed 1.35 pixel-ratio cap → resolution steps down when frames run long for 2 s and back up after 10 s (never mid-fight on desktop), plus a phone preset | `artists.ts`, `game.ts` | `real.cjs` under 4× and 6× throttle | None | Opus |
| 3.5 Hit-stop (only if approved, see decisions) | None → a 3–5 frame pose hold on attacker and victim for heavy hits, with victim shake. Display only: the sim keeps ticking | `artists.ts` | G1–G4 with hold disabled; `combat-*` | Medium: it changes how approved signatures look for up to 80 ms | Opus |
| 3.6 First-person arms | Body arms at 0.72 scale → a dedicated first-person presentation with visible sleeve pattern, forearm detail and outline | `artists.ts`, `celSculpt.ts` | First-person frames for all four in both engines | Low: the arms play the same clips | Opus |

## Suggested order

1. Milestone 0, so every later change is measured against the same baseline.
2. Hit feel first: 1.1, 1.2, 1.3. These are the biggest change per day of work.
3. Readability: 1.4, then 1.5 so the new effects don't hitch on first use.
4. 1.6, 1.7, 1.8 (idle life, HUD chip, layout).
5. 2.1 spring bones on existing bones, then 2.3 follow-through. Review with you before 2.2 adds new chains.
6. 2.4 VFX library, then 2.5 shading and 2.6 clipping.
7. 2.7 HUD motion and 2.8 garbage.
8. Milestone 3 in the order you choose below.

Each item ships on its own: test, commit, push, deploy, previews, then the handoff and vault notes.

## Techniques borrowed, and from where

Full entries with fit and cautions are in `RESEARCH.md`. Nothing is copied from any game; these are methods.

- **Camera shake:** Squirrel Eiserloh's trauma model (GDC 2016), checked against the Bevy reference example: shake is trauma squared, trauma decays linearly, noise-driven, applied after game logic. https://bevy.org/examples/camera/2d-screen-shake/
- **Hit response:** Masahiro Sakurai's hit-stop guidance (shake the victim, never move the hitbox), via https://nintendowire.com/news/2022/12/12/this-week-in-sakurai-12-5-12-11-fine-tuning-hit-stop-and-cheating-the-system/ ; hit-lag formulas scaled by damage, https://www.ssbwiki.com/Hitlag
- **Spring bones:** the VRM spring-bone specification (per-joint verlet with stiffness, drag, gravity and colliders), https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_springBone-1.0/README.md ; pixiv's allocation-free three.js version, https://github.com/pixiv/three-vrm/blob/dev/packages/three-vrm-springbone/src/VRMSpringBoneJoint.ts
- **Leans and settles:** Daniel Holden's frame-rate-independent critically damped springs, https://theorangeduck.com/page/spring-roll-call ; Thomas Jakobsen's verlet constraints for ribbons and hems, https://gamedeveloper.com/programming/advanced-character-physics
- **Toon rendering:** Tango Gameworks on Hi-Fi Rush's toon pipeline (GDC 2024), https://80.lv/articles/the-making-of-hi-fi-rush-s-3d-toon-rendering-style ; inverted-hull outlines with per-vertex thickness from Arc System Works' Guilty Gear Xrd talk (read through a third-party summary; the primary handout could not be opened).
- **VFX timing and hierarchy:** Riot Games' VFX style guide (read through a summary); Simon Trümpler's stylized VFX notes, https://simonschreibt.de/gat/stylized-vfx-in-rime/
- **HUD:** Derek Daniels on damage presentation (the lagging bar), https://derek-daniels.squarespace.com/blog/2013/3/1/damage-presentation ; Apple's touch game-control guidance (44 pt minimum targets), https://developer.apple.com/design/human-interface-guidelines/game-controls ; Epic's mobile design notes, https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite
- **Netcode:** Glenn Fiedler on snapshot interpolation, compression and error smoothing, https://gafferongames.com/post/snapshot_interpolation/ and https://gafferongames.com/post/snapshot_compression/ ; Gabriel Gambetta on reconciliation, https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html ; Cloudflare's Durable Object WebSocket guidance, https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- **Performance:** three.js shader warm-up discussion, https://discourse.threejs.org/t/reducing-shader-compile-time-on-scene-initialization/56572 ; `BatchedMesh`, https://threejs.org/docs/pages/BatchedMesh.html

## Decisions needed from you

1. **Hit-stop (3.5).** A short pose hold on heavy hits is the strongest single game-feel tool, but it changes how your approved signatures look for up to 80 ms. I recommend trying it display-only behind a setting and letting you judge. Yes, no, or try it?
2. **Fire's VFX style (finding 8).** Flame Jet and the fireball are the only soft, textured effects. Restyling them flat would unify the look but alters an approved move's appearance. I recommend leaving them and matching new effects to the flat style. Agree?
3. **New moving parts (2.2).** Proposed chains: Fire headband tails; Earth boom mic and headphone cord; Air nape spikes; Water bun ties and sleeve ends; jacket and trouser hems on all four. Shapes at rest stay as approved. Any you don't want to move?
4. **Idle breathing (1.6) and leans (2.3)** sit on top of the approved stance and run. They don't change speeds or timings, but they change the look. OK to proceed and review on video?
5. **Order of Milestone 3:** settled. Touch controls are dropped; phones get a "Play on a computer" screen, done with the quick wins.
6. **A real mid-range device.** My numbers are from an M2 Pro with a CPU throttle. If you can name the laptop or phone you care about, I'll set targets for it.
7. **Repo housekeeping:** OK to commit `docs/audit/` (8.9 MB of evidence images) and move the harness to `tools/audit/`?
