# FX Rush roadmap

Living status and iteration plan. Update it at the end of each iteration so work can resume on any machine.

## Current status (2026-12-08, iteration 9 — local)

- Playable run: 3 scenes, 3 bosses, 12 auto-cast skills, ~7 minutes. Deployed to GitHub Pages by `.github/workflows/pages.yml` (iteration 9 local commits ready; push/deploy pending authorization).
- Sound: 24 sounds use Freesound samples, the rest and the music are synthesized (see iterations 5 and 9).
- PixelFX (vendored at `third_party/pixelfx/`, see `UPSTREAM.md`): **244 / 244** effects load and pass the headless self-test; 242 are wired into play (2 excluded by choice, see iteration 4) (`docs/COVERAGE.md`, `npm run audit`). All 12 `moves/*` ultimates, the `melee/*` acts and the skeleton rig are in use, plus 4 project-specific custom PixelFX effects under `src/fx/custom/`. Latest local validation results are recorded under iteration 9.
- Already automatic: targeting and walking, the melee chain, every skill, ultimates (fire when RUSH is full), level-up picks (after 6 s, or 1.5 s with fast auto-pick), plus `H` spectator HUD cycling (`full / minimal / hidden`).
- Iteration 6: input boundaries, immediate settings, essential-resource readiness/reload, and touch menus/portrait choices.
  Published to GitHub Pages on 2026-11-07; deployment record linked below.
- Iteration 7: readable run builds, touch results, dialog focus, DoT/shatter correctness and hostile projectile fallbacks.
  Published on 2026-11-11. CI, Pages deployment and live asset verification passed; closeout recorded below.
- Iteration 8: fractional XP bonuses, consistent chest rewards and descriptions, and temporary buffs that preserve
  permanent upgrades. Published on 2026-11-12; final CI, Pages deployment and live asset/startup checks passed.
- Iteration 9: flagship audio-visual polish, 3 new custom PixelFX combat cues, boss/scene/HUD upgrades, spectator HUD
  modes, Web Audio mix/ducking/phrasing, and high-density combat performance optimizations. All local commits verified;
  awaiting push and GitHub Pages deployment authorization.

## Iteration 2 — one-button attack, calmer screen (done, deployed)

Player feedback: the extra attack keys (J/K/X/Z) were confusing; the screen was too bright mainly because of damage
numbers and what sits behind them (crit starbursts, white death smoke) stacking over the fighters.

**A. One attack input.** Clicking / tapping anywhere is the only attack input; the J/K/X/Z attack keys are removed.
Movement (A/D, arrows) and jump (Space/W/Up, swipe up) stay. A click no longer starts a separate move: it adds
*tempo* (faster cadence, earlier recovery cancel, faster RUSH gain). The hero picks attacks from the situation:
enemies on both sides -> spin; target a step away in front -> thrust lunge; elites / bosses / crowds -> chain ends in
cleave; otherwise slash -> cross -> cleave.

**B. Calmer screen.** Normal hits use small pixel numbers only, merged per enemy over a short window, at most 6 on
screen. The big `ui/crit-number` starburst is reserved for rare moments (boss crits). Death smoke is grey, shorter
and dimmer. POW!/BAM! is rarer. Impact light and scene light are lowered. 244/244 coverage is kept.

**C. Tests and docs.** e2e: rapid clicks raise tempo; movement and jump still tested; full idle run still clears.
README controls, screenshots and `src/fx/usage.js` roles updated.

### Progress (tick as done; resume from the first open box)

- [x] 0. `CLAUDE.md` + this roadmap
- [x] A. attack hotkeys removed; tempo clicks; situational attack choice (`src/game/hero.js` `startAuto`)
- [x] B. damage numbers / death smoke / POW / light toned down
- [x] C. e2e updated (manual key test isolated from level-ups/RUSH/knockback); README controls; usage roles
- [x] full `npm run e2e` pass (10/10) + screenshots refreshed
- [x] smoke + audit 244/244, build, diff review, local commit
- [x] pushed with iteration 4

## Iteration 3 — auto / manual modes, full move rotation, calmer light (done, deployed)

