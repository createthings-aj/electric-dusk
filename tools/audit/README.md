# Audit captures

Scripts that film and measure the real game for `docs/audit/AUDIT-PLAN.md`. They build the game into `out/` (git-ignored), serve it locally and drive Playwright Chromium and WebKit. Playwright is not a project dependency: set `PLAYWRIGHT` to an installed copy's `node_modules/playwright`.

| Script | What it does |
|---|---|
| `poses.cjs` | Guard G4: compares every primary bone through each fighter's signature, sprint, jump, guard and attack with `golden-poses.json` (recorded at the approved build `fec7985`). Fails if a signature pose moves by more than 1 mm. |
| `closeups.cjs` | Front, side and back close-ups, head detail, and the in-game view at 4–22 m, in both engines. |
| `combat.cjs [engine]` | Per fighter: quick attack, signature around release, a KO, guard, power move, slide, dodge, Surge. |
| `motion.cjs [engine]` | Per fighter: sprint start, run cycle, stop, jump, with foot-slide and timing numbers in `out/shots/motion-*.json`. |
| `real.cjs [engine] [cpu-throttle] [seconds]` | A real match through the menus with scripted input; frame-time percentiles, hitches and heap. |
| `clips.cjs [engine]` | Clipping pass: each fighter alone and close, front-quarter and side, in run, jump, guard, attack, signature, slide, dodge, mobility, Surge and idle poses. |
| `joints.cjs [engine]` | Anatomy check: through every move, the worst forearm turn (supination/pronation), wrist bend and tilt, elbow and knee bend per joint. |
| `mobile.cjs` | Phone and tablet viewports. |

`harness.ts` is the page these scripts load: the game's own `ArenaView` and `Match` with a spectator camera. `page.js` adds placement and contact-sheet helpers. Set `NOBUILD=1` to reuse the last build. Guard G3 (the golden replay) is part of `npm test`.
- `alloc.cjs [seconds]`: garbage by function during a bot match (Chromium sampling heap profiler, after a 15 s warm-up). Map `harness.js:line` to a source file with the `// src/...` module markers in the bundle.
- `netsize.cjs`: snapshot bandwidth per map (whole, delta, deflated, and on the wire with permessage-deflate as the live server negotiates); checks every delta rebuilds its snapshot.
- `net.cjs [lagMs] [seconds]`: two-browser online check (Chromium host, WebKit guest) against a local `wrangler dev`: snapshot and input message rates, whole vs delta, view agreement, console errors.
- `visibility.cjs [webkit] [write]`: renders every fighter triangle in its own colour through the moves from 28 viewpoints and reports which never show; `write` regenerates `src/art/fighterCull.json` (needed after any sculpt change; the game warns in the console when a list is stale).
- `quality.cjs [engine] [gpu ms] [cpu ms] [seconds]`: plays an offline match with frames made slow on purpose (`?slowgpu` scales with pixel count, `?slowcpu` is flat) and logs the adaptive resolution level each second.
- `firstperson.cjs [engine]`: first-person frames through the game's own camera for all four fighters (idle, walk, quick attack, signature at release, guard, sprint, looking up and down). `FP='{...}' TAG=x` tries a placement for tuning. Uses the harness's `A.firstPerson(id)` / `A.renderOwn()`.
- `hitstop.cjs [engine]`: every 60 fps frame of each signature landing on a dummy with hit-stop off and on; writes out/shots/hitstop/<fighter>-<off|on>/ and a side-by-side `hitstop-<engine>.mp4` (needs ffmpeg).
- `beta.cjs`: beta features end to end against a local `wrangler dev` with a fresh local D1: oversized and flooding sockets get closed (1009, 4008), an offensive name shows as Rioter, the ping readout in both browsers, the in-game feedback form sent from the pause menu (it asks for a type, typing "p" doesn't resume, it closes itself) and the exact Google Form fields the server sends to a local stand-in (never the real form), a bad type refused with 400, the version label, privacy page, and the visit, match and error rows that reach the database.
- `load.cjs [levels=10,25,50] [secondsPerLevel]`: N private rooms of two scripted WebSocket clients each (bots fill the rest) against a local `wrangler dev`, never the live server. Reports snapshot gaps (target 55.6 ms), ping and the local server's CPU. Local dev runs every room on one core, so this is the worst case.
- `hitmarkers.cjs [engine] [fighter] [seconds]`: a real solo match on Hard where the bot plays your fighter (`?autopilot`, a test-only switch), counting every hit marker shown (hit, crit, KO, blocked) and saving a crop of each. The crit rule itself is checked against the sim in npm test.
- `room.cjs`: private room on a local `wrangler dev`: Chromium hosts, WebKit joins and switches element from the room picker; both must grey out the other player's element.
- `lobbyreturn.cjs [engine]`: wins a match as each fighter after taking a hit and returns to the main menu; the lobby fighter must not stay white (needs dist/ served at 127.0.0.1:8793).
- `stairs.cjs [--browsers]`: bunny-hop momentum on every stair flight on every map, for each fighter, in four styles (run, hop, slide then hop, hop down) from 24 start points. Counts runs that stop dead and the speed kept. `--browsers` runs the same bundle in Chromium and WebKit and checks the output matches Node.
- `netjitter.cjs [engine] [seconds] [profiles]`: two browsers in a quick match on a local `wrangler dev`. The subject's WebSocket is shaped strictly first-in first-out, with profiles clean, lag80, jitter60, jitter150, burst100, burst200, lowrate, spike, plus local hitch100, fps12, mouseN, hold0/2 and tap0/2. Reports fps, message rates, ticks, server-reported guessed ticks and trims, pending inputs, and the size of your own corrections. `LIVE=1` uses one browser in a private room on riftriot.online instead (never a public match).
- `keys.cjs`: in a live match, which Ctrl/Alt/Cmd shortcuts reach the page and whether the game cancels them. Also: focus loss with a key held, a lost key-up, Cmd+W with no W key-up, a key released while the menu is open, and the leave-page check. Synthetic keys never trigger the browser's own shortcuts.
- `latestart.cjs`: slows the arena assets by 12 s and joins a fight at once; the player must still be in it. `ROOT=<checkout>` tests another checkout.
- `stepdiff.ts`: dumps every fighter's state per tick for the golden-replay matches, to find the first tick where two builds diverge.
- `results/2026-12-11-*`: before and after data for the gameplay bug pass; `2026-12-11-summary.png` is the overview.
- `fightcount.cjs`: the 3, 2, 1, Fight! countdown at the start of an online fight on a local `wrangler dev`. Chromium hosts a private room and WebKit joins. It records the countdown timing, checks nobody moves before Fight!, and records when the first snapshot arrives and that W moves the fighter afterwards; frames go to out/fightcount/.
