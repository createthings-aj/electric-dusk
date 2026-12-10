# Rift Riot multiplayer plan

Status: approved direction (December 9, 2026). The owner chose **Cloudflare** for hosting (they have an account) and a **4-player cap**, and asked for a mode order modelled on other games and for new map themes. Nothing is built yet.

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

## 3. Hosting: Cloudflare (decided)

| Option | Pros | Cons |
|---|---|---|
| **Cloudflare Workers + Durable Objects (recommended)** | One Durable Object per room runs `sim.ts` directly. WebSockets, global edge, scales to zero. The free tier covers testing, and the paid plan is about $5 a month. It deploys from the same repo, and the client stays on GitHub Pages. | Needs a Cloudflare account. Ticking at 90 Hz in a Durable Object needs a timer loop, so the room cannot hibernate during a match, which is fine for short matches. |
| Colyseus or a plain Node `ws` server on Fly.io or Railway | A conventional game server with rooms and matchmaking built in. | It is always on and needs a region per continent for good ping. Roughly $5–20 a month. |
| PartyKit | A very easy room API. | It now runs on Cloudflare, so it is the same platform with an extra layer. |

The owner has a Cloudflare account. Deploying needs `wrangler login` (the owner signs in in their own browser) and Durable Objects, which need the Workers Paid plan. Turning on the paid plan is the owner's call, made in the Cloudflare dashboard. Phases 0 and 1 need neither: they run locally.

## 4. Lobby and matchmaking
- **Play online → Quick match:** joins any open room of the chosen mode in the nearest region. The match starts at 2+ humans after a 20 s countdown, or at once when full. **Bots fill the empty seats**, which keeps rooms full at low player counts.
- **Private room:** a 5-letter code, such as `RIOT7`, plus a share link (`…/#room=RIOT7`). The host picks the mode, the map and whether bots play.
- **Identity:** a display name and a fighter pick, stored locally. No sign-in is needed for v1. A random player ID is kept in `localStorage` so a player who drops can rejoin.
- **Reconnect:** a player who drops has 20 s to rejoin. Meanwhile a bot plays their fighter, and the player takes it back on rejoining.
- **Fighter picks:** duplicate elements are allowed in Free-for-all. Teams modes pick one element per seat, so a team cannot stack.

## 5. Game modes, in launch order

The order follows what has worked for other small-arena games:
- **Launch with one queue, then add modes as a rotation.** Brawl Stars and Splatoon show a few modes at a time on a timer instead of a long list. A young game has few players, and every extra queue splits them and lengthens waits. Rift Riot starts with one Quick match queue. From Phase 3 a **Featured mode** rotates every few hours beside the always-on Riot queue.
- **Free-for-all first.** In Smash and Brawlhalla, casual free-for-all is the default and the mode new players learn on. It also tests the netcode with the fewest new rules.
- **2v2 second.** Brawlhalla's 2v2 is one of its most-played queues. Playing with a friend is the strongest reason to come back, and the elements already combine: Earth walls, Water ice, Air lifts.
- **An objective mode third.** Splatoon's Splat Zones, Overwatch's Control and Brawl Stars' Hot Zone give players who lose fights another way to win, which keeps matches close and less one-sided.
- **1v1 last.** A ranked or competitive 1v1 only pays off once there are enough players to match evenly, as it did in fighting games after their casual launch.

| # | Mode | Players | Rules | Ships in |
|---|---|---|---|---|
| 1 | **Riot** (free-for-all, the existing mode) | 4, bots fill | First to 8 KOs, or most KOs at 3:00 | Phase 2 |
| 2 | **Tag Team** (2v2) | 2v2 | First team to 12 KOs. No friendly fire; allies can use each other's walls, ice and lifts. Queue with a friend by room code. | Phase 3 |
| 3 | **Rift Control** (moving zone) | 2v2 or 4 FFA | A zone opens somewhere new every 40 s. Holding it uncontested scores; first to 100. KOs only clear the zone. | Phase 3, as the first Featured mode |
| 4 | **Duel** (1v1) | 1v1 | Best of 3 rounds, first to 3 KOs each round. Private rooms first, a ranked queue later. | Phase 5 |

The cap stays at **4 players** in every mode, as decided: the balance, spawn lanes and map sizes are built for it.

The sim changes needed: a `mode` field on `Match`, a team id on `Fighter`, a friendly-fire check where hits are applied, and a zone object for Rift Control. The bot AI needs a few lines to prefer enemies and, in Rift Control, the zone.

## 6. Three new maps

