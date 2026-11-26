# FX Rush — Agent Guide

Browser pixel auto-battler on vendored PixelFX. Read [docs/ROADMAP.md](docs/ROADMAP.md) first and update it at iteration end.

## Commands
- Node 20.19+ / 22.12+: `npm ci` · `npm run dev` (`http://localhost:5173`, FX Lab at `/fxlab.html`) · `npm run build` (`dist/`).
- `npm test` (real module regressions, CI) · `npm run build && npm run test:browser` (installed Chrome locally, Playwright Chromium in CI; writes nothing into repo).
- `npm run smoke` (PixelFX self-test, **must stay 244 pass**) · `npm run audit` (regenerates `docs/COVERAGE.md`, **must stay 242/244 wired**).
- `npm run e2e` (needs running dev server + local Chrome `channel: "chrome"`; pass `--out DIR` to avoid writing `docs/screenshots/`; same channel for `tools/shot.mjs` & `tools/profile.mjs`).

## Core Rules
- **Vendored PixelFX**: never edit `third_party/pixelfx/`; adapt in `src/engine/pfx.js` and `src/fx/`.
- **Effect coverage**: keep every upstream effect wired except the two excluded (`ui/crit-number`, `explosions/cartoon-pow` — FX Lab only, never restore to combat). Update role text in `src/fx/usage.js` when reassigning.
- **Controls (`settings.mode`)**: **auto** (default: hero auto-acts, player only picks level-up cards, clicks do nothing) and **manual** (A/D move, Space jump, click attacks clicked side; no auto walk/target/attack). Skills/ultimates/combos stay automatic in both; never add attack hotkeys.
- **Variety & readability**: hero melee (`src/game/hero.js` `COMBO`, 12 acts) and ultimates (12 moves) use shuffle bags; skills fire longest-waiting first (never plain random). Keep damage numbers small/merged, scale world light via `FX_LIGHT` (`src/fx/director.js`), and reserve big spectacle for ultimates (nothing bright lingers over fighters).
- **Sound pipeline**: recorded Freesound samples fall back to synth voices in `src/engine/audio.js` (music stays synth). Owner auditions in `tools/audition.html` (read from owner's own tab; unsaved tabs can be stale). Update via `tools/sfx-picks.json` + `npm run sfx -- build` (needs ffmpeg + `FREESOUND_API_KEY` in gitignored `.env.local`); never hand-edit `src/engine/sfx-manifest.js` or `public/audio/CREDITS.md`. CC0/CC BY only, all credited, `public/audio` < 1.5 MB.
