# Rift Riot — borrowable technique research (cited)

Compiled 2026-12-10. Web research only. Techniques only; no characters, art, UI or levels are to be copied from any referenced game.

**Verification legend**
- **[fetched]** = page opened and read in this session; numbers come from the page unless noted.
- **[search-only]** = URL returned by a web search and its snippet read, but the page itself was not opened. Treat details as leads.
- **[unverified – not fetched]** = URL found but could not be opened (error/paywall/403), or content is behind a video I could not watch.
- "(from memory)" marks any number or detail that is my recollection, not something read on the page.

**Hard rule applied to every entry:** approved moves, signatures and movement feel must not change. Each entry says whether the technique is render-side/cosmetic or what must be done to keep it timing-neutral. General pattern: *the 90 Hz sim and its authored frame data stay untouched; everything below reads sim state and decorates it in the render layer.*

---

## 1. Game feel / "juice"

### 1.1 Math for Game Programmers: Juicing Your Cameras With Math — Squirrel Eiserloh (SMU Guildhall), GDC 2016
- URLs: https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing [search-only; Vault listing] · write-up https://gamedeveloper.com/programming/video-sprucing-up-cameras-with-math [fetched; Jan 3 2018; links the free video https://www.youtube.com/watch?v=tu-Qe66AvtY, video itself not watched]
- Technique: "trauma" camera shake. Events add to a 0..1 trauma value; trauma decays linearly; actual shake = trauma^2 (or ^3); offsets come from smooth noise (not per-frame random) so shake stays coherent in slow-mo/hit-stop; rotational shake preferred in 3D because translating a camera can push it through geometry (attendee recap, blogs.jccc.edu, search-only). The fetched article only confirms the talk covers several kinds of shake, smoothing and framing; the trauma specifics are confirmed through 1.2, which implements the talk.
- Fit: Rift Riot has both first- and third-person cameras; rotation-only shake (small pitch/yaw/roll) is safe in FP and will not clip arena walls. One trauma accumulator per local camera lets four fighters' hits stack without runaway shake (clamp at 1).
- Caution: apply to the render camera only, after the sim/camera-follow solve; never feed shaken transforms back into aim or hit detection.

### 1.2 Bevy "2D Screen Shake" example (reference implementation of the Eiserloh model) — Bevy contributors
- URL: https://bevy.org/examples/camera/2d-screen-shake/ [fetched]
- Technique, with the example's constants: trauma in [0,1]; `TRAUMA_EXPONENT = 2.0`; `TRAUMA_DECAY_PER_SECOND = 0.5` (full trauma gone in 2 s); `MAX_ANGLE = 10°`; `MAX_TRANSLATION = 20` px; `NOISE_SPEED = 20`; +0.4 trauma per event; rotation/x/y sample the same 1D Perlin noise at offsets +0/+100/+200; the unshaken transform is restored at the start of each frame and shake is applied late, so game logic never sees it.
- Fit: directly portable to a three.js camera rig; scale MAX_ANGLE down hard for first person (start around 1–2°, my suggestion, not from the page). The "restore then re-apply late" ordering is exactly the render-side isolation the owner's rule needs.
- Caution: none for timing if kept post-sim. Offer a shake-intensity slider (kids/motion sensitivity).

### 1.3 The Art of Screenshake — Jan Willem Nijman (Vlambeer), Control Conference Amsterdam / INDIGO Classes, 2013
- URL: https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games [fetched; Alex Wawro, Jan 2 2014]
- Technique: ~30 small additive tweaks to a plain shooter, each one feedback-only. The article names two: kick the screen slightly opposite to the firing direction, and give enemies a 33% chance of a harmless death explosion. From memory (not on the page): the talk's list also includes bigger projectiles, muzzle flash, impact effects, hit animation, camera lerp/lead, a few frames of "sleep" on hit, permanence (debris/corpses stay), and more bass.
- Fit: directional kick (camera nudged along the hit vector, then spring back) suits a FP arena fighter better than symmetric noise; permanence maps to lingering scorch/ice/dust decals from elemental attacks.
- Caution: Nijman's "sleep" is a whole-game pause. In an authoritative online match do not pause the sim; see 1.5/1.6 for a render-only version.

### 1.4 Juice It or Lose It — Martin Jonasson & Petri Purho, GDC Europe 2012
- URLs: https://gdcvault.com/play/1016789/Juice-It-or-Lose [search-only] · video id cited by a lecture deck in search results: https://www.youtube.com/watch?v=Fy0aCDmgnxg [unverified – not fetched]
- Technique (from search snippets of secondary sources): take a bare block-breaker and layer tween/easing on position, rotation and scale; squash/stretch on impact; screen shake; trails; particles; randomised small delays so things do not pop in on the same frame; sound per event.
- Fit: the "ease everything, never snap" rule applies directly to HUD elements, pickup spawns, KO banners and arena props. Staggered delays (10–50 ms, my suggestion) make four simultaneous HUD updates readable.
- Caution: tween visuals only; do not ease anything the sim reads (hitboxes, positions).

### 1.5 "Eight Hit Stop Techniques" (and "Stop for Big Moments!") — Masahiro Sakurai on Creating Games, 2022
- URL (write-up): https://nintendowire.com/news/2022/12/12/this-week-in-sakurai-12-5-12-11-fine-tuning-hit-stop-and-cheating-the-system/ [fetched; videos themselves not watched]
- Technique — the eight points as listed: (1) shake the struck character more; (2) do not move the hitbox; (3) shake horizontally on the ground, vertically in the air; (4) reduce the shake gradually; (5) control the amount of hit stop; (6) interpolate into the damage pose; (7) keep the attacker moving slightly; (8) vary shake with camera distance.
- Fit: every item is implementable on the *render pose* of a procedural character: a decaying mesh-space offset on the victim (axis chosen by grounded/airborne state already in the sim), a tiny continued drift on the attacker's limb, amplitude scaled by distance to the local camera so far-away hits still read.
- Caution: point (2) is the important one for the owner's rule — the shake is a visual offset on the mesh root, hitboxes stay where the sim put them. If Rift Riot's sim does not already contain hit-stop, add it only as a presentation effect (see 1.6), not as sim frames.

