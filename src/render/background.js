// Scenes: parallax layers painted procedurally at load (seeded, so every run's scene is the same art), a sky
// that can host PixelFX loops (aurora, eclipse, shooting stars) rendered into their own small frame, a floor
// with animated glow (lava seams, frost sheen, neon grid), and contact shadows. Everything is written straight
// into the background buffer that PixelFX's composite() puts the game's color and light over, so every effect's
// glow lights the scene behind it.

import { bg32, frame, createFrame, clearFrame, makeFx, composite, hex, mix, rand, noise2, fbm, markUsed } from "../engine/pfx.js";
import { FW, FH, M, FLOOR, W } from "../config.js";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const c = (h) => hex(h) >>> 0;
const lerpC = (a, b, t) => mix(a, b, t) >>> 0;

class Layer {
  constructor(w, h, y0, parallax) {
    Object.assign(this, { w, h, y0, parallax, data: new Uint32Array(w * h) });
  }
  px(x, y, col) {
    x = ((Math.round(x) % this.w) + this.w) % this.w;
    y = Math.round(y);
    if (y < 0 || y >= this.h) return;
    this.data[y * this.w + x] = col;
  }
  get(x, y) {
    x = ((Math.round(x) % this.w) + this.w) % this.w;
    return y < 0 || y >= this.h ? 0 : this.data[y * this.w + x];
  }
  rect(x, y, w, h, col) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, col);
  }
  /** Filled polygon (even-odd), with a color function of (x, y). */
  poly(pts, col) {
    let y0 = 1e9, y1 = -1e9;
    for (const [, y] of pts) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) xs.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, typeof col === "function" ? col(x, y) : col);
    }
  }
  ellipse(cx, cy, rx, ry, col) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, typeof col === "function" ? col(x, y, dx, dy) : col);
      }
  }
  /** Outline every filled pixel that borders empty space, in `col` (pixel art ink). */
  rim(col, top = null) {
    const out = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const v = this.data[y * this.w + x];
        if (!v) continue;
        if (top && !this.get(x, y - 1)) out.push([x, y, top]);
        else if (!this.get(x - 1, y) || !this.get(x + 1, y) || !this.get(x, y + 1) || !this.get(x, y - 1)) out.push([x, y, col]);
      }
    for (const [x, y, k] of out) this.data[y * this.w + x] = k;
  }
}

const dither = (x, y, t) => t > BAYER[((y & 3) << 2) | (x & 3)];

