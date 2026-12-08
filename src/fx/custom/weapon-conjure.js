// FX Rush custom effect (PixelFX contract): a crisp pixel glint and rune-sparkle burst when the hero
// conjures a different weapon mid-combo, bridging weapon switches with visual intent and zero clutter.

import { Rng, fit, sparkle, ease, clamp, TAU } from "pixelfx";

export const meta = {
  name: "Weapon conjure",
  desc: "A quick diamond glint, contracting summoning ring and trailing sparks as a new weapon materializes.",
  tags: ["melee", "conjure", "glint", "fxrush"],
  size: [64, 64],
  origin: [32, 32],
  duration: 0.28,
  loop: false,
  fps: 30,
  options: {
    palette: ["#1a0610", "#4a0e1e", "#8e1a2a", "#d4362e", "#ff7a3a", "#ffc65a", "#fff2b0", "#ffffff"],
    seed: 1,
  },
};

export function create(o) {
  const C = fit(o.palette, 8);
  const R = new Rng(o.seed ?? 1);
  const sparks = Array.from({ length: 10 }, () => {
    const a = R.range(0, TAU);
    return {
      a,
      sp: R.range(36, 92),
      delay: R.range(0, 0.04),
      life: R.range(0.14, 0.24),
      tone: R.int(4, 7),
    };
  });
  let t = 0;
  return {
    update(dt) {
      t += dt;
    },
    draw(p) {
      if (t >= meta.duration) return;
      const u = clamp(t / meta.duration);

      // Phase 1: snappy flash + expanding 1px crystal diamond
      if (u < 0.55) {
        const v = u / 0.55;
        const r = 2 + ease.outQuart(v) * 12;
        const a = 1 - ease.inQuad(v);
        const col = v < 0.25 ? C[7] : v < 0.6 ? C[6] : C[4];
        const pts = [[0, -r], [r * 0.75, 0], [0, r], [-r * 0.75, 0], [0, -r]];
        p.polyline(pts, col, a);
        p.glow(0, 0, r * 1.35, C[5], 0.45 * a);
      }

      // Hero frame: crisp 4-point star glint at the weapon hilt
      if (u < 0.42) {
        const g = 1 - u / 0.42;
        sparkle(p, 0, 0, Math.round(2 + g * 8), C[7], C[5], 0.55 * g);
      }

      // Phase 2: tiny radial sparks that decelerate and fade cleanly
      for (const s of sparks) {
        const age = t - s.delay;
        if (age < 0 || age >= s.life) continue;
        const k = age / s.life;
        const dist = ease.outCubic(k) * s.sp * s.life;
        const x = Math.cos(s.a) * dist;
        const y = Math.sin(s.a) * dist;
        const alpha = 1 - ease.inQuad(k);
        p.dot(x, y, k < 0.3 ? C[7] : C[s.tone], alpha);
        if (k < 0.45) {
          const px = Math.cos(s.a) * Math.max(0, dist - 2.2);
          const py = Math.sin(s.a) * Math.max(0, dist - 2.2);
          p.dot(px, py, C[Math.max(2, s.tone - 2)], alpha * 0.65);
          p.light(x, y, C[5], 0.35 * alpha);
        }
      }
    },
  };
}