### 1.6 Hitlag — SmashWiki (community-documented formulas for the Smash series)
- URL: https://www.ssbwiki.com/Hitlag [fetched]
- Technique: freeze length scales with damage `d`. Melee: `floor(d/3 + 3)` frames, cap 20. Brawl/Smash 4: `floor((d × 0.3846154 + 5) × h)` cap 30. Ultimate: `floor((d × 0.65 + 6) × h …)` cap 30, plus a player-count multiplier that shortens long freezes in crowded matches (2 players 1.0, 3 = 0.925, 4 = 0.862). Electric attacks ×1.5. A 15% hit gives 8 frames in Melee, 10 in Brawl/4, 15 in Ultimate (60 fps frames). Attacker freezes on the hit frame; victim shakes.
- Fit: Rift Riot is a 4-fighter FFA, so the Ultimate idea of shortening freezes as player count rises is directly relevant (long freezes are disruptive when three other fights continue). Element-specific multipliers (e.g. longer for Earth, snappier for Air) are a cheap identity lever. Convert frames to time: Melee's 8 frames = 133 ms = 12 ticks at 90 Hz.
- Caution: this is the highest-risk item for the hard rule. In Smash, hitlag is real sim time for attacker and victim and changes combos. For Rift Riot keep it **render-only**: hold the two involved fighters' *displayed* poses for N ms while the sim continues, then blend the display back to sim state over a few frames (1.5 point 6). No tick counts, cooldowns or snapshots change.

### 1.7 Rivals of Aether — hitpause / landing-lag conventions (Rivals Academy glossary; official `get_hitstop_formula` doc)
- URLs: https://rivals-academy.pages.dev/library/glossary [fetched; community] · https://rivalsofaether.com/get_hitstop_formula/ [search-only; official workshop doc]
- Technique: `hitpause = Base_Hitpause + Hitpause_Scaling × Percent_After_Hit × 0.05 + Extra_Hitpause`, rounded up; "Extra" applies to the victim only (asymmetric freeze); a 20-frame "galaxy" freeze is forced when the game predicts a kill on every DI option. Whiffed aerials carry ~1.5× the landing lag of ones that hit.
- Fit: per-move authored base + scaling is a good *data shape* for a cosmetic freeze table (per signature attack: base ms, scaling by victim damage, extra victim-only ms). The KO-prediction freeze is a strong, purely presentational finisher cue: if the authoritative server says the hit is lethal, play a longer freeze + flash.
- Caution: whiff-lag and landing-lag rules are gameplay changes — do not import. Only the freeze-length data model is borrowed, and only render-side.

### 1.8 Game Feel — Steve Swink (book 2008; article "Game Feel: The Secret Ingredient")
- URL: https://www.gamedeveloper.com/design/game-feel-the-secret-ingredient [search-only; not fetched] 
- Technique: frames feel as real-time control + simulated space + polish. Secondary summaries attribute a ~100 ms response window to the book; I could not confirm that number on a primary page.
- Fit: gives the audit order for "smoother": first confirm input-to-photon latency under prediction (control), then collision/contact response (space), then decoration (polish). Everything in this document is the third bucket.
- Caution: none; it is a checklist, not a mechanic.

---

## 2. Cel / toon rendering

### 2.1 GuiltyGear Xrd's Art Style: The X Factor Between 2D and 3D — Junya C. Motomura (Arc System Works), GDC 2015
- URLs: https://gdcvault.com/play/1022031/GuiltyGearXrd-s-Art-Style-The [search-only] · handout PDF https://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf [unverified – connection refused] · third-party machine summary of the video https://videohighlight.com/v/yhGjCzxJV3E [fetched; treat as secondary]
- Technique (from the fetched summary): inverted-hull outlines (darker mesh copy pushed along normals) chosen over post-process because artists can preview and control them; vertex colour channels drive outline and lighting thresholds; hand-edited, unit-length normals (especially faces); hull and shading use separate normals; no normal maps; two textures (lit base + shade tint), specular derived from them; self-shadow dropped as uncontrollable, shadow regions painted into vertex data; each character lit by its own light, independent of the stage; limited animation where each frame is a posed key; hit effects are 2D image sequences that switch every frame; jump smoke modelled frame by frame. ~40k tris and ~500 bones per character. From memory (not confirmed on a fetched page): one vertex-colour channel scales outline width per vertex and another offsets depth of the hull to hide lines in creases.
- Fit: Rift Riot's characters are generated in code, so per-vertex data is free: write an outline-width attribute at build time (thin at fingers, eyes, cords; thick at silhouette and oversized hands/shoes) and author normals analytically (e.g. spherical normals for heads so the shadow terminator is a clean curve across facets). A per-fighter light direction (not the arena's) keeps each fighter's shading readable from any arena position.
- Caution: "limited animation/held frames" must only resample the *display* of baked signature clips or VFX; the sim keeps 90 Hz. Do not hold locomotion poses — it would read as stutter in first person.

### 2.2 3D Toon Rendering in Hi-Fi RUSH — Kosuke Tanaka & Takashi Komada (Tango Gameworks), GDC 2024
- URLs: https://gdcvault.com/play/1034330/3D-Toon-Rendering-in-Hi [fetched; session overview] · https://80.lv/articles/the-making-of-hi-fi-rush-s-3d-toon-rendering-style [fetched; Jul 10 2024]
- Technique: toon applied to the *whole world*, not just characters; custom G-buffer-style passes stylised and combined in post ("comic shader", toon lights); separate dynamic/static shadow-map strategies; dedicated face-shadow handling; target 60 fps at native resolution. Neither page gives shader-level numbers.
- Fit: the unifying idea — environment and characters share one ramp/line language — addresses "cleaner" more than any character-only fix: run arena geometry through the same stepped ramp and a thinner outline so graffiti surfaces and fighters belong together. Static shadows baked once for the arena, dynamic only for fighters.
- Caution: none for timing. A full deferred pipeline is too heavy for WebGL2 on WebKit; borrow the art rule, not the architecture.

### 2.3 MeshToonMaterial (gradientMap) — three.js docs
- URL: https://threejs.org/docs/pages/MeshToonMaterial.html [fetched]
- Technique: a 1×N gradient texture is the toon ramp; it must use `NearestFilter` for min and mag or the bands blur. (Fetch summary adds, from shader source rather than the docs page: N·L indexes the ramp, no mipmaps, default without a map is a two-tone split.)
- Fit: a 3–4 texel `DataTexture` per element gives each fighter its own shadow tint/step position at zero shader cost, and stays inside one material program (ramp is a uniform texture, not a define).
- Caution: none.

### 2.4 How to render full outlines as a post process — Omar Shehata, 2021
- URLs: https://discourse.threejs.org/t/how-to-render-full-outlines-as-a-post-process-tutorial/22674 [fetched] · article https://omar-shehata.medium.com/how-to-render-outlines-in-webgl-8253c14724f9 and code https://github.com/OmarShehata/webgl-outlines/tree/main/threejs [linked from the thread; not fetched]
- Technique: screen-space edges from depth + normal buffers with tunable normal bias/multiplier and depth multiplier; catches interior creases that an inverted hull cannot. Costs: an extra normal pass, an AA pass (FXAA in the base version), a further pass for per-object outlines, and unavoidable screen-space artefacts/missed edges.
- Fit: decision aid. For four faceted characters, inverted hull is cheaper and artist-controllable (2.1); post-process only earns its cost if the *arena* needs crease lines too. A hybrid (hull on fighters, no post) keeps MSAA usable and avoids a second scene pass on WebKit. For constant on-screen thickness with a hull, offset in clip space scaled by `w` (general knowledge; not from this page).
- Caution: none for timing; performance risk on mobile WebKit.