// ---------------------------------------------------------------- Ember Forge
function emberScene() {
  const S = {};
  const sky = new Uint32Array(FW * FH);
  const top = c("#09040c"), mid = c("#1c0a13"), low = c("#3e1118"), haze = c("#8a2e1a");
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const t = (y - M) / FLOOR, b = BAYER[((y & 3) << 2) | (x & 3)];
      let col = t < 0.55 ? lerpC(top, mid, Math.floor((t / 0.55) * 6 + b) / 6) : lerpC(mid, low, Math.floor(((t - 0.55) / 0.45) * 5 + b) / 5);
      // subtle volcanic ash clouds drifting across the upper sky
      if (t > 0.08 && t < 0.62) {
        const cn = fbm(x * 0.018, y * 0.045, 23, 2);
        if (cn > 0.56) col = lerpC(col, c("#2a1018"), (cn - 0.56) * 1.1);
      }
      if (t > 0.68) col = lerpC(col, haze, Math.max(0, (t - 0.68) / 0.32) * 0.52 * (dither(x, y, (t - 0.68) * 2.3) ? 1 : 0.6));
      sky[y * FW + x] = col;
    }
  S.sky = sky;
  // far: layered forge-mountains, glowing chimney vents and lava cascades
  const far = new Layer(640, 110, 46, 0.12);
  const fback = c("#180a12"), fcol = c("#120810"), fvein = c("#6a1e12"), fhot = c("#d4521e");
  for (let x = 0; x < 640; x++) {
    const hb = 44 + 26 * fbm(x * 0.009 + 4, 1.4, 13, 3);
    for (let y = Math.floor(110 - hb); y < 110; y++) far.px(x, y, fback);
    const h = 34 + 22 * fbm(x * 0.012, 3.1, 7, 3) + 10 * Math.sin(x * 0.031);
    for (let y = Math.floor(110 - h); y < 110; y++) far.px(x, y, fcol);
  }
  for (const cx of [70, 210, 330, 470, 590]) {
    const w = 10 + ((cx * 7) % 6), h = 70 + ((cx * 13) % 24);
    far.rect(cx - w / 2, 110 - h, w, h, fcol);
    far.rect(cx - w / 2 - 2, 110 - h, w + 4, 3, fcol);
    // hot furnace rim at chimney top
    far.rect(cx - w / 2 + 1, 110 - h - 1, w - 2, 1, c("#9a3216"));
  }
  // veins of lava down the slopes
  for (let i = 0; i < 28; i++) {
    let x = rand(i, 1, 5) * 640, y = 58 + rand(i, 2, 5) * 30;
    for (let k = 0; k < 44; k++) {
      if (far.get(x, y)) far.px(x, y, k < 10 ? fhot : fvein);
      x += Math.round(rand(i, k, 9) * 2 - 1);
      y += 1;
    }
  }
  far.rim(c("#1c0c12"), c("#46181a"));
  // the Cinder Colossus looms in the haze: a horned head and shoulders, two embers for eyes
  {
    const cx = 420, base = 110, sil = c("#170a0e");
    far.ellipse(cx, base - 30, 34, 30, sil);
    far.ellipse(cx - 34, base - 22, 16, 14, sil);
    far.ellipse(cx + 34, base - 22, 16, 14, sil);
    far.ellipse(cx, base - 62, 12, 11, sil);
    far.poly([[cx - 8, base - 66], [cx - 22, base - 86], [cx - 16, base - 88], [cx - 4, base - 70]], sil);
    far.poly([[cx + 8, base - 66], [cx + 22, base - 86], [cx + 16, base - 88], [cx + 4, base - 70]], sil);
    far.px(cx - 4, base - 63, c("#ff7a2a"));
    far.px(cx + 4, base - 63, c("#ff7a2a"));
    far.px(cx, base - 40, c("#b8401a"));
  }
  S.far = far;
  // mid: forge architecture, arches and pillars, lit from below by the lava
  const midL = new Layer(960, 120, 34, 0.42);
  const stone = c("#1e1018"), stoneL = c("#2e1820"), lit = c("#5a2418"), litH = c("#a8441c");
  for (let base = 0; base < 960; base += 160) {
    const bx = base + 20;
    // a pair of pillars with an arch
    for (const px of [bx, bx + 92]) {
      midL.rect(px, 18, 16, 102, stone);
      midL.rect(px - 3, 14, 22, 6, stoneL);
      midL.rect(px - 2, 108, 20, 12, stoneL);
      for (let y = 26; y < 106; y += 9) midL.rect(px + 2, y, 12, 1, c("#160a10"));
      midL.rect(px + 13, 20, 3, 88, c("#2a1418"));
    }
    midL.poly([[bx + 16, 22], [bx + 92, 22], [bx + 92, 34], [bx + 76, 30], [bx + 54, 28], [bx + 32, 30], [bx + 16, 34]], stone);
    // hanging chain and a cauldron of glowing metal
    for (let y = 34; y < 70; y += 3) midL.rect(bx + 54, y, 2, 2, c("#3a2028"));
    midL.ellipse(bx + 55, 76, 10, 7, (x, y, dx, dy) => (dy < -0.4 ? litH : dy < 0 ? lit : stone));
  }
  // gears
  for (const gx of [130, 450, 770]) {
    midL.ellipse(gx, 60, 18, 18, (x, y, dx, dy) => (dx * dx + dy * dy < 0.15 ? 0 : stoneL));
    for (let a = 0; a < 10; a++) {
      const an = (a / 10) * Math.PI * 2;
      midL.rect(gx + Math.cos(an) * 19 - 2, 60 + Math.sin(an) * 19 - 2, 4, 4, stoneL);
    }
  }
  midL.rim(c("#0e060a"));
  // under-lighting on the lower parts
  for (let y = 80; y < 120; y++)
    for (let x = 0; x < 960; x++) {
      const v = midL.get(x, y);
      if (v && v !== 0 && dither(x, y, (y - 80) / 60)) midL.data[y * 960 + x] = lerpC(v, c("#6a2416"), 0.35);
    }
  S.mid = midL;
  // floor: dark basalt flagstones with lava seams
  const floor = new Layer(640, FH - FLOOR - M + 8, FLOOR, 1);
  const f0 = c("#2a1a24"), f1 = c("#1f141c"), f2 = c("#160e15"), edge = c("#5a3040"), mortar = c("#0e080c");
  const glowMask = new Float32Array(640 * floor.h);
  for (let y = 0; y < floor.h; y++)
    for (let x = 0; x < 640; x++) {
      let col = y === 0 ? edge : y === 1 ? c("#3a2230") : y < 6 ? f0 : y < 14 ? f1 : f2;
      const row = Math.floor((y - 2) / 7), off = row % 2 ? 11 : 0;
      if (y > 2 && ((y - 2) % 7 === 6 || (x + off) % 22 === 0)) col = mortar;
      const n = noise2(x * 0.15, y * 0.4, 3);
      if (y > 3 && n > 0.72) col = lerpC(col, c("#3a2430"), 0.4);
      floor.data[y * 640 + x] = col;
    }
  // lava seams: crooked cracks that glow
  for (let i = 0; i < 18; i++) {
    let x = rand(i, 7, 3) * 640, y = 3 + rand(i, 8, 3) * 6;
    const len = 10 + rand(i, 9, 3) * 30;
    for (let k = 0; k < len; k++) {
      floor.px(x, y, c("#ff7a2a"));
      glowMask[(Math.round(y) * 640 + ((Math.round(x) % 640) + 640) % 640)] = 1 - k / len;
      x += 1;
      y += Math.round(rand(i, k, 4) * 2 - 1) * 0.5;
      y = Math.max(3, Math.min(floor.h - 1, y));
    }
  }
  S.floor = floor;
  S.floorGlow = { mask: glowMask, cool: c("#7a1e10"), hot: c("#ffb040"), light: c("#ff6a1a"), speed: 1.4 };
  S.ambient = { color: c("#ff6a1a"), rise: true, n: 26, kind: "ember" };
  S.animKind = "ember";
  S.skyFx = null;
  S.lightK = 0.7;
  return S;
}

