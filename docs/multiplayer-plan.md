# Rift Riot multiplayer plan

Status: proposal (December 9, 2026). Nothing in it is built yet. The decisions the owner needs to make are listed at the end.

## 1. Where the game stands today

These facts decide which approach fits:

| Fact | Where | What it means for online play |
|---|---|---|
| The simulation is plain TypeScript with no DOM. It uses three.js maths only. | `src/sim.ts`, `src/techniques.ts`, `src/surfaces.ts` | The same code can run on a server unchanged. |
| The sim uses a fixed timestep of 1/90 s, with an accumulator loop on the client. | `src/tuning.ts` (`step`), `src/game.ts` loop | Ticks are numbered and reproducible, so inputs can be tied to tick numbers. |
| Randomness comes from a seeded LCG (`Match.rand`). There is no `Math.random` in the sim. | `src/sim.ts` | Spawns and choices repeat for a given seed. Prediction stays close. |
| Input is a small struct: two axes, ten booleans, plus yaw and pitch on the fighter. | `Input` in `src/sim.ts` | About 6 bytes per tick on the wire. |
| `Match.tick(input)` takes one human input. The other three fighters are always bots (`this.bot(a, dt)`). | `src/sim.ts` | The main code change: `tick` must take an input per fighter. A bot fills any seat with no human in it. |
| The map is module-level constants: `solids`, `spawns`, `supplies`, `bounds`, the district steps, the nav grid and the spawn lanes in the `Match` constructor. | `src/level.ts`, `src/district.ts`, `src/navigation.ts`, `src/courtMap.ts` | New maps need these moved into a `MapDef` object first. |
| The site is static on GitHub Pages. | `.github/workflows/pages.yml` | Pages cannot run a game server, so a small server host must be added. |

## 2. Networking model: authoritative server, client prediction

**Recommendation:** each match runs on a server, using the same `sim.ts` at the same 90 Hz. Each client predicts its own fighter and shows the others slightly in the past, smoothly interpolated.

Why not peer-to-peer lockstep or rollback?
- Rollback needs bit-exact floating-point results across Chrome, Safari and Firefox. That is risky with trig-heavy movement code, and one desync ruins a match.
- With four players, a single slow peer stalls everyone.
- Peer-to-peer exposes player IPs and makes cheating trivial.

An authoritative server avoids all three problems. The cost is a small server.

### Tick and send rates
- **Server sim:** 90 Hz, the existing `rules.step`, so the feel is the same online and offline.
- **Client → server:** inputs are batched three ticks per packet (30 packets/s). Each packet repeats the last two batches to cover packet loss, at roughly 60 bytes per packet.
- **Server → client:** snapshots at 30 Hz. Each holds the fighters' position, velocity, yaw/pitch, hp, energy, state flags and active technique, plus projectiles, walls, ice and pickups. Each snapshot also carries the newest input tick it has applied for each player.
- **Events** (hits, KOs, surge, pickups) ride in the snapshot as a reliable list numbered by tick. They drive sounds and effects, so nothing plays twice or goes missing.

### Smoothness
1. **Your own fighter: prediction and reconciliation.** The client runs `tick` locally for its own fighter right away, with no input delay. When a snapshot arrives, the client resets to the server state at the acknowledged tick, then replays the inputs the server has not yet applied. A correction under 15 cm blends in over about 100 ms. A larger one, such as a knockback the client could not predict, snaps.
2. **Other fighters: interpolation.** They are drawn about 100 ms in the past (two snapshots plus jitter allowance) and interpolated between snapshots, with a short extrapolation if packets are late. The renderer already interpolates between sim steps (`view.render(..., acc / step)`), so this extends an existing path.
3. **Fair hits: lag compensation.** The server keeps about 250 ms of fighter positions. When an attack lands, it checks the hit against where the attacker saw the target, capped at 150 ms so a high-ping player cannot reach far back.
4. **Instant feedback.** Your own attack's sound, animation and camera kick play at once from the prediction. Hit confirms and damage numbers wait for the server, which takes one round trip. This is the usual compromise in action games.
5. **Adaptive buffer.** The interpolation delay adjusts to measured jitter: 70 ms on a clean line, up to about 200 ms on poor Wi-Fi.