Every map keeps the dusk-and-neon street look and the 4-player size of Signal Works. Each has **one signature event**, like the moving pieces in Splatoon and Fortnite maps, so the map changes as the match goes on. Each also gives a different element the edge, so no fighter is best everywhere.

1. **Monsoon Market.** A night market on stilts over a flooded canal in a typhoon. Paper lanterns, tarp awnings you can bounce off, noodle stalls as cover, and a footbridge across the middle.
   - **Event: the Surge Tide.** Every 60 s the canal rises for 15 s and floods the lower lanes. Water fighters ride it faster; everyone else wades and heads for the rooftops.
   - **Favours Water and Air.**
2. **Broadcast Peak.** The roof of a TV mast above the city. There are three tiers of rooftop with antenna rails to grind, and giant hologram billboards that rotate and act as moving cover. Falling off the edge counts as a KO for whoever last hit you.
   - **Event: Prime Time.** At 2:00 and 1:00 a spotlight sweeps the roof, and a fighter in it gains Surge twice as fast.
   - **Favours Air; Earth's ramps become shortcuts between tiers.**
3. **Last Train Depot.** An abandoned subway terminal turned into an underground fight club, with platforms, tracks, a shuttered ticket hall and a glowing forge where the old maintenance shop was. Close quarters and heavy pillars. It echoes the train that already runs over Signal Works.
   - **Event: the Express.** About every 45 s a warning horn sounds, platform lights flash, and a ghost train runs down the centre track. It knocks back anyone on the rails, which makes a KO for whoever last hit them.
   - **Favours Fire and Earth.**

**Signal Works** stays the default map and the balance reference. Maps join the rotation one per release, in Phase 4. The plan is to ship Last Train Depot first, since its tight layout is the quickest to balance with bots.

**`MapDef` refactor (Phase 0):** `level.ts` and `district.ts` export a `MapDef = { id, name, bounds, solids, spawns, spawnLanes, supplies, pads, steps, hazards, art }`. `Match` takes the MapDef in its constructor. The nav grid is built per map and cached. The renderer loads each map's art and models lazily, so the first download does not grow. The 64 sim checks run against every map.

## 7. Delivery phases

Each phase is tested in Chromium and WebKit and shipped on its own.

| Phase | What | Checks before shipping |
|---|---|---|
| **0. Groundwork** (offline, no server) | The `MapDef` refactor; `tick(inputs[])` with an input per fighter; `mode` and teams on `Match`; snapshot encode/decode, unit-tested by round-tripping a whole match. | All 64 sim checks still pass byte-for-byte on Signal Works. Offline play looks identical. |
| **1. Local netcode harness** | A Node server that runs rooms, plus a lag/jitter/loss simulator (0–300 ms, 0–5% loss). Two headless browsers play a scripted match. | Prediction error under 5 cm at 150 ms ping. No double or missing events. Bandwidth matches the estimate above. |
| **2. Online Riot (FFA)** | Hosting deployed. Quick match and private rooms with codes and links. Bots fill seats; reconnect works. HUD ping indicator. | A live 4-player test on mixed browsers and a phone. Reconnect test. |
| **3. Tag Team, Rift Control and the Featured rotation** | Team colours, ally outlines, zone visuals, scoring and bot behaviour. | Bot-only soak tests in each mode. |
| **4. Maps 1–3** | One map per release: geometry, nav, art, site plan, balance pass. | Sim checks per map. Bots finish matches without getting stuck. Frame rate on a mid-range laptop. |
| **5. Polish** | Region selection, rematch vote, Duel, spectating a room, basic abuse limits (input rate caps, server-side cooldown checks). | Load test: 50 bot-driven rooms on one host. |

## 8. Risks and mitigations
- **Prediction drift for complex moves** (Earth ramps, ice banking, ledge holds): these depend on world objects the client also predicts. Wall and ice spawns are predicted from your own inputs; the server's ids win at reconciliation. Phase 1's harness measures drift per technique.
- **Safari WebSocket behaviour when the tab is in the background:** pausing in place does not work online. A hidden tab hands its fighter to a bot until the player returns, as on reconnect.
- **Cheating:** the server is authoritative over damage, cooldowns, energy and position, so clients only send inputs. Speed hacks become impossible. Aim-assist cheats remain possible, as in any browser game.
- **Cost growth:** Durable Objects bill per request and duration. At the recommended host, a 3-minute 4-player match is roughly 0.1 cents.

## 9. Decisions

Decided by the owner: Cloudflare hosting, a 4-player cap. The mode order and map themes above are proposals the owner asked for.

Still the owner's call:
1. Approving the mode order and map names above, or changing them.
2. Turning on Workers Paid for Durable Objects before Phase 2. Phases 0 and 1 don't need it.