// ---------------------------------------------------------------- Frozen Ruins
function frostScene() {
  const S = {};
  const sky = new Uint32Array(FW * FH);
  const top = c("#04060e"), mid = c("#0a1428"), low = c("#16304a");
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const t = (y - M) / FLOOR, b = BAYER[((y & 3) << 2) | (x & 3)];
      let col = t < 0.6 ? lerpC(top, mid, Math.floor((t / 0.6) * 6 + b) / 6) : lerpC(mid, low, Math.floor(((t - 0.6) / 0.4) * 5 + b) / 5);
      const r = rand(x, y, 31);
      if (t < 0.6 && r > 0.996) col = lerpC(col, c("#cfe8ff"), 0.5 + (r - 0.996) * 100);
      sky[y * FW + x] = col;
    }
  S.sky = sky;
  // far: snowy peaks and distant gothic frost spires
  const far = new Layer(640, 100, 54, 0.1);
  const rock = c("#0c1524"), rockBack = c("#121f36"), snow = c("#4a6a8e"), snowH = c("#8cb4d8");
  for (let x = 0; x < 640; x++) {
    const hb = 48 + 26 * fbm(x * 0.008 + 7, 2.3, 19, 3);
    for (let y = Math.floor(100 - hb); y < 100; y++) far.px(x, y, rockBack);
    const h = 40 + 30 * fbm(x * 0.01, 1.7, 11, 3) + 14 * Math.abs(Math.sin(x * 0.02));
    const topY = Math.floor(100 - h);
    for (let y = topY; y < 100; y++) {
      const d = y - topY;
      far.px(x, y, d < 3 + 4 * noise2(x * 0.2, 1, 2) ? (d < 1 ? snowH : snow) : rock);
    }
  }
  // distant frozen citadel spires on the ridge
  for (const [sx, sh] of [[112, 74], [124, 62], [510, 78], [524, 66]]) {
    far.poly([[sx - 6, 100], [sx - 4, 100 - sh + 16], [sx, 100 - sh], [sx + 4, 100 - sh + 16], [sx + 6, 100]], (x) => (x < sx ? c("#162844") : c("#0c1628")));
    far.px(sx, 100 - sh + 20, c("#6cc4ec"));
    far.px(sx, 100 - sh + 26, c("#6cc4ec"));
  }
  // the Glacier Warden's silhouette: a vast crystal standing in the peaks
  {
    const cx = 330, base = 100, sil = c("#132238"), rim = c("#3a5a80");
    far.poly([[cx, base - 92], [cx - 26, base - 40], [cx, base - 6], [cx + 26, base - 40]], (x) => (x < cx ? sil : c("#0f1c30")));
    far.poly([[cx - 40, base - 52], [cx - 52, base - 36], [cx - 40, base - 24], [cx - 30, base - 38]], sil);
    far.poly([[cx + 40, base - 56], [cx + 30, base - 40], [cx + 40, base - 28], [cx + 52, base - 42]], sil);
    for (let k = 0; k < 40; k++) far.px(cx - 26 + Math.round(k * 0.65), base - 40 - Math.round(k * 1.3), rim);
    far.px(cx + 3, base - 58, c("#c8f8ff"));
    far.px(cx + 7, base - 58, c("#c8f8ff"));
  }
  S.far = far;
  // mid: ruined gothic colonnade kept deep indigo so bright frost VFX & hero pop in front
  const midL = new Layer(960, 118, 36, 0.4);
  const st = c("#142136"), stL = c("#223654"), stD = c("#0c1526"), ice = c("#4ca6d4"), iceH = c("#b0e4fa");
  for (let base = 0; base < 960; base += 140) {
    const bx = base + 14, broken = (base / 140) % 3 === 1;
    for (const [px, hh] of [[bx, broken ? 70 : 100], [bx + 80, 100]]) {
      midL.rect(px, 118 - hh, 14, hh, st);
      midL.rect(px + 1, 118 - hh, 3, hh, stL);
      midL.rect(px + 11, 118 - hh, 3, hh, stD);
      for (let by = 118 - hh + 12; by < 114; by += 14) midL.rect(px + 1, by, 12, 1, stD);
      midL.rect(px - 3, 118 - hh, 20, 5, stL);
      // snow cap and icicles
      midL.rect(px - 3, 118 - hh - 2, 20, 2, c("#8cb4d8"));
      for (let k = 0; k < 6; k++) {
        const ix = px - 2 + k * 3 + (k % 2), il = 2 + ((k * 7 + px) % 7);
        for (let j = 0; j < il; j++) midL.px(ix, 118 - hh + 5 + j, j === 0 ? iceH : ice);
      }
    }
    if (!broken) {
      // gothic pointed arch with recessed tracery
      midL.poly([[bx + 14, 20], [bx + 80, 20], [bx + 80, 34], [bx + 62, 27], [bx + 47, 22], [bx + 32, 27], [bx + 14, 34]], st);
      midL.rect(bx + 46, 20, 2, 10, stL);
      midL.px(bx + 47, 26, ice);
    }
  }
  // a crowned frozen sentinel bust resting in the snow
  midL.poly([[458, 116], [460, 86], [470, 74], [480, 86], [482, 116]], (x) => (x < 468 ? stL : x > 475 ? stD : st));
  midL.poly([[462, 78], [465, 68], [468, 76], [470, 65], [472, 76], [475, 68], [478, 78]], ice);
  midL.px(467, 87, iceH);
  midL.px(473, 87, iceH);
  midL.rim(c("#050a14"), c("#7aa6cc"));
  S.mid = midL;
  // floor: packed snow over flagstones, with sheen
  const floor = new Layer(640, FH - FLOOR - M + 8, FLOOR, 1);
  const glowMask = new Float32Array(640 * floor.h);
  for (let y = 0; y < floor.h; y++)
    for (let x = 0; x < 640; x++) {
      const n = noise2(x * 0.08, y * 0.5, 5);
      let col = y === 0 ? c("#b8dcf4") : y === 1 ? c("#7aa4c8") : y < 5 ? c("#446488") : y < 12 ? c("#203450") : c("#142238");
      const row = Math.floor((y - 4) / 7), off = row % 2 ? 13 : 0;
      if (y > 5 && ((y - 4) % 7 === 6 || (x + off) % 26 === 0)) col = c("#0c1628");
      if (y > 1 && y < 5 && n > 0.6) col = c("#6288ae");
      floor.data[y * 640 + x] = col;
      if (y > 2 && rand(x, y, 77) > 0.985) glowMask[y * 640 + x] = 0.6;
    }
  S.floor = floor;
  S.floorGlow = { mask: glowMask, cool: c("#203450"), hot: c("#d8f4ff"), light: c("#6cc4ec"), speed: 3, twinkle: true };
  S.ambient = { color: c("#bfe8ff"), rise: false, n: 14, kind: "drift" };
  S.animKind = "frost";
  S.skyFx = { id: "weather/aurora", opts: { palette: ["#04060e", "#0a2a2a", "#0e5a4a", "#22a070", "#5ae0a0", "#b8ffd8", "#ffffff"], upper: ["#1a0a3a", "#4a1a7a", "#8a3ab0"] }, light: 0.72 };
  S.lightK = 0.7;
  return S;
}