### Bandwidth and CPU
- **Snapshot encoding:** binary, quantized and delta-coded against the last snapshot the client acknowledged.
  - Positions: int16 at 1 cm, which covers the ±60 m arena.
  - Velocities: int16 at 1 cm/s.
  - Angles: uint16.
  - Health, energy and similar values: uint8.
- **Size:** four fighters come to about 25 bytes each when moving and about 4 bytes when idle. With world objects, a snapshot is about 150 bytes, so **about 5 KB/s down and 2 KB/s up per player.** That runs fine on mobile networks.
- **Server CPU:** one match is one `Match` ticking 90 times a second with bot AI for empty seats, well under 1 ms per tick. One small server process can host dozens of rooms.
- **Client:** prediction replays at most about 20 ticks (around 220 ms of ping) of one fighter per snapshot. That costs little next to rendering.

## 3. Hosting (owner decision)

| Option | Pros | Cons |
|---|---|---|
| **Cloudflare Workers + Durable Objects (recommended)** | One Durable Object per room runs `sim.ts` directly. WebSockets, global edge, scales to zero. The free tier covers testing, and the paid plan is about $5 a month. It deploys from the same repo, and the client stays on GitHub Pages. | Needs a Cloudflare account. Ticking at 90 Hz in a Durable Object needs a timer loop, so the room cannot hibernate during a match, which is fine for short matches. |
| Colyseus or a plain Node `ws` server on Fly.io or Railway | A conventional game server with rooms and matchmaking built in. | It is always on and needs a region per continent for good ping. Roughly $5–20 a month. |
| PartyKit | A very easy room API. | It now runs on Cloudflare, so it is the same platform with an extra layer. |

Creating any account and choosing a paid plan is up to the owner. No account, key or service will be set up without a clear go-ahead.

## 4. Lobby and matchmaking
- **Play online → Quick match:** joins any open room of the chosen mode in the nearest region. The match starts at 2+ humans after a 20 s countdown, or at once when full. **Bots fill the empty seats**, which keeps rooms full at low player counts.
- **Private room:** a 5-letter code, such as `RIOT7`, plus a share link (`…/#room=RIOT7`). The host picks the mode, the map and whether bots play.
- **Identity:** a display name and a fighter pick, stored locally. No sign-in is needed for v1. A random player ID is kept in `localStorage` so a player who drops can rejoin.
- **Reconnect:** a player who drops has 20 s to rejoin. Meanwhile a bot plays their fighter, and the player takes it back on rejoining.
- **Fighter picks:** duplicate elements are allowed in Free-for-all. Teams modes pick one element per seat, so a team cannot stack.

## 5. Game modes

| Mode | Players | Rules | Why |
|---|---|---|---|
| **Riot (Free-for-all)**, the existing mode | 2–4, bots fill | First to 8 KOs or most KOs at 3:00 | Already balanced and tested; launches first. |
| **Duos** | 2v2 | Team KOs, first to 12. No friendly fire, but allies can ride each other's walls and ice. | Co-op plays to the elements: Earth walls, Water ice, Air lifts. |
| **Rift Control** | 2–4 or 2v2 | A capture zone moves around the map every 45 s. Standing in it alone scores; KOs only reset the zone. First to 100. | Rewards mobility and Surge timing over pure trading. It needs a zone object and a HUD ring, little new code. |
| **Duel** (private rooms only) | 1v1 | Best of 3 rounds, first to 3 KOs each. | For competitive friends and for testing balance. |

The sim changes needed: a `mode` field on `Match`, a team id on `Fighter`, a friendly-fire check where hits are applied, and a zone object for Rift Control. The bot AI needs a few lines to prefer enemies and, in Rift Control, the zone.

## 6. Three new maps