Playtest feedback on iteration 2: default should be fully hands-off (watch and pick cards; clicks do nothing); a
switchable manual mode (A/D, jump, click = attack toward the clicked side; no auto walk/target/attack). Skills,
ultimates and combos stay automatic in both. The crit starburst is still too loud; the whole screen should be calmer.
Use every upstream move and avoid repeats.

- [x] A. `settings.mode` auto/manual; title + pause toggle; tempo removed; manual hero control
- [x] B. 7 more hero melee acts (weapon conjuring); shuffle-bag combo opener -> link -> finisher; all 12 ultimates
      in a shuffle bag; skills fire longest-waiting first
- [x] C. crit starburst only on the results screen; global effect light x0.7; scene light 0.7; flash cap 0.3; POW only
      for the 100 combo
- [x] D. e2e 10/10 (manual mode, move variety; per-session time limit), docs, smoke/audit 244/244, build, local commit
- [x] owner playtest in Ego; pushed with iteration 4

## Iteration 4 — no big bursts, trimmed effects, ultimate shows (done, deployed)

Owner feedback: the crit starburst must not appear at all; trim effects that are too bright / big / dominant; every
ultimate should be a show (slow motion, a clear presentation); otherwise keep the screen normal, not flashy.

- [x] `ui/crit-number` and `explosions/cartoon-pow` removed from play (FX Lab only) — coverage now 242/244 by choice
- [x] crit star only on elites/bosses; smaller ground crack on heavy blows; smaller inferno blasts; shorter effect tails
- [x] ultimate cinematic: slow motion, darkened scene, letterbox, coloured name plate (`drawCinema`), last-hit payoff
- [x] e2e 10/10, audit (wired 242/244), build, local commit
- [x] owner playtest; pushed and deployed to GitHub Pages (2026-11-03 closeout)

## Iteration 5 — sound upgrade with Freesound samples

Owner request: replace only the sounds that clearly sound bad; music stays. Sounds are picked by the owner's ear, since
the tools can only measure level, attack and spectrum.

- [x] pipeline: `tools/sfx.mjs` (search, measure, render, credits), `tools/sfx-recipes.mjs`, `tools/sfx-picks.json`
- [x] runtime: samples with shuffle-bag variants and synth fallback in `src/engine/audio.js`; onset alignment
- [x] audition page `tools/audition.html`; levels from `tools/sfx-measure.mjs` (`tools/sfx-levels.json`)
- [x] owner rounds 1 and 2: 24 sounds replaced (30 files), including xp and card; crit, heavy, whoosh, missile, spawn,
      rush, chest, magic and the other chiptune cues keep the synth
- [x] heavy impact no longer plays on the hammer's wind-up (`hitSfx`, plain `swing` at the start)
- [x] credits, LICENSE, README
- [x] e2e 10/10 on the final sounds; one earlier run had a 600 s hang in build-s3-16 and a level measurement had one
      page crash, neither reproduced nor explained (e2e now fails a session at once if its page crashes)
- [x] owner playtest of a whole run: sounds approved (2026-11-03); local commit
- [x] push and Pages deployment complete (confirmed by the 2026-11-07 Pages run for `6734d46`)

## Iteration 6 — reliable controls, loading recovery and touch usability

- [x] Screen changes discard queued presses and clicks without dropping held movement or combat's attack buffer.
      Stationary pointers no longer overwrite keyboard card/result selection; focus loss releases inputs.
- [x] Pause works during card selection. Auto-pick settings apply immediately; re-enabling grants six new seconds.
- [x] Disabling flashes suppresses new and already-running black/white impact frames as well as ordinary screen flashes.
      The default presentation still uses the effect; the two excluded effects remain excluded.
- [x] Readiness checks the required melee/critter IDs. Optional first-screen effects load concurrently; essential failure
      or a long wait shows a reload action. Other loaded modules cannot substitute for a missing core module.
- [x] Touch pause/menu controls use screen pixels, with settings on a separate page. Portrait choices sit below the
      320×180 fight and scroll on short screens. Touch hints match the current mode; the attack cue is manual-only.
- [x] E2E requires a three-stage idle victory and fails build sessions that time out; `--out DIR` supports external artifacts.
      Seven focused browser checks cover the new behavior; CI runs them against dev modules and the production build.