// ---------------------------------------------------------------- Neon Void
function voidScene() {
  const S = {};
  const sky = new Uint32Array(FW * FH);
  const top = c("#030108"), mid = c("#0c0418"), low = c("#26082e");
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const t = (y - M) / FLOOR, b = BAYER[((y & 3) << 2) | (x & 3)];
      let col = t < 0.6 ? lerpC(top, mid, Math.floor((t / 0.6) * 5 + b) / 5) : lerpC(mid, low, Math.floor(((t - 0.6) / 0.4) * 6 + b) / 6);
      const r = rand(x, y, 51);
      if (t < 0.7 && r > 0.995) col = lerpC(col, r > 0.998 ? c("#ff8af0") : c("#8af0ff"), 0.45);
      sky[y * FW + x] = col;
    }
  S.sky = sky;
  // far: synthwave horizon glow, cyber mountain silhouette, perspective grid and monoliths
  const far = new Layer(640, 72, 82, 0.15);
  const grid = c("#4a145c"), gridH = c("#9a32a8");
  for (let x = 0; x < 640; x++) {
    const mh = 12 + 16 * Math.abs(Math.sin(x * 0.017)) + 10 * fbm(x * 0.025, 2, 17, 2);
    const ty = Math.floor(42 - mh);
    for (let y = ty; y < 42; y++) far.px(x, y, y === ty ? c("#5a1672") : c("#10051c"));
  }
  for (let x = 0; x < 640; x++) far.px(x, 41, c("#c838b8"));
  for (let y = 42; y < 72; y++) {
    const d = (y - 42) / 30;
    if (Math.abs(((y - 42) ** 1.6) % 6) < 1) for (let x = 0; x < 640; x++) far.px(x, y, d > 0.5 ? gridH : grid);
  }
  for (let x = 0; x < 640; x += 16) for (let y = 42; y < 72; y++) far.px(x + (x - 320) * ((y - 42) / 30) * 0.4, y, grid);
  for (const [mx, mh] of [[60, 52], [200, 36], [380, 60], [520, 42]]) {
    far.rect(mx, 42 - mh, 14, mh, c("#120622"));
    far.rect(mx, 42 - mh, 2, mh, c("#2a0e46"));
    far.px(mx, 42 - mh, c("#ff3df0"));
    far.rect(mx, 42 - mh, 1, mh, c("#ff3df0"));
    far.rect(mx + 13, 42 - mh, 1, mh, c("#3a0a4a"));
    for (let wy = 42 - mh + 6; wy < 38; wy += 7) {
      far.rect(mx + 4, wy, 2, 2, c("#3af0ff"));
      far.rect(mx + 8, wy, 2, 2, c("#9a2ab0"));
    }
  }
  // the Void Oculus watches from the sky: a ring with a slit of a pupil
  {
    const cx = 470, cy = 22, R = 20;
    for (let a = 0; a < 360; a += 2) {
      const r = (a * Math.PI) / 180;
      far.px(cx + Math.cos(r) * R, cy + Math.sin(r) * R * 0.7, c("#3a0a4a"));
    }
    for (let y = -9; y <= 9; y++) far.px(cx, cy + y, c(y === 0 ? "#ff3df0" : "#5a1070"));
  }
  S.far = far;
  // mid: dimensional cyber monoliths, fractured data towers and heavy neon pylons (replacing thin wireframes)
  const midL = new Layer(960, 114, 38, 0.38);
  const plat = c("#120720"), platL = c("#24113c"), platD = c("#0a0314"), neonA = c("#e82ac0"), neonB = c("#32d8f0");
  for (let base = 0; base < 960; base += 192) {
    // 1) Floating fractured obsidian platform with crystalline underside
    const bx = base + 18, by = 22 + ((base / 192) % 3) * 12;
    midL.poly([[bx, by], [bx + 68, by], [bx + 60, by + 10], [bx + 44, by + 26], [bx + 30, by + 18], [bx + 12, by + 10]], (x, y) => (y < by + 3 ? platL : x > bx + 42 ? platD : plat));
    const accent = (base / 192) % 2 ? neonA : neonB;
    for (let x = bx; x < bx + 68; x++) midL.px(x, by, accent);
    for (let x = bx + 8; x < bx + 58; x += 12) midL.rect(x, by + 4, 4, 1, accent);
    // 2) Dimensional cyber data tower with bevelled body, spire and lit conduits
    const tx = base + 108, th = 72 + ((base / 192) % 2) * 18, ty = 114 - th;
    midL.rect(tx, ty, 24, th, plat);
    midL.rect(tx + 1, ty, 5, th, platL);
    midL.rect(tx + 18, ty, 6, th, platD);
    midL.poly([[tx + 4, ty], [tx + 12, ty - 14], [tx + 20, ty]], platL);
    midL.line ? null : void 0;
    midL.rect(tx + 11, ty - 22, 2, 10, accent);
    midL.rect(tx, ty, 1, th, neonA);
    midL.rect(tx + 23, ty, 1, th, c("#2a0e46"));
    for (let wy = ty + 8; wy < 106; wy += 9) {
      midL.rect(tx + 6, wy, 4, 2, wy % 18 === 0 ? neonB : c("#4a1a6e"));
      midL.rect(tx + 13, wy, 4, 2, wy % 27 === 0 ? neonA : c("#32104e"));
    }
    // 3) Heavy stepped neon gate pylon
    const ax = base + 150;
    midL.rect(ax, 42, 10, 72, plat);
    midL.rect(ax + 1, 42, 3, 72, platL);
    midL.rect(ax + 24, 42, 10, 72, plat);
    midL.rect(ax + 25, 42, 3, 72, platL);
    midL.rect(ax - 2, 36, 38, 7, platL);
    midL.rect(ax, 36, 34, 1, neonB);
    midL.rect(ax + 9, 43, 1, 71, neonA);
    midL.rect(ax + 24, 43, 1, 71, neonA);
  }
  midL.rim(c("#06020c"));
  S.mid = midL;
  // floor: black glass with a cyan grid that pulses
  const floor = new Layer(640, FH - FLOOR - M + 8, FLOOR, 1);
  const glowMask = new Float32Array(640 * floor.h);
  for (let y = 0; y < floor.h; y++)
    for (let x = 0; x < 640; x++) {
      let col = y === 0 ? c("#ff7af0") : y === 1 ? c("#5a1a6a") : y < 8 ? c("#120a1e") : c("#0a0612");
      const line = y > 1 && ((y - 2) % 8 === 0 || x % 32 === 0);
      if (line) {
        col = c("#1a3a4a");
        glowMask[y * 640 + x] = 0.5;
      }
      if (y > 2 && y < 8 && rand(x, 1, 3) > 0.92) col = c("#1e1030");
      floor.data[y * 640 + x] = col;
    }
  S.floor = floor;
  S.floorGlow = { mask: glowMask, cool: c("#123040"), hot: c("#3af0ff"), light: c("#3af0ff"), speed: 2.2, wave: true };
  S.ambient = { color: c("#ff6ad8"), rise: true, n: 18, kind: "mote" };
  S.animKind = "void";
  S.skyFx = { id: "shadow/eclipse", x: 250, y: 64, opts: { palette: ["#05020a", "#1a0628", "#4a0e5a", "#9a1a9a", "#ff3df0", "#ffb0f0", "#ffffff"], pearl: ["#ffd0f0", "#ffffff"] }, light: 0.72 };
  S.lightK = 0.7;
  return S;
}

