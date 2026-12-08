// The PixelFX adapter: one place that knows where the vendored library lives, loads effect modules lazily
// (bundled one chunk per category), and owns the game's frame. Everything else imports from here.

import { createFrame, clearFrame, createFx, composite, painterFor } from "pixelfx";
import { FX } from "../fx/registry.gen.js";
import { FW, FH, M, FLOOR } from "../config.js";

export * from "pixelfx";

// every effect file, lazily: "fire/torch" -> () => import(...)
const globbed = import.meta.glob(["../../third_party/pixelfx/src/fx/*/*.js", "!../../third_party/pixelfx/src/fx/*/_*.js"]);
const loaders = {};
for (const [path, load] of Object.entries(globbed)) {
  const m = path.match(/src\/fx\/([a-z]+\/[a-z0-9-]+)\.js$/);
  if (m) loaders[m[1]] = load;
}
export const ALL_IDS = Object.keys(FX);

const mods = new Map();
const pending = new Map();
const failed = new Map();

// FX Rush's own effects, written to the PixelFX contract (not counted as library coverage)
import * as chainBolt from "../fx/custom/chain-bolt.js";
import * as weaponConjure from "../fx/custom/weapon-conjure.js";
import * as bossTelegraph from "../fx/custom/boss-telegraph.js";
import * as heroDash from "../fx/custom/hero-dash.js";
const CUSTOM = {
  "fxrush/chain-bolt": chainBolt,
  "fxrush/weapon-conjure": weaponConjure,
  "fxrush/boss-telegraph": bossTelegraph,
  "fxrush/hero-dash": heroDash,
};
for (const [id, m] of Object.entries(CUSTOM)) {
  mods.set(id, m);
  const me = m.meta;
  FX[id] = { id, cat: "custom", loop: !!me.loop, duration: me.duration, w: me.size[0], h: me.size[1], ox: me.origin[0], oy: me.origin[1], actor: 0, act: false, onBody: false };
}

/** The effect module if it's loaded, else null (and it starts loading). */
export function fxModule(id) {
  const m = mods.get(id);
  if (m) return m;
  if (!pending.has(id) && !failed.has(id)) loadFx(id);
  return null;
}
export function isLoaded(id) {
  return mods.has(id);
}
export function loadFx(id) {
  if (mods.has(id)) return Promise.resolve(mods.get(id));
  if (pending.has(id)) return pending.get(id);
  const load = loaders[id];
  if (!load) {
    failed.set(id, "no such effect");
    return Promise.resolve(null);
  }
  const p = load()
    .then((mod) => {
      mods.set(id, mod);
      failed.delete(id);
      pending.delete(id);
      return mod;
    })
    .catch((e) => {
      failed.set(id, String(e?.message ?? e));
      pending.delete(id);
      return null;
    });
  pending.set(id, p);
  return p;
}
export function preload(ids) {
  return Promise.all([...new Set(ids)].map(loadFx));
}
/** Effects drawn outside the director (baked monsters, the sky): counted here for the coverage report. */
export const extraUsed = new Map();
export const markUsed = (id) => extraUsed.set(id, (extraUsed.get(id) ?? 0) + 1);
export const loadStats = () => ({ loaded: mods.size, pending: pending.size, failed: [...failed.entries()], total: ALL_IDS.length });
/** Readiness is about the requested IDs, never the size of the global module cache. */
export function loadProgress(ids) {
  const loaded = ids.filter((id) => mods.has(id)).length;
  return { loaded, total: ids.length, ready: loaded === ids.length, failed: ids.filter((id) => failed.has(id)) };
}
export const hasLoader = (id) => !!loaders[id];

/** A live effect instance, or null if its module isn't loaded yet. */
export function makeFx(id, opts) {
  const mod = fxModule(id);
  return mod ? createFx(mod, opts) : null;
}

// ---- the game's frame: world space is placed into it by the camera
export const frame = createFrame(FW, FH, 0, 0);
export const image = new ImageData(FW, FH);
const image32 = image.data?.buffer ? new Uint32Array(image.data.buffer) : null;
export const bg32 = new Uint32Array(FW * FH);

// Soft-knee light curve: keeps single-effect glows crisp and vivid while compressing extreme multi-effect
// additive stacks so dense combat stays colorful and readable instead of clipping to solid white blobs.
const LIGHT_KNEE = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  LIGHT_KNEE[i] = i <= 128 ? i : Math.min(220, Math.round(128 + (i - 128) * 0.62));
}

/** Camera: world x of the screen's left edge. */
export function setCamera(camX) {
  frame.ox = Math.round(camX) - M;
  frame.oy = -FLOOR - M;
}
export function beginFrame() {
  clearFrame(frame);
}
/** Darken the painted background (k: 0..1 brightness) before the fighters and effects go on top. */
export function dimBackground(k) {
  const n = bg32.length;
  for (let i = 0; i < n; i++) {
    const c = bg32[i];
    bg32[i] = (c & 0xff000000) | ((((c >>> 16) & 255) * k) << 16) | ((((c >>> 8) & 255) * k) << 8) | ((c & 255) * k);
  }
}
export function endFrame(lightK = 1) {
  if (!image32) return composite(frame, image.data, bg32, lightK);
  const C = frame.color, L = frame.light, BG = bg32, OUT = image32, n = C.length;
  const lk = Math.max(0, lightK);
  for (let i = 0; i < n; i++) {
    const c = C[i], l = L[i] & 0xffffff;
    if (!c && !l) {
      OUT[i] = BG[i];
      continue;
    }
    let r, g, b;
    const ca = c >>> 24;
    if (ca === 255) {
      r = c & 255; g = (c >>> 8) & 255; b = (c >>> 16) & 255;
    } else if (ca === 0) {
      const k = BG[i];
      r = k & 255; g = (k >>> 8) & 255; b = (k >>> 16) & 255;
    } else {
      const k = BG[i], ia = 255 - ca;
      r = ((c & 255) * ca + (k & 255) * ia) >> 8;
      g = (((c >>> 8) & 255) * ca + ((k >>> 8) & 255) * ia) >> 8;
      b = (((c >>> 16) & 255) * ca + ((k >>> 16) & 255) * ia) >> 8;
    }
    if (l) {
      const lr = LIGHT_KNEE[l & 255] * lk;
      const lg = LIGHT_KNEE[(l >>> 8) & 255] * lk;
      const lb = LIGHT_KNEE[(l >>> 16) & 255] * lk;
      r = r + lr > 255 ? 255 : (r + lr) | 0;
      g = g + lg > 255 ? 255 : (g + lg) | 0;
      b = b + lb > 255 ? 255 : (b + lb) | 0;
    }
    OUT[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  }
}
export { painterFor, clearFrame, createFrame };
