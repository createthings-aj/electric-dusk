# Electric Dusk handoff

[Play the game](https://createthings-aj.github.io/electric-dusk/) · [Source](https://github.com/createthings-aj/electric-dusk) · [Build and deploy history](https://github.com/createthings-aj/electric-dusk/actions/workflows/pages.yml)

## Current checkpoint · December 9, 2026 (Pacific time)

The latest validated game code is commit `236f92c55aec00b5825a2fb05b58715fc6e7de1f`. [Deployment run 48447128797](https://github.com/createthings-aj/electric-dusk/actions/runs/48447128797) passed and the public page displays the tutorial entry. All 58 simulation checks passed. Local browser checks completed the six interactive practice steps for each of Air, Water, Earth, and Fire in Chromium and Safari/WebKit, including practice pause labels and starting a real match. Firefox testing is excluded at the owner's request.

The owner has not yet reviewed the new tutorials by playing them. First action on the other account: open the public game, select each fighter, use **Learn [element] movement**, and gather the owner's feedback on whether movement and combat feel clear. The interactive lessons explain the wall ride, ice lane, vault, and dash, but the more advanced wall/corner moves are described rather than required for completion. The separate Sites-hosted version is older; use the GitHub Pages link above for review.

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

The latest feedback concerned a crowded pause menu and delayed attacks. Left-click or K now starts the quick elemental attack on the next simulation tick when available. Holding repeats it. Right-click or J triggers the signature. A ready player signature starts just before the authored release frame, with 45 ms of startup sampled at 90 Hz. Opponents keep the authored windup so players can see and counter them. The animation, effects, and collision still advance on the same cast clock. A 150 ms tap buffer covers presses just before attacks become available. Earth needs ground contact for its quick attack.

Fighter select now offers **Learn [element] movement** for all four elements. This opens a rival-free, untimed practice session in the real arena with six prompted steps: move, sprint and jump, use the fighter's E ability, quick attack, signature, and guard. The E prompt explains Air's ride, Water's ice lane, Earth's vault, or Fire's dash and how each connects to walls and corners. Earth's quick attack prompt asks the player to land after vaulting. A completion panel can start a match or return to fighter select. Practice uses the same controls and physics as the match.

Pause puts Resume first. Controls and Settings expand independently; the controls show a movement tip for the selected fighter. HP, energy, Surge, attack names and recovery remain visible during play. The next useful playtest is a first-time player learning each element and then entering a match. The owner's hands-on assessment of this tutorial and control pass is pending.

## Where to work

| Concern | Files |
| --- | --- |
| Mouse/keyboard input, pause, settings and HUD | `src/game.ts`, `src/shell.html` |
| Attack timing, movement, bot decisions and hit detection | `src/tuning.ts`, `src/sim.ts`, `src/techniques.ts` |
| Masks, hair, skins and animation | `src/celHeads.ts`, `src/celRoster.ts`, `src/celWater.ts`, `src/artists.ts` |
| Map layout and navigation | `src/district.ts`, `src/level.ts`, `src/navigation.ts` |
| Startup, tests and publishing | `src/startup.ts`, `tests/match.ts`, `build.cjs`, `.github/workflows/pages.yml` |

The simulation suite includes per-fighter checks for next-tick quick attacks and signature release within 60 ms. For browser QA, use Chromium and Safari/WebKit. Test a brief mouse click, a held primary, both keyboard alternatives, pause/resume, a short viewport, and the WebGL-disabled message. Firefox was excluded at the owner's request.