### 2.5 Spider-Verse "on twos" / stepped animation — Sony Pictures Imageworks coverage
- URLs: https://www.creativebloq.com/features/how-into-the-spider-verse-got-its-mind-blowing-look · https://www.slashfilm.com/562748/into-the-spider-verse-technique [both search-only]
- Technique (snippets): characters mostly held for two frames (≈12 fps) on a fluid scale rather than a strict rule; no motion blur — every frame sharp; speed conveyed by smears/2D overlays; simulation (hair/cloth) needed special handling because skipped frames break it.
- Fit: apply stepping to **VFX and impact flashes** (flipbook-rate elemental bursts at 12–15 fps over a 60+ fps game) and to smear meshes on signature attacks, not to bodies. The cloth caveat matters: Rift Riot's spring bones (section 3) must be stepped every frame regardless of any held pose.
- Caution: stepping character poses changes perceived move timing in a fighter; keep it to effects.

### 2.6 Dragon Ball FighterZ / Arc System Works keyframe approach
- URL: https://www.cinemablend.com/games/1671520/why-dragon-balls-latest-game-has-2d-combat [search-only]
- Technique (snippet): animators hand-key only the frames that will actually be shown, imitating sprite animation. I found no CEDEC/primary technical source this session.
- Fit: for *baked signature clips* only — bake them with a few strong held key poses plus a smear frame at the fastest point, then play back unchanged. That is a re-bake of display curves with identical total length and hit frame.
- Caution: any re-bake must preserve startup/active/recovery tick counts exactly; verify by diffing hit-frame tick before/after.

### 2.7 Zelda-style two-band toon + rim — community analyses (no primary Nintendo source found)
- URLs: https://lib.rs/crates/bevy_wind_waker_shader · https://www.gamedev.net/tutorials/programming/graphics/toon-shader-using-unity-r5095 [both search-only; original URL surfaced on a gamedev.net subdomain]
- Technique (snippets): two lightness bands; specular and a fresnel rim added on top; rim applied only on surfaces facing the main light so it reads as a lit edge rather than a glow; Wind Waker itself supported a single light.
- Fit: masking the fresnel rim by N·L gives a crisp "sun edge" that separates fighters from a busy graffiti backdrop without a post pass; one directional light per fighter matches 2.1.
- Caution: none.

### 2.8 Jet Set Radio / Bomb Rush Cyberfunk — art-direction references
- URLs: https://en.wikipedia.org/wiki/Jet_Set_Radio · https://toucharcade.com/2023/12/14/bomb-rush-cyberfunk-interview-game-director-dion-koster-career-soundtrack-vinyl-physical-release-switch-iam8bit-skybound/ [both search-only]
- Technique (snippets): JSR used thicker lines on objects meant to stand out; Koster's interview is noted for the game's UI; influences cited elsewhere (Edge profile) are graffiti/dance/skate culture first. No technical pipeline detail was found — I am not claiming any.
- Fit: "line weight = importance" is a usable rule: fighters thickest, interactables medium, static arena thin or none.
- Caution: references for principle only; nothing visual may be reproduced.

---

## 3. Procedural secondary animation

### 3.1 Spring-It-On: The Game Developer's Spring-Roll-Call — Daniel Holden (theorangeduck), Mar 4 2021
- URL: https://theorangeduck.com/page/spring-roll-call [fetched]
- Technique, exact forms from the page: frame-rate-independent damper `x = lerp(x, g, 1 − 2^(−dt/halflife))`; critically damped spring with `d = 4·ln2/halflife`, `y = d/2`, `j0 = x − g`, `j1 = v + j0·y`, `e = exp(−y·dt)`, `x = e·(j0 + j1·dt) + g`, `v = e·(v − j1·y·dt)`; `fast_negexp(x) ≈ 1/(1 + x + 0.48x² + 0.235x³)`; stiffness from frequency `s = (2πf)²`; damping ratio `d/(2√s)`. Also covers double, timed, velocity and quaternion springs and inertialisation.
- Fit: the exact (closed-form) update is unconditionally stable at any dt, so the same code works on a 144 Hz desktop and a 30 fps phone without the cords/hems exploding. Use half-life as the only tuning knob per accessory (e.g. hair lock 0.08 s, jacket hem 0.15 s — my starting guesses, not from the page). Inertialisation is the right tool for blending from procedural locomotion into a baked signature clip without a pop.
- Caution: run these on render dt for cosmetic bones only. Inertialising *into* a signature must offset the displayed pose only; the clip's own timeline starts on the sim tick it always did.

### 3.2 VRMC_springBone 1.0 specification — VRM Consortium
- URL: https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_springBone-1.0/README.md [fetched]
- Technique (reference algorithm, per joint, parent-to-child order): `inertia = (currentTail − prevTail) × (1 − dragForce)`; `stiffness = dt × parentWorldRot × initialLocalRot × boneAxis × stiffnessForce`; `external = dt × gravityDir × gravityPower`; `nextTail = currentTail + inertia + stiffness + external`; then re-normalise to bone length; then for each sphere/capsule collider push out by penetration and re-apply the length constraint; finally rotate the bone from rest axis to the new tail direction. Parameters: `stiffness ≥ 0`, `dragForce 0..1`, `gravityPower`, `gravityDir`, `hitRadius`. Optional "center" space so inertia is measured relative to a chosen node.
- Fit: this is the cheapest credible model for hair locks, ribbon tails, headphone cords and sleeve ends: one vec3 pair per joint, no solver. Colliders: 1 head sphere + 1 torso capsule + 2 forearm capsules per fighter is enough to stop hair/cords clipping the oversized hands. The "center" option matters for dashes: measure inertia relative to the fighter root so a 90 Hz dash does not whip cords to full extension.
- Caution: purely cosmetic if it only writes accessory bone rotations. Note drag is per-step, not per-second, in the spec — step it at a fixed sub-rate (see 3.3) or it will behave differently at different frame rates.