The first step is the `MapDef` refactor described below. Each map then gets its own solids, spawns, pickups and nav grid, its own site plan for Tab, and an art pass in the existing cel style. Each map should give a different element the edge, so no element dominates every map.

1. **Tidebreak Docks.** Container stacks and gantry cranes on a flooded pier at dusk, with shallow water lanes that slow everyone except Water. Long sightlines down the quay and tight lanes between containers. **Favours Water and Air.**
2. **Skyline Relay.** Three rooftops at different heights, joined by rails, gaps and lift vents, with neon billboards as cover. A fall sends you back to spawn with a short respawn. Very vertical. **Favours Air; Earth's ramps become shortcuts.**
3. **Foundry Underpass.** A molten-metal works under the overpass: conveyor floors that push you, furnace vents that flare on a timer (an `Hazard` type already exists), and heavy pillars. Close quarters. **Favours Fire and Earth.**

The current map, **Signal Works**, stays the default and the balance reference.

**`MapDef` refactor (Phase 0):** `level.ts` and `district.ts` export a `MapDef = { id, name, bounds, solids, spawns, spawnLanes, supplies, pads, steps, hazards, art }`. `Match` takes the MapDef in its constructor. The nav grid is built per map and cached. The renderer loads each map's art and models lazily, so the first download does not grow. The 64 sim checks run against every map.

## 7. Delivery phases

Each phase is tested in Chromium and WebKit and shipped on its own.

| Phase | What | Checks before shipping |
|---|---|---|
| **0. Groundwork** (offline, no server) | The `MapDef` refactor; `tick(inputs[])` with an input per fighter; `mode` and teams on `Match`; snapshot encode/decode, unit-tested by round-tripping a whole match. | All 64 sim checks still pass byte-for-byte on Signal Works. Offline play looks identical. |
| **1. Local netcode harness** | A Node server that runs rooms, plus a lag/jitter/loss simulator (0–300 ms, 0–5% loss). Two headless browsers play a scripted match. | Prediction error under 5 cm at 150 ms ping. No double or missing events. Bandwidth matches the estimate above. |
| **2. Online Riot (FFA)** | Hosting deployed. Quick match and private rooms with codes and links. Bots fill seats; reconnect works. HUD ping indicator. | A live 4-player test on mixed browsers and a phone. Reconnect test. |
| **3. Duos and Rift Control** | Team colours, ally outlines, zone visuals, scoring and bot behaviour. | Bot-only soak tests in each mode. |
| **4. Maps 1–3** | One map per release: geometry, nav, art, site plan, balance pass. | Sim checks per map. Bots finish matches without getting stuck. Frame rate on a mid-range laptop. |
| **5. Polish** | Region selection, rematch vote, Duel, spectating a room, basic abuse limits (input rate caps, server-side cooldown checks). | Load test: 50 bot-driven rooms on one host. |

## 8. Risks and mitigations
- **Prediction drift for complex moves** (Earth ramps, ice banking, ledge holds): these depend on world objects the client also predicts. Wall and ice spawns are predicted from your own inputs; the server's ids win at reconciliation. Phase 1's harness measures drift per technique.
- **Safari WebSocket behaviour when the tab is in the background:** pausing in place does not work online. A hidden tab hands its fighter to a bot until the player returns, as on reconnect.
- **Cheating:** the server is authoritative over damage, cooldowns, energy and position, so clients only send inputs. Speed hacks become impossible. Aim-assist cheats remain possible, as in any browser game.
- **Cost growth:** Durable Objects bill per request and duration. At the recommended host, a 3-minute 4-player match is roughly 0.1 cents.

## 9. Owner decisions needed
1. **Hosting:** Cloudflare (recommended), Fly.io, or something else. You create the account.
2. **Launch modes:** Riot first, then Duos and Rift Control (recommended), or a different order.
3. **Maps:** keep or change the three themes and names above.
4. **Player cap:** stay at 4 (recommended, since balance and the maps are sized for it) or raise it to 6.