// ---------------------------------------------------------------- title
function titleScene() {
  const S = frostScene();
  // Paint a crisp pixel moon with a soft halo into the upper-right sky behind the clouds
  const sky = new Uint32Array(S.sky);
  const mx = 264 + M, my = 36 + M;
  for (let y = my - 26; y <= my + 26; y++) {
    if (y < 0 || y >= FH) continue;
    for (let x = mx - 26; x <= mx + 26; x++) {
      if (x < 0 || x >= FW) continue;
      const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy);
      if (d < 10.5) {
        const cr = noise2(x * 0.25, y * 0.25, 9);
        sky[y * FW + x] = d < 8.5 ? (cr > 0.62 ? c("#b8d8f0") : c("#e8f6ff")) : c("#9cc4e8");
      } else if (d < 25) {
        const k = (1 - (d - 10.5) / 14.5) ** 2 * 0.32;
        sky[y * FW + x] = lerpC(sky[y * FW + x], c("#7cc4f0"), k);
      }
    }
  }
  S.sky = sky;
  S.skyFx = { id: "weather/clouds", opts: {}, light: 0.65 };
  return S;
}

// ---------------------------------------------------------------- foreground: sparse silhouettes passing in front
function foreground(kind) {
  const L = new Layer(1400, 48, FLOOR - 8, 1.35), k = kind;
  const ink = c(k === "ember" ? "#08040a" : k === "frost" ? "#050912" : "#05020a");
  const edge = c(k === "ember" ? "#4a1a12" : k === "frost" ? "#3a6a9a" : "#ff2dd0");
  for (const x0 of [90, 610, 1080]) {
    if (k === "ember") {
      // a broken chain post and rubble
      L.rect(x0, 6, 7, 42, ink);
      for (let y = 6; y < 30; y += 4) L.rect(x0 + 8, y, 3, 2, ink);
      L.ellipse(x0 + 30, 46, 26, 9, ink);
      L.ellipse(x0 + 52, 47, 14, 6, ink);
    } else if (k === "frost") {
      // ice shards jutting up
      L.poly([[x0, 48], [x0 + 6, 4], [x0 + 12, 48]], ink);
      L.poly([[x0 + 10, 48], [x0 + 20, 18], [x0 + 28, 48]], ink);
      L.poly([[x0 + 26, 48], [x0 + 31, 30], [x0 + 36, 48]], ink);
    } else {
      // a broken neon pylon
      L.rect(x0, 10, 6, 38, ink);
      L.rect(x0 - 4, 8, 14, 3, ink);
      L.ellipse(x0 + 24, 47, 20, 6, ink);
    }
  }
  L.rim(edge);
  return L;
}