### 3.3 three-vrm `VRMSpringBoneJoint.update()` — pixiv
- URL: https://github.com/pixiv/three-vrm/blob/dev/packages/three-vrm-springbone/src/VRMSpringBoneJoint.ts [fetched]
- Technique: a three.js/TypeScript implementation of 3.2. Notable details: drag applied as a fixed `(1 − dragForce)` multiplier per update (not dt-scaled) while stiffness and gravity are multiplied by `delta`; module-level scratch `Vector3/Matrix4/Quaternion` reused every call (zero per-frame allocation); writes `matrixWorld` manually with `matrixAutoUpdate` off.
- Fit: same stack as Rift Riot — a direct pattern for allocation-free secondary motion. Because drag is not dt-scaled, drive it from a fixed accumulator (e.g. 60 Hz steps, interpolate the tail for display) to get identical sway on all devices.
- Caution: do not import the package's VRM loader assumptions; borrow the update structure. Cosmetic only.

### 3.4 Advanced Character Physics — Thomas Jakobsen (IO Interactive), GDC 2001 (Gamasutra reprint 2003)
- URL: https://gamedeveloper.com/programming/advanced-character-physics [fetched]
- Technique: position Verlet `x' = 2x − x_prev + a·dt²` (lower the 2 to ~1.99 for drag); distance ("stick") constraints solved by moving both particles half the error, iterated; "3 to 4" iterations usually enough, cloth often 1; square-root-free constraint via first-order expansion around rest length; collisions by projecting particles out of obstacles, velocity follows implicitly.
- Fit: for *ribbon tails and jacket hems* that need width (two parallel particle rows + cross sticks) rather than single chains. With ~8–12 particles per ribbon and 2 iterations it is trivially cheap for four fighters, and projection against the same capsules as 3.2 keeps it stable when a fighter is launched.
- Caution: cosmetic. Clamp per-step displacement when a fighter teleports/respawns (reset `x_prev = x`) or the ribbon will streak across the arena.

### 3.5 Animation Bootcamp: An Indie Approach to Procedural Animation — David Rosen (Wolfire), GDC 2014
- URLs: https://gdcvault.com/play/1020583/Animation-Bootcamp-An-Indie-Approach [linked from article; not fetched] · https://gamedeveloper.com/design/video-an-indie-approach-to-procedural-animation [fetched; May 5 2014 — page gives only the overview]
- Technique: very few key poses, with code generating the in-betweens. From memory of the talk (not on the fetched page): gait driven by a "wheel"/distance phase so feet match ground speed; pose-to-pose blending with springy (overshooting) interpolation; whole-body lean derived from acceleration; bounce offset synced to stride.
- Fit: Rift Riot already computes locomotion from gait phase, so the cheap wins are additive layers on top: acceleration-driven torso lean, a damped vertical bob on the hips keyed to gait phase, and spring overshoot on start/stop. All read velocity/acceleration from the sim and write only to the displayed skeleton.
- Caution: lean and bob must not move the collision capsule or camera anchor in first person (or mask them for the local FP view), otherwise aim feel changes.

### 3.6 Giving Personality to Procedural Animations using Math — t3ssel8r, 2022
- URL: https://www.youtube.com/watch?v=KPoeNZZ6H4s [unverified – not fetched; video id taken from a mirror URL in search results]
- Technique (search snippets + author notes summarised there): second-order follower with three artist parameters — `f` (natural frequency, speed of response), `ζ` (damping: <1 overshoots/vibrates, ≥1 settles), `r` (initial response: 0 smooth start, 1 immediate, >1 overshoot, <0 anticipation); integrated with semi-implicit Euler. From memory: `k1 = ζ/(πf)`, `k2 = 1/(2πf)²`, `k3 = rζ/(2πf)`, with k2 clamped per step for stability.
- Fit: one tiny class gives *personality per element* for anything that follows a target: Air's headgear trailing with r<0 anticipation, Earth's heavy shoulders with low f and ζ>1, HUD widgets that overshoot into place. Complements 3.1 (Holden's exact springs are the more robust integrator; t3ssel8r's parameterisation is the nicer authoring surface).
- Caution: cosmetic followers only. Use the k2 clamp or sub-step — at low mobile frame rates the naive Euler form diverges.

### 3.7 The Rain World Animation Process — Joar Jakobsson & James Therrien (Videocult), GDC 2016
- URLs: https://gamedeveloper.com/art/video-animating-i-rain-world-i-and-its-many-squishy-stretchy-creatures [fetched; Jul 17 2017; links https://www.youtube.com/watch?v=sVntwsrjNe4, video not watched] · https://unity.com/blog/exploring-procedural-design-rain-world [fetched; Sep 25 2025]
- Technique (Unity post): the gameplay body is just two physics chunks at a fixed distance; limbs and tail are *cosmetic*, drawn on top and animated procedurally from inputs and body motion.
- Fit: validates the exact separation Rift Riot needs — a minimal authoritative body, with all articulation as a decoupled cosmetic layer. Concretely: hands/feet seek targets derived from sim state; if a target is unreachable the limb lags and catches up, which reads as weight rather than error.
- Caution: none if the layer is one-way (sim → visuals).

### 3.8 IK Rig — Alexander Bereznyak (Ubisoft Toronto), nucl.ai 2015 / GDC 2016
- URLs: https://gdcvault.com/play/1022984/IK-Rig-Procedural-Pose [search-only] · interview https://80.lv/articles/how-ubisoft-revolutionises-animation-in-games [fetched; Apr 21 2016]
- Technique: store animation as a small set of IK targets/chains (hands, feet, pelvis…) instead of full bone hierarchies; per-frame "rules" modify those targets (weight carried, injury, crouch) and an IK solve produces the pose; one clip then serves many body proportions.
- Fit: four fighters with different proportions and oversized hands/shoes can share baked signature clips if clips are stored as end-effector targets + a few pole hints; proportions are absorbed by the solve. Rules can add cosmetic variation (low-health slump, elemental stance offsets) without new clips.
- Caution: retargeting changes reach. Keep hitboxes driven by the sim's authored volumes, not by the solved hand position, so an IK change cannot alter what a move hits.

### 3.9 Stride / orientation warping — Unreal Engine "Pose Warping" docs (technique popularised by Laurent Delayen's Paragon talk, nucl.ai 2016)
- URLs: https://dev.epicgames.com/documentation/en-us/unreal-engine/pose-warping-in-unreal-engine [fetched] · Paragon talk listed in https://www.gamedeveloper.com/programming/most-inspiring-game-animation-tech-talks-of-2016 [search-only; talk not found/watched]
- Technique: `stride scale = actual locomotion speed ÷ speed the animation was authored for` (1 = unchanged, 0.5 halves the stride, 2 doubles); scale is clamped and interpolated with separate rise/fall speeds; feet are moved by IK along the stride direction and the pelvis is pulled down with a spring so legs do not over-extend; orientation warping twists the lower body toward the travel direction (default clamp 90°) and distributes counter-rotation up the spine so one forward cycle covers strafes.
- Fit: the direct fix for foot sliding in a gait-phase system: either advance gait phase by distance travelled (phase += speed·dt / strideLength) or keep cadence and scale stride length by the ratio above, clamped (≈0.75–1.25 is a common comfort band — my number, the page gives none). Add foot planting: while a foot's phase is in stance, lock its world position and let IK absorb the body motion.
- Caution: this changes how feet are *drawn*, not how fast the fighter moves — keep capsule velocity authoritative and warp the skeleton to it, never the reverse. In first person, exclude camera-attached bones from pelvis drop.