- [x] Verification: 12/12 unit tests; 7/7 browser checks, including a real touch drag on the short portrait layout;
      production idle victory, all six build sessions and rare branches passed. A touch-capable desktop routing issue
      found by the full suite was fixed; manual/outro/mobile then passed 3/3 with the final input routing.
      Independent smoke: **244 pass, 0 warn, 0 fail** (the earlier concurrent run had timing warnings only).
      Build and registry check passed; wired coverage stays **242/244**. Ego desktop/portrait/landscape review completed;
      physical phone validation remains separate from browser emulation. No dependencies or vendored effects changed.
- [x] Pushed and deployed: [successful Pages run for `6734d46`](https://github.com/seiya058904/FX-Rush/actions/runs/42343609636)
      (2026-11-07; historical publishing status reconciled during iteration 7 closeout).

## Iteration 7 — understand the build, readable results and combat reliability

- [x] Level-up choices show the six-skill capacity. Pause and results open the same readable build view with names,
      levels, acquired upgrade descriptions and stat-card counts. Results snapshot both kinds of cards.
- [x] Touch results use native controls and keep the celebration visible in portrait. Small portrait panels scroll;
      rotating preserves the result. Desktop retains the pixel results screen with a build entry.
- [x] Native dialogs contain Tab/Shift+Tab focus, keep the background canvas inert, and restore focus on return.
      Escape steps back from build/settings; fast repeated result-navigation keys are consumed before confirmation.
- [x] Damage forwards its DoT flag: burning ticks no longer consume freeze or trigger shatter; direct fire and direct
      critical hits still do. No damage coefficients changed.
- [x] Hostile projectiles draw a small high-contrast directional marker when their effect is absent or retired.
      Normal effects, collision rules, lifetimes and friendly projectiles are unchanged.
- [x] Verification: 15/15 unit tests, 10/10 focused browser checks, production build and UI detector pass.
      E2E passed the idle victory, six builds, rare branches, transition guards and mobile session. The manual session
      was interrupted by a registry-generated dev reload; its isolated rerun passed, including focus-loss pause.
      Independent effect self-test: **244 pass, 0 warn, 0 fail**; registry loads 244/244, wired coverage stays **242/244**.
      Ego desktop build/pause and portrait/landscape results reviewed, including a short portrait build panel;
      physical phone validation remains separate. No dependencies or vendored effects changed.
- [x] Release closeout (2026-11-11): game changes `a1c8cb8` and browser-test timing fix `3afc2b0` pushed to `main`.
      CI exposed keys sent before a native menu rendered; checks now wait for the controls and assert initial focus.
      Touch drag tests hold the finger still before lifting so inertia cannot consume the next tap. Chromium passed
      all 10 checks; the two affected checks also passed in installed Chrome. These changes only affect tests.
      [Final CI and Pages run](https://github.com/seiya058904/FX-Rush/actions/runs/43004628285) passed: 15/15 unit tests,
      10/10 browser checks, 244 effect passes with no warnings/failures, registry, audit and production build.
      The live entry and all six linked JS/CSS assets returned HTTP 200; all six asset SHA-256 hashes matched the local build.

## Iteration 8 — reliable growth and temporary buffs (done, deployed)

- [x] Greed applies once when XP is collected, carrying hundredths between pickups and levels. Twenty 1-XP drops
      now credit 20 / 23 / 26 / 29 XP with zero / one / two / three Greed cards, without adding visual pickups.
      The remainder survives scene changes and resets with a new run.
- [x] Elite chests keep their existing 20 base XP. Their reward value reaches the gem, Greed applies at collection,
      and the toast says `20 BASE XP`. Aegis level 4 describes its actual 7-to-6-second recharge and stronger counter.
- [x] Permanent speed stats stay separate from slows and star power. Effective movement/attack speed is composed
      at use, so either expiry order and Fury acquired mid-effect preserve the intended permanent upgrade.
      Repeated stars refresh one duration for speed, protection and the existing star/RUSH behavior; other sources
      of invulnerability retain their own duration. Card choices freeze the buff clocks; a new run clears them.
- [x] Verification: 24/24 unit tests (nine new regressions failed before the fix), 10/10 browser checks and production
      build passed. Production E2E passed idle victory, rare branches and manual controls (3/3): three stages,
      621 kills, level 19, all 12 melee acts and all 12 ultimates. This uses accelerated test play/auto-picks and is
      not a normal-duration or win-rate measurement; the six forced builds were not rerun for this focused change.
      Ego reviewed the chest toast, desktop Aegis choice and 390px portrait choice. Registry loads 244/244 and
      wired coverage stays 242/244. No dependencies or vendored effects changed.
- Local effect self-test before release: **215 pass, 29 frame-cost warnings, 0 failures** across all 244 effects. An isolated three-effect
  rerun cleared the earth-stomp warning but retained nuke/storm timing warnings (9.587 / 8.787 ms per frame).
  CPU load sampled after that rerun was 76%; the smoke tool and its PixelFX inputs are unchanged. Drawing, bounds
  and lifecycle checks passed, but a warning-free timing result was not established in this run. No thresholds changed.
- [x] Release closeout (2026-11-12): game changes `5e25b99` and CI setup fix `58d0799` pushed to `main`.
      An Ubuntu mirror DNS failure blocked system dependency installation in the first release attempt and recurred
      on retry. The Ubuntu 24.04 runner already has Chromium's runtime libraries, and the game bundles its font;
      CI now installs Chromium without repeating apt installation for additional fonts. All browser checks remain required.
      [Final CI and Pages run](https://github.com/seiya058904/FX-Rush/actions/runs/43052526179) passed: 24/24 unit tests,
      10/10 browser checks, **244 effect passes with zero warnings/failures**, registry, audit and production build.
      Both live HTML entries and all 26 JS/CSS assets returned HTTP 200. Every asset SHA-256 matched the local build;
      the HTML entries matched after line-ending normalization. Ego opened the live release and entered gameplay:
      core resources and fonts ready, no resource load failures.

## Iteration 9 — audio-visual flagship polish, spectator UX and high-density performance (local, push pending)

- [x] **Upstream PixelFX audit**: checked `patch-gg/pixelfx` (`a841596...main`, 0.3.1); diff contains only 4 documentation/metadata files and zero runtime or effect changes. `third_party/pixelfx/` kept completely untouched.
- [x] **Combat choreography & custom PixelFX cues (`5568b50`)**: added 3 original PixelFX effects (`fxrush/weapon-conjure`, `fxrush/boss-telegraph`, `fxrush/hero-dash`), validated for bounds (`0 outsidePx`), empty completion (`0 endPx`), determinism and frame cost (`0.069–0.275 ms`). Added hero weapon-conjure glint, evade pose/afterimages/footstep dust; two-beat boss intros (`WARNING` -> `FIGHT!`), high-contrast telegraphs, Phase 2 upgrades for all 3 bosses, Void Oculus right-third framing and pupil tracking fix, and retired `ui/level-up` on card open.
- [x] **Compositing, baking & auto-quality performance (`3289bd7`)**: replaced `endFrame` hot loop with 32-bit compositing + `LIGHT_KNEE` soft-knee additive light compression (eliminating dense-combat white-out blobs); added dual-layer (`split`) pure-loop baking, sparse bounding-box weather blending, crowd light scaling, modulo-free background/floor blitting, trash-mob `status/slowed` cap, and time-based auto-quality downgrade (`slowSec`/`fastSec`).
      Fixed-seed (`seed=42`, 1280×720, prod build, max 6-skill builds) benchmarks vs baseline (`3029c94`):
      - Stage 1: `over16msPct` `3.3% -> 0.4%`, `dropped` `85 -> 41`, `minQuality` `0 -> 2`.
      - Stage 2: `rafAvgMs` `14.19 -> 10.11` (-29%), `cpuAvgMs` `14.32 -> 10.16` (-29%), `over16msPct` `33.8% -> 11.1%`, `dropped` `185 -> 65`, `minQuality` `0 -> 1`.
      - Stage 3: `rafAvgMs` `10.61 -> 8.31` (-22%), `cpuAvgMs` `10.72 -> 7.35` (-31%), `dropped` `180 -> 44`, `minQuality` `0 -> 2`.
      - Stage 3 @ 4× CPU throttle: `avgFps` `16.62 -> 32.32` (+94%), `cpuAvgMs` `59.07 -> 30.77` (-48%), `finalQuality` `2 (stuck) -> 0`.
- [x] **Scenes, HUD & spectator UX (`44cbb1a`, `4b447d4`)**: enriched all 3 pixel scenes (Ember Forge ash/gears/cauldrons; Frozen Ruins deeper colonnade/gothic arches/spires/blowing snow; Neon Void bevelled platforms/cyber towers/neon pulses/stepped gate pylons; Title moon & open-sky prompt). Fixed CJK `scale: 2` banner/cinema overlap, dimmed HUD during ultimate cinema, polished level-up cards and integer 11px pause rows, and added `H` spectator HUD cycling (`full`/`minimal`/`hidden`) + `fastPick` (`1.5s` auto-pick) across desktop and touch menus.
- [x] **Audio mix, anti-fatigue & music phrasing (`5062d82`)**: added 34 Hz SFX high-pass, brickwall safety limiter (`-2.5 dB`), dynamic music LPF/ducking across `normal`/`cinema`/`cards`/`pause`, global voice cap (soft 16 / hard 20 with P0/P1/P2 priorities), rapid-fire anti-fatigue attenuation + micro pitch/pan spread, and 4-bar A/B harmonic evolution + drum fills across all 5 chiptune tracks. Automated Chrome Web Audio metering passed (`24` samples loaded, `maxVoices 21`, `peak 0.793`, `0` clipped, `mutePeak 0`); subjective ear auditioning remains separate.
- [x] **Closeout (iteration 9)**: `maxVoices 21` is by design, not a bug: the hard cap 20 gates P1/P2 only, P0 cues (each bounded by its own `LIMIT`) always play, so the count can briefly reach 21. Documented in `src/engine/audio.js`. The `docs/fx-smoke.json` working-tree diff was a regenerated smoke run (only timestamp, Node version and timings changed; still 244/244), so it was discarded rather than committed. Re-benchmark vs `3029c94` (seed 42, stage 3, speed 4, 1280×720): fixed `high` quality avg frame `12.29 -> 8.89 ms`, `dropped 12 -> 2` (algorithm gain); at 4× CPU throttle fixed `high` is unchanged (`57.0 -> 56.9 ms`) and only auto-quality helps (`57 -> 37 ms`, `minQuality 0`). No regression; single-run numbers, noisy.
- [x] **Review refinement & full verification (`4b447d4`)**: cancelled lingering boss `FIGHT!` countdown on Phase 2 entry; switched `test/harness.mjs` to Vite 8 `ModuleRunner` direct `transport.invoke` to prevent `seedRandom()` from colliding with channel `nanoid()` RPC IDs; updated `tools/e2e.mjs` pause coordinates and manual-idle settle check.
      Verified locally: **27/27** unit tests, **11/11** focused browser checks, **5/5** production E2E sessions (`afk-full-run` 3-stage victory 674 kills / 12 melee acts / 12 ultimates, `rare-branches`, `manual-controls`, `outro-navigates-once`, `mobile-touch`), **244/244** effect self-test (`0 warn, 0 fail`), registry **244/244**, audit **242/244 wired**, production build (`154 ms`).
- [ ] Push to `main`, confirm `.github/workflows/pages.yml` CI/Pages deployment and verify live assets (awaiting explicit push authorization).

## Resuming on another machine

Copy the folder as-is (or clone). Needs Node 20.19+ and, for `npm run e2e` / `tools/shot.mjs`, an installed Google
Chrome. If `npm run dev` fails after a copy (different CPU architecture), run `npm ci`. Claude's private memory and
chat history are not in the folder: this file and `CLAUDE.md` are the hand-off.

## Next iterations (proposed, in priority order)

1. Real combos: more upstream melee acts (uppercut launch -> air follow-up, dash pierce) chained by the AI.
2. Meta progression: coins unlock starting skills / talents between runs.
3. Mobile: automatic quality tier on first frames; readability options (colour-blind palette, numbers on/off).