const BUILDERS = { ember: emberScene, frost: frostScene, void: voidScene, title: titleScene };
const cache = new Map();
export function scene(id) {
  if (!cache.has(id)) {
    const S = BUILDERS[id]();
    if (id !== "title") S.fore = foreground(id);
    cache.set(id, S);
  }
  return cache.get(id);
}

// ---------------------------------------------------------------- per-frame
const skyFrame = createFrame(FW, FH, 0, 0);
const skyImg = new Uint32Array(FW * FH);
const skyBytes = new Uint8ClampedArray(skyImg.buffer);
let skyInst = null, skyId = null, skyAcc = 0, skyTick = 0;
const motes = [];

/** Fill bg32 for this frame. camX: world x of the screen's left edge. t: scene time. */
export function drawBackground(S, camX, t, dt, quality = 2) {
  // sky (with an optional PixelFX loop living in it, refreshed at 20 fps)
  if (S.skyFx) {
    if (skyId !== S.skyFx.id) {
      skyInst = makeFx(S.skyFx.id, { x: (S.skyFx.x ?? 160) + M, y: (S.skyFx.y ?? 180) + M, ...S.skyFx.opts, light: S.skyFx.light });
      if (skyInst) {
        skyId = S.skyFx.id;
        markUsed(skyId);
      }
      skyTick = 1;
    }
    if (skyInst) {
      skyAcc += dt;
      if (skyAcc >= (quality > 1 ? 0.1 : quality > 0 ? 0.16 : 0.24) || skyTick) {
        skyInst.update(skyAcc);
        skyAcc = 0;
        skyTick = 0;
        clearFrame(skyFrame);
        skyInst.draw(skyFrame);
        composite(skyFrame, skyBytes, S.sky, 1);
      }
      bg32.set(skyImg);
    } else bg32.set(S.sky);
  } else bg32.set(S.sky);
  blit(S.far, camX);
  blit(S.mid, camX);
  blitFloor(S, camX, t);
  sceneLife(S, camX, t, quality);
  ambient(S, camX, t, dt, quality);
}
export function resetSky() {
  skyInst = null;
  skyId = null;
  motes.length = 0;
}