---

## 4. VFX / particles

### 4.1 League of Legends VFX Style Guide — Riot Games, 2017
- URLs: official PDF https://nexus.leagueoflegends.com/wp-content/uploads/2017/10/VFX_Styleguide_final_public_hidpjqwx7lqyx0pjj3ss.pdf [search-only; the blog post URL now redirects to the site home] · summary https://www.vfxapprentice.com/blog/10-league-of-legends-vfx-design-tips [fetched]
- Technique (as summarised): primary (gameplay-carrying) elements get high value contrast, high opacity, clean silhouette; secondary elements get lower value, lower opacity, softer shapes; effect scale/intensity ranked by ability importance; avoid pure 0% and 100% values in the body and reserve the peak for the impact flash; VFX may be more saturated than environment; one dominant hue with a small desaturated complement; hand-drawn shapes over noisy/photographic textures; brightest, sharpest part on the leading edge; non-linear timing in three beats — short anticipation, impact peaking within the first quarter of lifetime (secondary summary's figure), quick dissipation; keep effects short to limit clutter and overdraw.
- Fit: a ready-made rubric for four elements in an FFA: one dominant hue per element, hitbox-true primary shape at full contrast, everything else demoted. "Dissipate fast" doubles as an overdraw budget on WebKit. An intensity ladder (jab < special < signature) keeps signatures legible when four fighters fire at once.
- Caution: the *visual* anticipation beat must sit inside the move's existing startup frames; do not lengthen startup to fit an effect.

### 4.2 Stylized VFX in RiME — Simon Trümpler (talk 2017, extended at Unreal Fest Europe 2018) and simonschreibt.de
- URLs: https://simonschreibt.de/gat/stylized-vfx-in-rime/ [fetched; Jun 7 2017 with later updates; mostly video, little text] · https://www.unrealengine.com/events/unreal-fest-europe-2018/stylized-vfx-in-rime [search-only]
- Technique: stylised fire/smoke built from simple meshes with scrolling noise textures and UV distortion instead of simulated flipbooks; alpha erosion (threshold an eroding mask for fade-out rather than lowering opacity); vertex colour gradients with adjustable hardness to shape edges; geometry + manipulated normals for lit, volumetric-looking smoke (the last from search summaries).
- Fit: mesh + shader effects suit a code-built, texture-light game: a few low-poly cones/rings/ribbons per element with a shared procedural-noise shader, hard-thresholded for a cel look. Alpha erosion with `alphaTest`/discard avoids sorted transparency — which the three.js tips page (7.2) flags as slow — and gives crisp toon edges.
- Caution: none for timing.

### 4.3 Guilty Gear Xrd effects approach (from the talk in 2.1)
- URL: https://videohighlight.com/v/yhGjCzxJV3E [fetched; secondary summary]
- Technique: hit sparks are 2D image sequences advanced one image per displayed frame; smoke puffs are modelled per frame rather than simulated — effects are *posed*, like the characters.
- Fit: for impact frames, a 3–5 frame authored mesh/flipbook sequence (flash → star/ring → shards) reads sharper against cel shading than a particle burst; pair it with 1.6's display freeze so the first image is held during the freeze.
- Caution: cosmetic; trigger from the sim's hit event, never drive the hit from the effect.

### 4.4 Readable-VFX leads not verified this session
- URLs: "Attention Overload: Creating Readable VFX" https://gdcvault.com/play/1034360/Attention-Overload-Creating-Readable-VFX [search-only; content not read] · Hi-Fi Rush interview https://www.unrealengine.com/en-US/developer-interviews/hi-fi-rush-was-inspired-by-shaun-of-the-dead-and-futurama [unverified – 403].
- Note: I could not find a GDC talk titled "The Visual Effects of Overwatch" and am not citing one. These two are leads for a later pass, not sources for claims.

### 4.5 Points vs InstancedMesh for particles — three.js forum
- URLs: https://discourse.threejs.org/t/better-performance-instanced-mesh-or-points/20293 · https://discourse.threejs.org/t/to-create-larger-amounts-of-particles-more-than-like-100-000-which-method-is-the-best-to-do-so-three-points-or-three-instancedmesh-or-three-mesh/73109 [both search-only]
- Technique (snippets): `Points` = one vertex per particle and one draw call, cheapest for camera-facing sprites; instanced quads/meshes when particles need rotation, stretch or real geometry; updating every instance matrix on the CPU each frame is the bottleneck (one anecdote: 4 fps vs 60); overlapping transparent instances need sorting.
- Fit: one pooled `InstancedMesh` (or instanced buffer geometry) per effect family, with per-instance attributes `spawnTime, origin, velocity, seed` and all motion computed in the vertex shader from a `uTime` uniform — spawn writes a few floats, nothing is updated per frame, no allocation, no GC. Ring-buffer the pool; oldest particle is overwritten.
- Caution: none. Soft particles (depth-texture fade) and ribbon trails were not covered by any source I opened; treat those as unresearched.

---

## 5. UI / HUD

### 5.1 Atlus on Persona 5's UI — CEDEC+KYUSHU 2017 (Siliconera report)
- URL: https://www.siliconera.com/?p=668266 [fetched; "Atlus Reveals The Design Secrets Behind Persona 5's Distinctive UI", Alistair Wong, Nov 13 2017]
- Technique: one signature colour, with secondary colours allowed only on HP/MP; angle and contrast shifts carry context, with the relevant information on the high-contrast (white) side; strong central lines steer the eye; layouts posed in Photoshop then animated with a custom tool; battle UI had a dedicated designer paired with a programmer checking every frame. Separately (search snippets, PC Gamer/GamesRadar): early versions were unreadable and needed many legibility passes.
- Fit: Rift Riot has four element colours, so invert the rule: neutral black/white HUD chrome with each fighter's element hue reserved for *their* bar and callouts. Tilted, high-contrast panels fit the graffiti styling while keeping numbers on the light side.
- Caution: style reference only; do not reproduce Persona's layouts, typography or motifs. Legibility passes are mandatory, especially for kids.

### 5.2 Damage Presentation — Derek Daniels, 2013
- URL: https://derek-daniels.squarespace.com/blog/2013/3/1/damage-presentation [fetched]
- Technique: lagging second health bar in another colour so the size of a hit stays visible (Street Fighter Alpha 3 example); two shades to separate last hit from combo total (Virtua Fighter); players check the bar right when hit and at combo end, so emphasise those moments; uneven damage distribution across multi-hit moves so early hits feel strong.
- Fit: a white/red "chip" segment that holds for the combo (or ~0.5 s — my number) then drains is render-side and works for four small FFA bars. Add a brief bar shake/flash on hit since that is when eyes arrive.
- Caution: the last point (front-loading damage) is a balance change — out of scope under the hard rule. The bar must always show authoritative health underneath; only the trailing segment is delayed.

### 5.3 Game controls (touch) — Apple Human Interface Guidelines
- URL: https://developer.apple.com/design/human-interface-guidelines/game-controls.md [fetched; touch guidance updated Jun 9 2025]
- Technique: frequent controls ≥ 44×44 pt, secondary ≥ 28×28 pt; movement on the left, camera on the right, each with the largest possible input area; movement stick appears where the thumb lands; camera by direct drag, not a second stick; frequently used buttons near the thumb but outside the movement/camera regions; menus at the top; respect safe areas/home indicator; always show a press state visible around the finger (glow) plus sound/haptics; icons that depict the action rather than letters; hide or fade controls that are not currently usable; fold variants into one control (tap vs hold).
- Fit: FP/TP arena fighter on WebKit mobile maps 1:1 — floating left stick, right-half look-drag, 3–4 action buttons in an arc at the right thumb, element icons instead of labels, signature button fades in only when charged.
- Caution: changing stick dead-zone or look sensitivity alters movement/aim feel — keep existing input curves and change only layout, sizes and feedback unless the owner approves otherwise.

### 5.4 Designing for Mobile in Fortnite — Epic Games docs
- URL: https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite [fetched]
- Technique: at most 5–6 active controls visible; primary actions in the bottom corners; map/timer/score top-centre or collapsible; dynamic joystick; 44×44 pt minimum targets; text under 18 pt reads poorly on phones; high-contrast UI for sunlight; one primary focus at a time; strong silhouettes.
- Fit: gives a hard budget for the mobile HUD (≤6 controls) and a minimum text size for damage numbers and names.
- Caution: none.

### 5.5 Kids' readability — Google "Building for kids", Smashing Magazine, Xbox Accessibility Guideline 101
- URLs: https://developers.google.com/building-for-kids/designing-engaging-apps · https://www.smashingmagazine.com/2024/02/practical-guide-design-children/ · https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101 [all search-only; XAG URL adapted from the localized result]
- Technique (snippets): icon-first navigation with familiar symbols and no text-only buttons (pre-readers); pair sound + visual + text; larger text (~18–19 px) and much larger tap targets (~75×75 px) for children per Smashing (secondary figure); avoid important buttons at the very bottom edge where kids mis-tap; feedback on every action; design for a narrow age band; let players scale text.
- Fit: element icons + colour + shape (not colour alone) for the four fighters; big, forgiving menu buttons; a text-scale option.
- Caution: the 75 px figure conflicts with dense action layouts — apply it to menus, keep 44 pt minimum in-match.

### 5.6 Splatoon "Squid Font" / UI as identity — Nintendo recruitment feature
- URL: https://www.nintendo.co.jp/jobs/keyword/18.html [search-only; Japanese]
- Technique (snippet): a custom display typeface built for the game and reused across game, web and merchandise; the designer frames UI as both clarity and the game's overall impression.
- Fit: one bespoke (or carefully licensed) chunky display face for numbers/KO callouts, used everywhere, gives more identity per byte than ornate panels.
- Caution: design an original face or license one; do not imitate Nintendo's.

---

## 6. Netcode smoothing and bandwidth

### 6.1 Snapshot Interpolation — Glenn Fiedler (Gaffer On Games), Nov 30 2014
- URL: https://gafferongames.com/post/snapshot_interpolation/ [fetched]
- Technique: buffer snapshots and render remote objects in the past; rule of thumb is a delay of about 3× the send interval so two consecutive lost packets still leave something to interpolate to (300 ms at 10 pps, 350 ms with jitter allowance; ~150 ms at 30 pps, ~85 ms at 60 pps); linear interpolation at low rates shows jitter/pulsing, Hermite (using velocity) removes it; extrapolation produces visible errors.
- Fit: at 18 Hz the interval is 55.6 ms. Fiedler's rule gives ≈167 ms for remote fighters; over WebSocket/TCP there is no loss, only head-of-line stalls, so ≈2 intervals (≈110 ms) plus an adaptive jitter margin is a reasonable start (my derivation). Snapshots already carry velocity, so Hermite interpolation of remote positions is nearly free and specifically fixes low-rate "pulsing" on launched fighters.
- Caution: affects only how *other* fighters are displayed. Do not change the local player's prediction path or the server's hit resolution; adding interpolation delay without lag compensation changes what "I hit him on my screen" means — keep whatever rule the server uses today.

### 6.2 Snapshot Compression — Glenn Fiedler, Jan 4 2015
- URL: https://gafferongames.com/post/snapshot_compression/ [fetched]
- Technique: quantise positions to a bounded grid (512 steps/m ≈ 2 mm; 18+18+14 bits in the example); orientation as "smallest three" (2 bits index + 3×9 bits = 29 bits instead of 128); bounded, quantised velocity (11 bits/component) or drop it at high rates; at-rest flag; delta-encode against the last snapshot the receiver acknowledged, one bit for unchanged objects; relative index encoding. The series goes from ~17 Mbps raw toward a 256 kbps target.
- Fit: the single largest "smoother" lever on the network side. 13 KB JSON × 18 Hz for a 4-fighter match is far beyond what the state needs: four fighters × (position 3×16 bits, yaw/pitch 2×12 bits, velocity 3×12 bits, state/anim/timers a few bytes) is tens of bytes; projectiles and arena deltas add little. A binary, quantised, delta-against-acked snapshot should land in the low hundreds of bytes (my estimate), which also makes raising the send rate to 30 Hz affordable.
- Caution: quantisation must be applied identically where the client replays prediction (see 6.3 "quantize both sides") or replay diverges and causes corrections — which would be felt as a movement change. Roll out behind a flag and compare correction counts before/after.

### 6.3 State Synchronization — Glenn Fiedler, Jan 5 2015
- URL: https://gafferongames.com/post/state_synchronization/ [fetched]
- Technique: visual error smoothing — keep position/orientation *error offsets*, snap the simulation to the corrected state, render at sim + offset, and decay the offset each frame: factor 0.95 for errors ≤ 25 cm, 0.85 for errors ≥ 1 m, blended between (per 60 Hz frame); orientation error slerped toward identity similarly. Also: jitter buffer of ~4–5 frames at 60 Hz; quantise state on both sides before each step; priority accumulator for what to send under a byte budget.
- Fit: exactly the "visual error smoothing of reconciliation" item. When the Durable Object corrects the local fighter, snap the predicted sim state immediately (so replay stays correct) and add the difference to a render-only offset that decays with the adaptive factor. Convert the per-frame factors to a rate: 0.95/frame at 60 Hz ≈ half-life 0.225 s; 0.85/frame ≈ 0.071 s (my conversion) and feed them to Holden's damper (3.1) so it is frame-rate independent.
- Caution: render-only by construction. In first person, large offsets on the camera feel like drift — cap the smoothed offset (snap beyond, say, 1.5 m) and consider smoothing the third-person body more than the FP camera.

### 6.4 Fast-Paced Multiplayer (Parts II and III) — Gabriel Gambetta
- URLs: https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html · https://www.gabrielgambetta.com/entity-interpolation.html [both fetched]
- Technique: number every input; server returns state + last processed input number; client drops acknowledged inputs, resets to server state and re-applies the remainder; remote entities are shown one update interval in the past, interpolating between the last two authoritative states; if interpolation is too coarse, send denser movement samples, delta-encoded.
- Fit: a correctness checklist for the existing predict+replay loop (is the ack sequence in every snapshot? are unacked inputs replayed through the *same* fixed-step function at 90 Hz?). Mispredictions that come from replay mismatch are perceived as "not smooth" long before rendering is the problem.
- Caution: none new; do not alter the movement function itself.

### 6.5 'Overwatch' Gameplay Architecture and Netcode — Tim Ford (Blizzard), GDC 2017
- URLs: https://www.gdcvault.com/play/1024001/ [search-only] · write-up https://edgegap.com/blog/game-backend-deep-dive-overwatch-2016-netcode-architecture-rollback [fetched; third-party]
- Technique (per the write-up): fixed 16 ms command frames; client runs ahead of the server by half RTT plus one buffered frame; each packet carries all inputs since the last acknowledged one (sliding-window redundancy); if the server starves for input it repeats the last input and tells the client to dilate time slightly (≈15.2 ms frames instead of 16) to rebuild the buffer, then relax; on misprediction, roll back to the authoritative state and replay.
- Fit: input redundancy and a small server-side input buffer with gentle client time-dilation are the standard cure for jittery mobile connections, and they reduce corrections (the visible "unsmoothness") rather than hiding them. Over WebSocket there is no loss, but bursts/stalls starve the server the same way.
- Caution: time dilation changes client tick cadence by a few percent for short periods — imperceptible in Overwatch, but under the owner's rule it needs explicit sign-off. Input redundancy alone is timing-neutral.

### 6.6 It IS Rocket Science! The Physics of Rocket League Detailed — Jared Cone (Psyonix), GDC 2018
- URLs: https://gamedeveloper.com/design/video-the-rocket-science-behind-i-rocket-league-s-i-physics [fetched; Apr 24 2018; links https://www.youtube.com/watch?v=ueEmiDM94IE, video not watched] · https://www.gdcvault.com/play/1024972/ [search-only]
- Technique: the fetched page gives only the overview. From memory of the talk: fixed 120 Hz physics, client predicts all cars and the ball, server buffers inputs, corrections are replayed and the visual result is smoothed. Epic's help page on input buffering (search-only) describes server input-buffer sizing and client sim-time scaling.
- Fit: precedent for predicting *other* fighters briefly (extrapolating from last input) instead of only interpolating them in the past — relevant for melee where 110–170 ms of remote delay is felt. Worth a prototype only after 6.1–6.3.
- Caution: predicting remote fighters changes what players see at contact and can make hits look wrong on correction; treat as an experiment behind a flag.

### 6.7 Source Multiplayer Networking — Valve Developer Community
- URL: https://developer.valvesoftware.com/wiki/Source_Multiplayer_Networking [unverified – 403]
- Technique (from memory; page not readable this session): default 20 snapshots/s with a 100 ms interpolation delay (`cl_interp 0.1`), i.e. two snapshot intervals so one lost snapshot can be bridged; brief extrapolation when the buffer runs dry; server-side lag compensation rewinds targets by latency + interp.
- Fit: corroborates "two intervals" as the classic minimum at ~20 Hz — almost exactly Rift Riot's 18 Hz case.
- Caution: numbers are recollection; confirm before quoting.

### 6.8 Cloudflare Durable Objects — WebSocket best practices and pricing (official docs)
- URLs: https://developers.cloudflare.com/durable-objects/best-practices/websockets/ · https://developers.cloudflare.com/durable-objects/platform/pricing/ [both fetched]
- Technique/facts: handlers receive `string | ArrayBuffer` (binary frames work); *incoming* WebSocket messages are billed as requests at a 20:1 ratio; "There is no charge for outgoing WebSocket messages"; per-message overhead is real even when bytes are small, so batch logical messages into one frame (docs suggest flushing every 50–100 ms or 50–100 messages); duration is billed while the object is active, and timers/alarms prevent hibernation; `serializeAttachment` is capped at 16,384 bytes. Neither page states a WebSocket message size limit or mentions permessage-deflate.
- Fit: outgoing snapshots are free in request terms, so the 240 KB/s is a *client* problem (mobile data, WebKit JSON parse/GC), not a billing one — binary snapshots mainly buy smoothness. Client inputs are the billed direction: send one input packet per 2–3 sim ticks containing all ticks since last ack (redundancy from 6.5) rather than one message per tick; at 90 Hz per-tick messages would be 90 billed messages/s per player (4.5 request-units/s).
- Caution: batching inputs adds up to one batch interval of input latency on the server; keep the batch ≤ 2 ticks (22 ms) or measure before/after, since input delay is movement feel.

---

## 7. three.js / WebGL2 performance

### 7.1 BatchedMesh — three.js docs
- URL: https://threejs.org/docs/pages/BatchedMesh.html [fetched]
- Technique: `new BatchedMesh(maxInstanceCount, maxVertexCount, maxIndexCount, material)`; many different geometries sharing a material render via multi-draw; per-instance `setMatrixAt`, `setColorAt`, `setVisibleAt`; `perObjectFrustumCulled` and `sortObjects` default true; all geometries must share the first geometry's attribute layout; negative-scale matrices unsupported; bounds must be recomputed. Forum reports (search-only: https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221) say use `InstancedMesh` when geometry is identical, and that BatchedMesh depends on the multi-draw extension and has shown mixed results — benchmark.
- Fit: a code-built character is many small rigid parts; if parts are separate meshes that is tens of draw calls per fighter, doubled by inverted-hull outlines. Options in order of safety: (a) merge each fighter into one skinned or matrix-palette geometry with a part-index attribute; (b) BatchedMesh for rigid props/arena pieces sharing the toon material, turning off `sortObjects` for opaque content. Outline hull can be the same geometry drawn with a second material (2 draws per fighter).
- Caution: verify multi-draw availability and speed in WebKit before committing; keep a merged-geometry fallback.

### 7.2 The Big List of three.js Tips and Tricks — Lewy Blue (Discover three.js)
- URL: https://discoverthreejs.com/tips-and-tricks/ [fetched]
- Technique: never create objects in the render loop — reuse scratch vectors with `.set()`; watch draw calls; instancing for hundreds+ of similar meshes; cap pixel ratio at 2 (or 3); built-in MSAA is described as very cheap even on low-power mobile and preferable to FXAA/SMAA post passes; `powerPreference: "high-performance"` *may* select the discrete GPU; update shadow maps only when something changes; transparency is slow — prefer alpha test; `matrixAutoUpdate = false` for static objects.
- Fit: a GC audit of the 90 Hz step and the render path (no `new Vector3`, no array/closure creation per tick, no per-snapshot object graphs — JSON.parse of 13 KB × 18/s is itself a steady garbage source, see 6.2). Static arena: `matrixAutoUpdate = false`, shadows baked/updated once.
- Caution: the MSAA claim is general; on WebKit specifically verify (7.5). `renderer.info.render.calls` is the number to track (mentioned in search-only sources, not on this page).

### 7.3 Changing pixelRatio based on fps — three.js forum thread, 2022–2026
- URL: https://discourse.threejs.org/t/changing-pixelratio-based-on-fps-good-or-bad-idea/34563 [fetched]
- Technique: naive two-threshold switching oscillates; switching can cause black frames/stalls from render-target reallocation; resolution only helps when fill-rate bound; recommended: small steps, average ≥20 frames, after a drop verify it helped else restore and lock out for a period; or benchmark once at load and snap to a preset; always offer a manual setting.
- Fit: implement as a 3–4 step ladder (e.g. 2.0 / 1.5 / 1.25 / 1.0 × CSS px, my values) with hysteresis and a cooldown, changes made only between rounds or during respawn so a resize hitch never lands mid-fight.
- Caution: a resolution switch that hitches during combat is worse than steady lower resolution; never change mid-exchange.

### 7.4 Reducing shader compile time on scene initialization — three.js forum, 2023–2024
- URL: https://discourse.threejs.org/t/reducing-shader-compile-time-on-scene-initialization/56572 [fetched]
- Technique: materials share a program when their feature key matches (maps present, `transparent`, `alphaTest`, defines); uniform values do not create new programs; collapse materials onto a few shared variants using placeholder textures; warm up with `renderer.compile()`/`compileAsync()` before the first frame (r158+ uses `KHR_parallel_shader_compile` where available; one user reports it unsupported outside Safari on their machines, and support varies by browser/GPU/driver).
- Fit: Rift Riot's first-use hitch risk is each element's VFX and outline material compiling when first seen mid-match. Keep one toon program (ramp, colours, rim as uniforms) and one outline program; pre-compile every VFX material during the loading screen by rendering a hidden warm-up scene once.
- Caution: none for gameplay; a mid-match compile hitch *is* a feel problem, so this is preventative.

### 7.5 WebKit-specific pitfalls (leads; verify on device)
- URLs: https://bugs.webkit.org/show_bug.cgi?id=234926 · https://bugs.webkit.org/show_bug.cgi?id=222731 · https://bugs.webkit.org/show_bug.cgi?id=286297 [search-only; I did not open them and cannot say which ID is which report] · https://dev.to/furic/unity-webgl-safari-hang-the-first-draw-shader-stall-43f2 [search-only]
- Technique/facts (search summaries): a 2023 WebKit report of MSAA/antialias not working on iPhone Safari while fine on iPad/Mac; a report of WebGL2 instancing running worse than WebGL1 in Safari with multiple windows; first-draw stalls attributed to WebKit's WebGL-to-Metal translation, with uniform-buffer uploads cited in one case. No source found on `powerPreference` behaviour in Safari.
- Fit: do not assume `antialias: true` gives MSAA on iPhone — detect via `gl.getContextAttributes().antialias` / `gl.getParameter(gl.SAMPLES)` and fall back to a slightly higher pixel ratio; avoid UBO-heavy paths; force first draw of every program during loading (7.4).
- Caution: all unverified; measure on a real iPhone before designing around any of it.

---

## Suggested order of adoption (my synthesis, lowest risk to the hard rule first)
1. Render-side reconciliation error offsets with adaptive decay (6.3) + Hermite interpolation of remote fighters (6.1).
2. Trauma camera shake, rotation-biased, late-applied (1.1/1.2) and victim mesh shake per Sakurai's list (1.5).
3. Spring-bone accessories on a fixed sub-step with colliders (3.2/3.3), ribbons via Verlet sticks (3.4), tuned by half-life (3.1).
4. Foot planting + clamped stride warping driven by authoritative velocity (3.9); acceleration lean (3.5).
5. Per-vertex outline width + authored normals + per-fighter ramp/light (2.1/2.3/2.7).
6. VFX rubric and timing beats (4.1), mesh/erosion effects (4.2), pooled shader-driven instanced particles (4.5).
7. HUD: lagging damage segment (5.2), touch layout to HIG/Fortnite numbers (5.3/5.4), icon-first kid-safe menus (5.5).
8. Binary quantised delta snapshots and batched redundant inputs (6.2/6.5/6.8) — biggest payoff, needs the most care and a flag.
9. Draw-call/GC/shader-warm-up hygiene (7.1–7.4), adaptive resolution between rounds (7.3).

Needs explicit owner sign-off before any work: display-only hit-stop (1.6/1.7), client time dilation (6.5), remote-fighter prediction (6.6), any re-bake of signature clips (2.6).

## Gaps and honesty notes
- Not found/verified: an Overwatch VFX GDC talk; a primary technical source for Jet Set Radio's or Wind Waker's rendering; a CEDEC DBFZ source; the Paragon talk itself; soft particles and ribbon-trail sources for three.js; Brawl Stars' actual HUD layout; Hi-Fi Rush VFX/beat-sync detail.
- Videos (Eiserloh, Nijman, Jonasson/Purho, Sakurai, Rosen, Rain World, Cone, t3ssel8r, Ford) were not watched; details come from write-ups, reference implementations or memory as marked.
- The Guilty Gear handout PDF refused the connection; the Xrd details come from a third-party machine summary of the talk video.
- Valve's wiki returned 403; its numbers here are from memory.