function blit(L, camX) {
  if (!L) return;
  const lw = L.w, data = L.data;
  const off0 = (((Math.floor(camX * L.parallax) - M) % lw) + lw) % lw;
  for (let y = 0; y < L.h; y++) {
    const fy = L.y0 + y + M;
    if (fy < 0 || fy >= FH) continue;
    const row = y * lw, frow = fy * FW;
    let sx = off0;
    for (let x = 0; x < FW; x++) {
      const v = data[row + sx];
      if (v) bg32[frow + x] = v;
      if (++sx === lw) sx = 0;
    }
  }
}
function blitFloor(S, camX, t) {
  const L = S.floor, G = S.floorGlow, lw = L.w, data = L.data, mask = G.mask;
  const rawOff = Math.floor(camX) - M;
  const off0 = ((rawOff % lw) + lw) % lw;
  for (let y = 0; y < L.h; y++) {
    const fy = L.y0 + y + M;
    if (fy < 0 || fy >= FH) continue;
    const row = y * lw, frow = fy * FW;
    let sx = off0;
    for (let x = 0; x < FW; x++) {
      const g = mask[row + sx];
      if (g > 0) {
        let k;
        if (G.twinkle) k = Math.max(0, Math.sin(t * G.speed + sx * 0.7 + y * 3.1)) ** 6;
        else if (G.wave) k = 0.25 + 0.75 * Math.max(0, Math.sin(t * G.speed - (x + rawOff) * 0.03)) ** 3;
        else k = (0.55 + 0.45 * Math.sin(t * G.speed + sx * 0.05)) * g;
        bg32[frow + x] = lerpC(G.cool, G.hot, Math.min(1, k));
      } else bg32[frow + x] = data[row + sx];
      if (++sx === lw) sx = 0;
    }
  }
}
// Lightweight per-scene animated environmental life painted straight into bg32 (<0.05 ms/frame)
function sceneLife(S, camX, t, quality) {
  if (quality === 0 || !S.animKind) return;
  const putBg = (sx, sy, col, k = 1) => {
    const x = sx | 0, y = sy | 0;
    if (x < 0 || y < 0 || x >= FW || y >= FLOOR + M) return;
    const i = y * FW + x;
    bg32[i] = k >= 1 ? col : lerpC(bg32[i], col, k);
  };
  if (S.animKind === "ember") {
    // Rotating spokes inside mid-layer forge gears + molten drips falling from hanging cauldrons
    const midOff = Math.floor(camX * 0.42) - M;
    const spokeC = c("#5a2824"), dripC = c("#ffae40"), hotC = c("#ffe280");
    for (const gx of [130, 450, 770]) {
      const sx = (((gx - midOff) % 960) + 960) % 960;
      if (sx > FW + 22) continue;
      const gy = 34 + 60 + M;
      for (let k = 0; k < 4; k++) {
        const a = t * 0.45 + (k * Math.PI) / 2;
        for (let r = 4; r <= 15; r += 3) putBg(sx + Math.cos(a) * r, gy + Math.sin(a) * r, spokeC, 0.85);
      }
    }
    for (let base = 0; base < 960; base += 160) {
      const cx = (((base + 75 - midOff) % 960) + 960) % 960;
      if (cx > FW + 8) continue;
      const cy = 34 + 76 + M;
      const pulse = 0.4 + 0.6 * Math.sin(t * 3 + base);
      for (let dx = -5; dx <= 5; dx++) putBg(cx + dx, cy - 5, hotC, 0.35 * pulse);
      const drop = (t * 0.55 + base * 0.013) % 1;
      if (drop < 0.72) putBg(cx + ((base >> 5) % 3) - 1, cy + 7 + drop * drop * 56, drop < 0.25 ? hotC : dripC, 0.9);
    }
  } else if (S.animKind === "frost") {
    // Wind-blown low snow dust skimming near the floor + subtle crystal glints on ruins
    const glint = c("#e8faff");
    for (let i = 0; i < 12; i++) {
      const sx = (((i * 37 - t * (34 + (i % 4) * 10) - camX * 0.7) % FW) + FW) % FW;
      const sy = FLOOR + M - 2 - (i % 6) * 3 - Math.sin(t * 3 + i) * 2;
      putBg(sx, sy, glint, 0.55);
      putBg(sx + 1, sy, glint, 0.28);
    }
  } else if (S.animKind === "void") {
    // Travelling neon data pulses along mid-layer cyber towers
    const midOff = Math.floor(camX * 0.38) - M;
    const pulseA = c("#3af0ff"), pulseB = c("#ff6ad8");
    for (let base = 0; base < 960; base += 192) {
      const tx = (((base + 119 - midOff) % 960) + 960) % 960;
      if (tx > FW + 16) continue;
      const ph = (t * 0.8 + base * 0.01) % 1;
      const py = 38 + 26 + M + ph * 76;
      putBg(tx, py, pulseA, 0.9);
      putBg(tx, py - 2, pulseB, 0.5);
    }
  }
}

// a few drifting embers or motes in the air, painted straight into the background
function ambient(S, camX, t, dt, quality) {
  const A = S.ambient;
  if (!A || !A.n || quality === 0) return;
  while (motes.length < A.n) motes.push({ x: Math.random() * FW, y: Math.random() * FH, v: 6 + Math.random() * 14, ph: Math.random() * 6, life: Math.random() });
  for (const m of motes) {
    if (A.kind === "drift") {
      m.x -= (14 + m.v) * dt;
      m.y += (5 + m.v * 0.3) * dt;
      if (m.x < 0) m.x += FW;
      if (m.y >= FLOOR + M) (m.y = 4), (m.x = Math.random() * FW);
    } else {
      m.y -= (A.rise ? m.v : -m.v * 0.5) * dt;
      m.x += Math.sin(t * 1.3 + m.ph) * 6 * dt;
      if (m.y < 0) (m.y = FH - 1), (m.x = Math.random() * FW);
      if (m.y >= FH) m.y = 0;
    }
    const x = Math.floor(((m.x - camX * 0.6) % FW + FW) % FW), y = Math.floor(m.y);
    if (y < FLOOR + M) {
      const k = 0.5 + 0.5 * Math.sin(t * 4 + m.ph);
      bg32[y * FW + x] = lerpC(bg32[y * FW + x], A.color, 0.35 + 0.55 * k);
    }
  }
}

/** The near layer, painted into the game frame over the characters (sparse, at the bottom edge). */
export function drawForeground(S, camX, quality = 2) {
  const L = S.fore;
  if (!L || quality === 0) return;
  const lw = L.w, data = L.data, C = frame.color;
  const off0 = (((Math.floor(camX * L.parallax) - M) % lw) + lw) % lw;
  for (let y = 0; y < L.h; y++) {
    const fy = L.y0 + y + M;
    if (fy < 0 || fy >= FH) continue;
    const row = y * lw, frow = fy * FW;
    let sx = off0;
    for (let x = 0; x < FW; x++) {
      const v = data[row + sx];
      if (v) C[frow + x] = v;
      if (++sx === lw) sx = 0;
    }
  }
}

/** Darken the floor under a character: a soft contact shadow. */
export function shadowAt(x, camX, y, hw) {
  const lift = Math.min(1, Math.max(0, -y / 70));
  const w = Math.max(2, Math.round(hw * (1 - lift * 0.5)));
  const cx = Math.round(x - camX) + M, row = FLOOR + M;
  for (let dy = 0; dy < 3; dy++) {
    const ww = w - dy * 2 - (dy === 0 ? 1 : 0);
    for (let dx = -ww; dx <= ww; dx++) {
      const px = cx + dx;
      if (px < 0 || px >= FW) continue;
      const i = (row + dy) * FW + px, v = bg32[i], k = 0.5 * (1 - lift * 0.7) * (dy === 2 ? 0.6 : 1);
      bg32[i] = ((255 << 24) | ((((v >>> 16) & 255) * (1 - k)) << 16) | ((((v >>> 8) & 255) * (1 - k)) << 8) | ((v & 255) * (1 - k))) >>> 0;
    }
  }
}

export { W };
